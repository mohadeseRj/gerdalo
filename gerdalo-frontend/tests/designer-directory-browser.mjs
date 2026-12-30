import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { setTimeout as pause } from "node:timers/promises";

// Build and serve Next with NEXT_PUBLIC_API_URL set to the proxy below.
// The proxy only changes responses for explicitly selected directory queries.
const origin = new URL(process.env.DIRECTORY_TEST_ORIGIN ?? "http://127.0.0.1:3128");
const upstream = new URL(process.env.DIRECTORY_TEST_API ?? "http://127.0.0.1:8127");
const cdp = new URL(process.env.DIRECTORY_TEST_CDP ?? "http://127.0.0.1:9232");
const proxyPort = Number(process.env.DIRECTORY_TEST_PROXY_PORT ?? 8134);
const timeoutMs = Number(process.env.DIRECTORY_TEST_TIMEOUT_MS ?? 45000);
for (const url of [origin, upstream, cdp]) assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));

const calls = [];
let failOnce = true;
let emptyBrowse = false;
const proxy = createServer(async (req, res) => {
  const url = new URL(req.url, upstream);
  if (url.pathname === "/api/v1/designers") {
    const q = url.searchParams.get("q") || "";
    calls.push(q);
    if (q === "Directory sample 02") await pause(1200);
    if (q === "Directory sample 01" && failOnce) {
      failOnce = false;
      res.writeHead(503, { "Content-Type": "application/json" }).end('{"message":"Fixture unavailable"}');
      return;
    }
    if (emptyBrowse && !q) {
      res.writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ data: [], total: 0, current_page: 1, last_page: 1, per_page: 24 }));
      return;
    }
  }
  const upstreamRequest = request(url, { method: req.method, headers: { ...req.headers, host: url.host } }, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  upstreamRequest.on("error", () => res.writeHead(502).end());
  req.pipe(upstreamRequest);
});
await new Promise((resolve, reject) => {
  proxy.once("error", reject);
  proxy.listen(proxyPort, "127.0.0.1", resolve);
});

const tab = await fetch(new URL("/json/new?about:blank", cdp), { method: "PUT" }).then(res => res.json());
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
const responses = new Map();
let sequence = 0;
socket.addEventListener("message", event => {
  const data = JSON.parse(event.data);
  if (data.id) responses.get(data.id)?.(data);
});
async function send(method, params = {}) {
  const id = ++sequence;
  const result = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`CDP timeout: ${method}`)), timeoutMs);
    responses.set(id, response => {
      clearTimeout(timeout);
      responses.delete(id);
      response.error ? reject(new Error(JSON.stringify(response.error))) : resolve(response.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
  return result;
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? expression);
  return result.result.value;
}
async function until(expression) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await pause(200);
  }
  const state = await evaluate("({ url: location.href, text: document.body?.innerText.slice(0, 1200) })");
  throw new Error(`Timed out: ${expression} at ${state.url}\n${state.text}`);
}

const grid = 'document.querySelector("[data-testid=designer-directory-grid]")';
const search = 'document.querySelector("#designer-directory-search")';
const columns = `getComputedStyle(${grid}).gridTemplateColumns.split(' ').length`;
const contains = text => `document.body?.innerText.includes(${JSON.stringify(text)})`;
const currentParams = key => `new URLSearchParams(location.search).get(${JSON.stringify(key)})`;
async function open(path, ready = grid) {
  await send("Page.navigate", { url: new URL(path, origin).href });
  await until(`location.pathname + location.search === ${JSON.stringify(path)} && (${ready})`);
}
async function type(values) {
  await until(`Object.keys(${search} ?? {}).some(key => key.startsWith('__reactProps$'))`);
  await evaluate(`(() => {
    const input = ${search};
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    for (const value of ${JSON.stringify(values)}) {
      set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  })()`);
}

