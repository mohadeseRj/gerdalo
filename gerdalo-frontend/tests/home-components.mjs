// Run against the local Next app and API with Chrome's DevTools port open.
// Seed the API with tools/homepage-browser-fixture.php in the backend.
// HOME_TEST_EMPTY=1 runs the same page checks against an empty catalog and blog.
// HOME_TEST_ADMIN=1 exercises the settings form with the local fixture account.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const origin = process.env.HOME_TEST_ORIGIN ?? "http://localhost:3100";
const api = process.env.HOME_TEST_API ?? "http://localhost:8000/api";
const chrome = process.env.HOME_TEST_CHROME ?? "http://localhost:9223";
const empty = process.env.HOME_TEST_EMPTY === "1";
const testAdmin = process.env.HOME_TEST_ADMIN === "1";
for (const base of [origin, api, chrome]) assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const tab = await (await fetch(`${chrome}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let id = 0;
const pending = new Map();
ws.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  pending.get(message.id)?.(message);
  pending.delete(message.id);
});

async function send(method, params = {}) {
  const requestId = ++id;
  const response = new Promise(resolve => pending.set(requestId, resolve));
  ws.send(JSON.stringify({ id: requestId, method, params }));
  const message = await response;
  if (message.error) throw new Error(JSON.stringify(message.error));
  return message.result;
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? expression);
  return result.result.value;
}

async function until(expression) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out: ${expression}`);
}

const pathFor = (locale, route = "") => `${locale === "en" ? "/en" : ""}/${route}`;
const productGroup = '[aria-labelledby="home-products-heading"]';
const blogGroup = '[aria-labelledby="home-blog-heading"]';
const categoryRail = "#home-categories";
const categoryControls = '[aria-controls="home-categories"]';

try {
  const homepage = {};
  for (const locale of ["fa", "en"]) {
    const response = await fetch(`${api}/v1/home?locale=${locale}`);
    assert.ok(response.ok);
    homepage[locale] = await response.json();
  }
  const persianOnly = [];
  if (!empty) {
    for (const product of homepage.fa.products) {
      const response = await fetch(`${api}/v1/products/${product.id}/localized-slug?locale=en`);
      if (response.status === 404) persianOnly.push(product);
      else assert.ok(response.ok);
    }
    assert.ok(persianOnly.length > 0, "Fixture must include a Persian-only product in the homepage window");
  }

  await send("Page.enable");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

  for (const locale of ["fa", "en"]) {
    const path = pathFor(locale);
    const data = homepage[locale];
    await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 840, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `${origin}${path}` });
    await until(`location.pathname === ${JSON.stringify(path)} && document.documentElement?.lang === "${locale}" && document.querySelector("h1")`);
    assert.equal(await evaluate("document.documentElement.dir"), locale === "fa" ? "rtl" : "ltr");
    assert.ok(await evaluate(`Boolean(document.querySelector('a[href="${pathFor(locale, "login/")}"]'))`));
    const sharedLogin = pathFor(locale, "login/");
    assert.ok((await fetch(`${origin}${sharedLogin}`)).ok);
    const messages = JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}/common.json`, import.meta.url), "utf8"));
    const buyerLabel = JSON.stringify(messages.website.home.hero.buyerSignIn);
    // F-040: the hero button opens the shared phone sign-in page, which remembers where it came from.
    await until(`(() => {
      if (location.pathname === "${pathFor(locale, "login/")}") return document.querySelector('input[name="phone"]') && !document.querySelector('input[type="password"]') && !document.querySelector('[role="tablist"]');
      [...document.querySelectorAll('main button')].find(button => button.textContent.trim() === ${buyerLabel})?.click();
      return false;
    })()`);
    assert.ok(await evaluate("new URLSearchParams(location.search).get('next')"));
    await send("Page.navigate", { url: `${origin}${path}` });
    await until(`location.pathname === ${JSON.stringify(path)} && document.querySelector("h1")`);
    assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
    if (empty) {
      assert.deepEqual(data, { categories: [], products: [], posts: [] });
      assert.equal(await evaluate(`document.querySelectorAll('${categoryRail}, ${productGroup}, ${blogGroup}').length`), 0);
      continue;
    }

    await until(`document.querySelectorAll('${categoryControls}').length === 2`);
    assert.equal(await evaluate(`document.querySelectorAll('${categoryRail} a').length`), data.categories.length);
    assert.equal(await evaluate(`document.querySelectorAll('${categoryControls}')[0].disabled`), true);
    await evaluate(`document.querySelectorAll('${categoryControls}')[1].click()`);
    await until(`Math.abs(document.querySelector('${categoryRail}').scrollLeft) > 1 && !document.querySelectorAll('${categoryControls}')[0].disabled`);
    await evaluate(`document.querySelectorAll('${categoryControls}')[0].click()`);
    await until(`Math.abs(document.querySelector('${categoryRail}').scrollLeft) <= 1`);
    const productTitles = await evaluate(`[...document.querySelectorAll('${productGroup} h3')].map(heading => heading.textContent)`);
    assert.deepEqual(productTitles, data.products.map(product => product.name));
    if (locale === "en") {
      for (const product of persianOnly) {
        assert.ok(!data.products.some(other => other.id === product.id), product.name);
        assert.ok(!productTitles.includes(product.name), product.name);
      }
    }
    assert.ok(await evaluate(`document.querySelectorAll('${productGroup} del').length > 0`));
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${blogGroup} h3')].map(heading => heading.textContent)`),
      data.posts.map(post => post.title));
    assert.equal(await evaluate(`document.querySelectorAll('${blogGroup} time[datetime]').length`), data.posts.length);

    const category = data.categories[0];
    await evaluate(`document.querySelector('${categoryRail} a').click()`);
    // F-022: a category card opens the raw models of that category.
    await until(`location.pathname === "${pathFor(locale, "products/")}" && new URLSearchParams(location.search).get("type") === "raw" && new URLSearchParams(location.search).get("category") === "${category.slug}" && document.querySelector("main h1")`);
    // The same category filters the ready products to exactly what the API returns.
    const filtered = await (await fetch(`${api}/v1/catalog-listing?locale=${locale}&type=ready&category=${category.slug}`)).json();
    assert.ok(filtered.data.length > 0, "the fixture category has ready products");
    await send("Page.navigate", { url: `${origin}${pathFor(locale, "products/")}?type=ready&category=${category.slug}` });
    await until(`new URLSearchParams(location.search).get("type") === "ready" && document.querySelector('[data-testid="product-grid"] article')`);
    assert.deepEqual(await evaluate('[...document.querySelectorAll("[data-testid=product-grid] h2")].map(heading => heading.textContent)'),
      filtered.data.map(product => product.name));

    await send("Page.navigate", { url: `${origin}${path}` });
    const blogList = pathFor(locale, "blog/");
    await until(`location.pathname === "${path}" && document.getElementById("home-blog-heading")`);
    await evaluate(`document.getElementById("home-blog-heading").parentElement.querySelector('a[href="${blogList}"]').click()`);
    await until(`location.pathname === "${blogList}" && document.querySelector("article h2")`);
    assert.equal(await evaluate("document.querySelector('article h2').textContent"), data.posts[0].title);
    const detail = pathFor(locale, `blog/${data.posts[0].slug}/`);
    await evaluate(`document.querySelector('main a[href="${detail}"]').click()`);
    await until(`location.pathname === "${detail}" && document.querySelector("main h1")?.textContent === ${JSON.stringify(data.posts[0].title)}`);
    const registration = await fetch(`${origin}${pathFor(locale, "designer/register/")}`);
    assert.equal(registration.status, 200);
    assert.equal(new URL(registration.url).pathname, pathFor(locale, "login/"));
    assert.equal(new URL(registration.url).searchParams.get("designer"), "1");
    assert.equal(new URL(registration.url).searchParams.get("view"), null);
    for (const route of ["about/", "contact/", "terms/", "privacy-policy/"]) {
      const href = pathFor(locale, route);
      assert.ok(await evaluate(`Boolean(document.querySelector('footer a[href="${href}"]'))`), href);
      assert.ok((await fetch(`${origin}${href}`)).ok, href);
    }
    console.log(`PASS ${locale}: category controls and filter, product visibility and prices, blog archive and detail`);
  }
  if (empty) console.log("PASS fa/en: empty sections are hidden and shared account entry remains available");

  if (testAdmin && !empty) {
    const login = await fetch(`${api}/fa/v1/auth/panel/login`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "09120000002", password: "LocalFixtureTest2026!" }),
    });
    assert.ok(login.ok);
    const { data: { access_token } } = await login.json();
    assert.ok((await send("Network.setCookie", { name: "auth_token", value: access_token, url: origin })).success);
    // The home settings moved to the site content page: draft, reload, publish.
    const settingsPage = "/grdl-pnl/pages/content/";
    const eyebrow = "Browser eyebrow";
    const field = value => `[...document.querySelectorAll('input, textarea')].find(input => input.value === ${JSON.stringify(value)})`;
    const press = label => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === "${label}" && !button.disabled)`;
    await send("Page.navigate", { url: `${origin}${settingsPage}` });
    await until(`location.pathname === "${settingsPage}" && ${field("Your taste, your style")}`);
    await evaluate(`(() => {
      const input = ${field("Your taste, your style")};
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, ${JSON.stringify(eyebrow)});
      input.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    await until(press("ذخیرهٔ پیش‌نویس"));
    await evaluate(`${press("ذخیرهٔ پیش‌نویس")}.click()`);
    await until(press("انتشار"));
    const published = async () => (await (await fetch(`${api}/v1/site-content/home?locale=en`)).json()).hero.eyebrow;
    assert.equal(await published(), "Your taste, your style");
    await send("Page.navigate", { url: `${origin}${settingsPage}` });
    await until(`${field(eyebrow)} && ${press("انتشار")}`);
    await evaluate(`${press("انتشار")}.click()`);
    for (let attempt = 0; attempt < 40 && await published() !== eyebrow; attempt++) await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(await published(), eyebrow);
    console.log("PASS admin: home content draft stays private, persists after reload and publishes");
  }
} finally {
  await fetch(`${chrome}/json/close/${tab.id}`);
  ws.close();
}