try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1365, height: 900, deviceScaleFactor: 1, mobile: false });
  await open("/en/designers/?q=Directory+sample");
  assert.equal(await evaluate(`${grid}.querySelectorAll('li > a').length`), 24);
  assert.equal(await evaluate(`${grid}.querySelector('h2').textContent`), "Directory sample 26");
  assert.equal(await evaluate(`${grid}.querySelector('li > a').getAttribute('aria-label')`), "View the profile of Directory sample 26");
  // F-431: the card carries the name, design count and three sample places, not the biography.
  assert.ok(await evaluate(`/\\d+ (ready )?designs?/i.test(${grid}.querySelector('li').textContent)`));
  assert.equal(await evaluate(`${grid}.querySelector('li > a > div:last-child').children.length`), 3);
  assert.equal(await evaluate(`${grid}.querySelector('li').textContent.includes('Public sample bio.')`), false);
  assert.equal(await evaluate(`Boolean(${grid}.querySelector('li strong'))`), false);
  assert.equal(await evaluate('document.querySelector(\'[role="status"][aria-live="polite"][aria-atomic="true"]\').textContent'), "26 designers");
  assert.equal(await evaluate(columns), 3);
  assert.ok(await evaluate('document.querySelector(\'label[for="designer-directory-search"]\').textContent.includes("Search designer names")'));
  assert.equal(await evaluate(contains("09129998877")), false);
  await evaluate('document.querySelector(\'nav[aria-label="Designer directory pages"] a[href*="page=2"]\').click()');
  await until(`${currentParams("page")} === "2" && ${contains("Directory sample 01")}`);
  assert.equal(await evaluate(`${grid}.querySelectorAll('li > a').length`), 2);

  const sort = 'document.querySelector("#designer-directory-sort")';
  await evaluate(`${sort}.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))`);
  await until('document.querySelector(\'[role="option"][data-value="popular"]\')');
  await evaluate('document.querySelector(\'[role="option"][data-value="popular"]\').click()');
  await until(`${currentParams("sort")} === "popular" && ${grid}?.querySelector("h2")?.textContent === "Directory sample 01"`);
  assert.equal(await evaluate(currentParams("page")), null);
  console.log("PASS cards, accessibility labels, privacy, pagination and sorting");

  const start = calls.length;
  await type(["D", "Di", "Directory sample", "Directory sample 02"]);
  await until(contains("Loading designers…"));
  await until(`${currentParams("q")} === "Directory sample 02" && ${grid}?.children.length === 1`);
  assert.deepEqual([...new Set(calls.slice(start))], ["Directory sample 02"]);
  await type(["Directory no result"]);
  await until(contains("No designer matches these choices"));
  await type(["Directory sample 01"]);
  await until(contains("The designer directory could not be loaded."));
  await evaluate('[...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Try again").click()');
  await until(`${grid}?.querySelector("h2")?.textContent === "Directory sample 01"`);
  await evaluate(`${grid}.querySelector("a").click()`);
  await until('location.pathname === "/en/designers/directory-sample-01-en/" && document.querySelector("h1")?.textContent === "Directory sample 01"');
  assert.equal(await evaluate(contains("09129998877")), false);
  console.log("PASS debounce, loading, search-empty, error, retry and profile link");

  emptyBrowse = true;
  await open("/en/designers/?sort=alphabetical", contains("There are no designers to show in this language yet."));
  emptyBrowse = false;
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await open("/designers/");
  assert.equal(await evaluate('document.documentElement.dir'), "rtl");
  await until(`${columns} === 1`);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  // F-026: a guest is sent to sign in first and returns to the designer request form.
  assert.ok(await evaluate('!!document.querySelector(\'main a[href="/login/?next=%2Fdesigner-request%2F%3Fform%3D1"]\')'));
  await open("/en/designers/");
  assert.equal(await evaluate('document.documentElement.dir'), "ltr");
  await send("Emulation.setDeviceMetricsOverride", { width: 820, height: 900, deviceScaleFactor: 1, mobile: false });
  await until(`${columns} === 2`);
  await send("Emulation.setDeviceMetricsOverride", { width: 2000, height: 900, deviceScaleFactor: 1, mobile: false });
  await open("/designers/");
  await until(`${columns} === 4`);
  const languageMenu = '[...document.querySelectorAll(\'button[aria-controls="header-language-menu"]\')].find(button => button.getClientRects().length)';
  await until(languageMenu);
  await evaluate(`(${languageMenu}).click()`);
  const english = '[...document.querySelectorAll(\'[role="menuitemradio"][aria-checked="false"]\')].find(button => button.getClientRects().length)';
  await until(english);
  await evaluate(`(${english}).click()`);
  await until(`location.pathname === "/en/designers/" && ${grid}`);
  const html = await fetch(new URL("/en/designers/?q=Directory+sample&page=2", origin)).then(res => res.text());
  assert.match(html, /rel="canonical" href="[^"]+\/en\/designers\/\?q=Directory\+sample&amp;page=2"/);
  assert.match(html, /name="robots" content="noindex, follow"/);
  const sitemap = await fetch(new URL("/sitemap.xml", origin)).then(res => res.text());
  assert.ok(sitemap.includes(`<loc>${origin.origin}/designers/</loc>`));
  assert.ok(sitemap.includes(`<loc>${origin.origin}/en/designers/</loc>`));
  console.log("PASS empty browse, mobile RTL/LTR, registration CTA, canonical and sitemap");
} finally {
  socket.close();
  await fetch(new URL(`/json/close/${tab.id}`, cdp)).catch(() => undefined);
  proxy.closeAllConnections();
  await new Promise(resolve => proxy.close(resolve));
}
