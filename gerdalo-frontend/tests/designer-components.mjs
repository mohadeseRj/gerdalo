import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

// Component smoke checks against disposable Laravel fixtures and a local Next.js build.
const origin = new URL(process.env.DESIGNER_TEST_ORIGIN ?? "http://127.0.0.1:3187");
const api = new URL(process.env.DESIGNER_TEST_API ?? "http://127.0.0.1:8186/api/");
const cdp = new URL(process.env.DESIGNER_TEST_CDP ?? "http://127.0.0.1:9228");
for (const url of [origin, api, cdp]) assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const words = JSON.parse(await readFile(new URL("../src/dictionaries/fa/designer.json", import.meta.url), "utf8"));
const common = JSON.parse(await readFile(new URL("../src/dictionaries/fa/common.json", import.meta.url), "utf8"));
const seller = common.seller;
const password = "Designer-fixture-123";
const tab = await (await fetch(new URL("/json/new?about:blank", cdp), { method: "PUT" })).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

const pending = new Map();
let sequence = 0;
socket.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  pending.get(message.id)?.(message);
  pending.delete(message.id);
});
async function send(method, params = {}) {
  const id = ++sequence;
  const response = new Promise(resolve => pending.set(id, resolve));
  socket.send(JSON.stringify({ id, method, params }));
  const message = await response;
  if (message.error) throw new Error(JSON.stringify(message.error));
  return message.result;
}
async function evaluate(expression) {
  const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? expression);
  return response.result.value;
}
async function until(expression) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await new Promise(resolve => setTimeout(resolve, 125));
  }
  throw new Error(`Timed out: ${expression}`);
}
const quote = JSON.stringify;
const selector = css => `document.querySelector(${quote(css)})`;
const hydrated = css => `Object.keys(${selector(css)} ?? {}).some(key => key.startsWith('__reactProps$'))`;
const contains = text => `document.body?.innerText.includes(${quote(text)})`;
const button = (text, scope = "document") => `[...${scope}.querySelectorAll('button')].find(button => button.textContent.trim() === ${quote(text)})`;
const click = expression => evaluate(`${expression}.click()`);
async function open(path, ready) {
  await send("Page.navigate", { url: new URL(path, origin).href });
  await until(`location.pathname === ${quote(path)} && (${ready})`);
}
function setInput(name, value) {
  return setValue(`input[name="${name}"]`, value);
}
function setValue(css, value) {
  return evaluate(`(() => {
    const input = ${selector(css)};
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, ${quote(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}
// Accounts sign in with a mobile number and the local demo code (SMS_DEMO_CODE).
const phones = { buyer: "09111112340", workflow: "09111112341", pending: "09111112342", fixture: "09111112345" };
const otp = process.env.DESIGNER_TEST_OTP ?? "123456";
const sessions = new Map();
const useToken = token => evaluate(`localStorage.removeItem('auth_user'); localStorage.setItem('auth_token', ${quote(token)});
  document.cookie = ${quote(`auth_token=${token}; path=/; SameSite=Lax`)}`);
const clearSession = () => send("Storage.clearDataForOrigin", { origin: origin.origin, storageTypes: "cookies,local_storage" });
async function requestCode(account, destination) {
  await clearSession();
  await evaluate("location.origin !== 'null' && sessionStorage.clear()");
  await send("Page.navigate", { url: new URL(`/login/?${new URLSearchParams({ next: destination })}`, origin).href });
  await until(`location.pathname === '/login/' && ${hydrated('input[name="phone"]')}`);
  await setInput("phone", phones[account]);
  await until(`!${selector('form:has(input[name="phone"]) button[type="submit"]')}.disabled`);
  await click(selector('form:has(input[name="phone"]) button[type="submit"]'));
  // The field stays disabled while the code is being sent.
  await until(`${selector('input[name="otp"]')} && !${selector('input[name="otp"]')}.disabled`);
}
async function signIn(account, destination = "/studio/") {
  if (!sessions.has(account)) {
    await requestCode(account, destination);
    await setInput("otp", otp);
    await until("localStorage.getItem('auth_token') && location.pathname !== '/login/'");
    sessions.set(account, await evaluate("localStorage.getItem('auth_token')"));
  } else {
    await clearSession();
    await useToken(sessions.get(account));
  }
  await send("Page.navigate", { url: new URL(destination, origin).href });
  await until(`location.pathname === ${quote(destination.split("?")[0])}`);
}
async function adminSession() {
  const response = await fetch(new URL("fa/v1/auth/panel/login", api), {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ phone: "09120000001", password }),
  });
  assert.equal(response.status, 200);
  const { data } = await response.json();
  await useToken(data.access_token);
}

// The six-step seller form is covered by SellerRequestTest; this sends a complete one through the same API.
async function submitApplication(token) {
  const headers = { Authorization: "Bearer " + token, Accept: "application/json" };
  const call = async (path, options = {}) => {
    const response = await fetch(new URL("fa/v1/account/" + path, api), { ...options, headers: { ...headers, ...options.headers } });
    assert.ok(response.ok, path + " returned " + response.status + ": " + (response.ok ? "" : await response.text()));
    return response.json();
  };
  const png = await evaluate(`(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 50; return canvas.toDataURL('image/png').split(',')[1]; })()`);
  const file = await call("seller-application/files", { method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-File-Kind": "identity" }, body: Buffer.from(png, "base64") });
  const province = (await call("address-locations")).data[0];
  const digits = "0000000000000000000001";
  const check = 98 - Number(BigInt(digits.slice(-8) + "182700") % 97n);
  const birth = new Date();
  birth.setFullYear(birth.getFullYear() - 20);
  await call("seller-application/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    revision: 0, step: 1, fields: {
      first_name: "Fixture", last_name: "Buyer", national_id: "1234567891", birth_date: birth.toISOString().slice(0, 10), document: "card",
      identity_file: file.id, iban: "IR" + String(check).padStart(2, "0") + digits, card: "1234567890123456", holder: "Fixture Buyer",
      province_id: province.id, city_id: province.cities[0].id, postal_code: "1234567890", address_line: "نشانی آزمایشی برای بررسی",
      artist: "طرح آبی", experience: "beginner", specialties: ["logo"], terms_version: 1,
      accept_terms: true, accept_accuracy: true, accept_rights: true,
    },
  }) });
}

async function chooseOption(id, label) {
  const control = selector(`#${id}`);
  await until(`${control} && ${control}.getAttribute('aria-disabled') !== 'true'`);
  await evaluate(`${control}.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))`);
  const option = `[...document.querySelectorAll('[role="option"]')].find(item => item.textContent.trim() === ${quote(label)})`;
  await until(option);
  await click(option);
}

async function productWorkflow() {
  const title = "طرح مرورگر " + randomUUID().slice(0, 7);
  const rejection = "دلیل آزمایشی رد " + randomUUID().slice(0, 6);
  const next = button(words.nextStep);
  const previous = button(words.previousStep);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await signIn("workflow");
  await until("location.pathname === '/studio/'");
  await open("/studio/products/new/", hydrated("#designer-product-type"));
  await chooseOption("designer-product-type", "mug");
  await until(`${next} && !${next}.disabled`);
  await click(next);

  const file = selector("#designer-artwork-file");
  await until(hydrated("#designer-artwork-file"));
  const selectFile = valid => evaluate(`(async () => {
    let bytes = new Blob(['Invalid raster fixture'], { type: 'image/png' });
    if (${Boolean(valid)}) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 120;
      const context = canvas.getContext('2d');
      context.fillStyle = '#e0b132';
      context.fillRect(0, 0, 120, 120);
      bytes = await new Promise(resolve => canvas.toBlob(resolve));
    }
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'browser-art.png', { type: 'image/png' }));
    ${file}.files = transfer.files;
    ${file}.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await selectFile(false);
  await click(button(words.uploadDesign));
  await until(contains(words.designErrors.format));
  await selectFile(true);
  await click(next);
  await until(selector("fieldset input[type=checkbox]"));
  await click(previous);
  assert.equal(await evaluate(`${file}.files[0]?.name`), "browser-art.png");
  await click(button(words.uploadDesign));
  await until(contains(words.designUploaded));
  const preview = selector('img[alt*="browser-art.png"]');
  await until(`${preview}?.naturalWidth > 0`);

  await click(next);
  await click(selector("fieldset input[type=checkbox]"));
  await click(next);
  const factor = selector('input[type="range"]');
  await until(contains("۵۴٬۰۰۰"));
  await evaluate(`${factor}.focus()`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  const chosen = await evaluate(`${factor}.value`);
  assert.notEqual(chosen, "100");
  await click(previous);
  assert.equal(await evaluate(`${selector("fieldset input[type=checkbox]")}.checked`), true);
  await click(next);
  assert.equal(await evaluate(`${factor}.value`), chosen);
  await click(next);
  await click(next);
  await click(button(words.sendToReview));
  await until(contains(words.productValidation));
  await until(button(words.productFields.translations_fa_name));
  await click(button(words.productFields.translations_fa_name));
  await setValue("#designer-product-name-fa", title);
  const bio = selector('[lang="fa"] [contenteditable="true"][role="textbox"]');
  await until(bio);
  await evaluate(`${bio}.focus()`);
  await send("Input.insertText", { text: "توضیح آزمایشی طرح گردالو" });
  await click(next);
  await click(button(words.sendToReview));
  await until(contains(words.productSubmitted));
  assert.equal(await evaluate("document.documentElement.dir"), "rtl");
  assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true);
  console.log("PASS six product steps, invalid file, private preview, state preservation, price and submission validation");

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await adminSession();
  await open("/grdl-pnl/designers/product-reviews/", selector("#review-search"));
  await setInput("q", title);
  await click(button(words.searchButton));
  const row = `[...document.querySelectorAll('tbody tr')].find(item => item.innerText.includes(${quote(title)}))`;
  await until(row);
  await click(`(${row}).querySelector('button')`);
  const dialog = selector('[role="dialog"]');
  await until(button(words.actions.reject, dialog));
  await click(button(words.actions.reject, dialog));
  await setValue("textarea#product-review-reason", rejection);
  await click(`${dialog}.querySelector('button[type="submit"]')`);
  await until(`${dialog}.innerText.includes(${quote(rejection)})`);
  await signIn("workflow");
  await until("location.pathname === '/studio/'");
  await open("/studio/products/", contains(rejection));
  assert.equal(await evaluate(contains(title)), true);
  console.log("PASS admin review queue, recorded rejection and designer rejection reason");

  const productRow = `[...document.querySelectorAll('tbody tr')].find(item => item.innerText.includes(${quote(title)}))`;
  const remove = button(words.deleteProduct, `(${productRow})`);
  await until(remove);
  const productId = await evaluate(`(${productRow}).querySelector('a').pathname.split('/').filter(Boolean).at(-1)`);
  await click(remove);
  await until(`${dialog}?.innerText.includes(${quote(common.catalogDeletion.product.replace("{name}", title))})`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await until(`!${dialog}`);
  assert.equal(await evaluate(contains(title)), true);
  await click(remove);
  const confirm = button(words.deleteProduct, dialog);
  await until(confirm);
  await click(confirm);
  await until(`!${productRow}`);
  const token = await evaluate("localStorage.getItem('auth_token')");
  const deleted = await fetch(new URL(`fa/v1/designer/products/${productId}`, api), {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
  });
  assert.equal(deleted.status, 404);
  console.log("PASS product deletion confirmation preserves the row on cancel and removes it on confirm");
}

async function taxonomyPanel() {
  const labels = JSON.parse(await readFile(new URL("../src/dictionaries/fa/taxonomyPanel.json", import.meta.url), "utf8"));
  const slug = "browser-" + randomUUID().slice(0, 7);
  const add = button(labels.add);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await signIn("fixture");
  await until("location.pathname === '/studio/'");
  const token = await evaluate("localStorage.getItem('auth_token')");
  const auth = { Authorization: "Bearer " + token, Accept: "application/json" };
  const choices = await (await fetch(new URL("fa/v1/designer/collections/products", api), { headers: auth })).json();
  const product = choices.data.find(row => row.status === "published");
  assert.ok(product);
  await open("/studio/taxonomies/", add);
  await click(add);
  const faTab = selector('[role="tab"][id$="-tab-fa"]');
  const enTab = selector('[role="tab"][id$="-tab-en"]');
  const memberButton = button(product.name);
  const save = button(labels.save);
  await until(faTab);
  await chooseOption(await evaluate(`${selector('[lang="fa"][role="tabpanel"] [role="combobox"]')}.id`), labels.published);
  await click(save);
  await until(`${faTab}.textContent.includes(${quote(labels.invalidTab)})`);
  await setValue('[lang="fa"][role="tabpanel"] input[id$="-name"]', slug);
  await setValue('[lang="fa"][role="tabpanel"] input[id$="-slug"]', slug);
  await click(enTab);
  assert.equal(await evaluate(`${enTab}.getAttribute('aria-selected')`), "true");
  await setValue('[lang="en"][role="tabpanel"] input[id$="-name"]', "English browser draft");
  await until(memberButton);
  await click(memberButton);
  const remove = selector(`button[aria-label="${labels.removeProduct.replace("{name}", product.name)}"]`);
  await until(remove);
  await click(remove);
  await until(memberButton);
  await click(memberButton);
  await click(save);
  await until(contains(labels.saved));
  const pathname = "/designers/designer-fixture-fa/collections/" + slug + "/";
  const publicApi = new URL("v1" + pathname.slice(0, -1), api);
  const publicEntry = await (await fetch(publicApi)).json();
  assert.equal(publicEntry.products.total, 1);
  assert.deepEqual(publicEntry.available_locales, ["fa"]);
  console.log("PASS taxonomy tabs, field errors, add/remove and save");

  await open("/studio/products/" + product.id + "/", hydrated("#designer-product-type"));
  const next = button(words.nextStep);
  for (let step = 0; step < 4; step++) {
    await until(`${next} && !${next}.disabled`);
    await click(next);
  }
  const quick = 'input[id$="-quick"]';
  await until(hydrated(quick));
  await setValue(quick, slug + "-tag");
  await evaluate(`${selector(quick)}.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await until(contains(labels.quickTagCreated));
  await click(button(words.save));
  await until(contains(words.saved));
  const saved = await (await fetch(new URL("fa/v1/designer/products/" + product.id, api), { headers: auth })).json();
  assert.equal(saved.data.review_status, "approved");
  const tags = await (await fetch(new URL("fa/v1/designer/tags?q=" + slug, api), { headers: auth })).json();
  const tag = tags.data.find(row => row.translations.fa?.slug === slug + "-tag");
  assert.ok(saved.data.tag_ids.includes(tag?.id));
  console.log("PASS Enter creates an owned tag and membership keeps the product approved");

  if (process.env.DESIGNER_TAXONOMY_PUBLIC === "1") {
    await publicTaxonomy({ labels, slug, pathname, product, auth, tag });
  }
}

async function publicTaxonomy({ labels, slug, pathname, product, auth, tag }) {
  const publish = await fetch(new URL("fa/v1/designer/tags/" + tag.id, api), {
    method: "PUT", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ version: tag.version, translations: { fa: { status: "published" } } }),
  });
  assert.equal(publish.status, 200);
  const robots = selector('meta[name="robots"]');
  const canonical = selector('link[rel="canonical"]');
  const linkTo = path => selector(`main a[href^="${path}"]`);
  const tagPath = "/designers/designer-fixture-fa/tags/" + slug + "-tag/";
  await open(pathname, selector("main h1"));
  await until(`${robots}?.content.includes('noindex')`);
  assert.equal(await evaluate(`${canonical}.href`), new URL(pathname, origin).href);
  assert.equal(await evaluate("document.documentElement.dir"), "rtl");
  await until(linkTo("/products/product-fixture-fa"));
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await open(tagPath, selector("main h1"));
  await until(`${robots}?.content.includes('noindex')`);
  await open("/products/product-fixture-fa/", linkTo(pathname.slice(0, -1)));
  assert.ok(await evaluate(`Boolean(${linkTo(tagPath.slice(0, -1))})`));
  await open("/designers/designer-fixture-fa/", linkTo(pathname.slice(0, -1)));
  await open(pathname, `${selector('meta[name="catalog-taxonomy-paths"]')} && ${selector('main h1')}`);
  const { website: { header } } = JSON.parse(await readFile(new URL("../src/dictionaries/fa/common.json", import.meta.url), "utf8"));
  const menuButton = `button[aria-label="${header.openMenu}"]`;
  await until(hydrated(menuButton));
  await click(selector(menuButton));
  const switcher = "[...document.querySelectorAll('button[aria-controls=header-language-menu]')].find(button => button.getClientRects().length)";
  const english = "[...document.querySelectorAll('[role=menuitemradio]')].find(button => button.getClientRects().length && button.innerText === 'English')";
  await until(`${switcher} && Object.keys(${switcher}).some(key => key.startsWith('__reactProps$'))`);
  await click(switcher);
  await until(english);
  await click(english);
  await until("location.pathname === '/en/products/'");
  console.log("PASS public links, RTL, canonical, noindex and unpublished locale fallback");

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await adminSession();
  await open("/grdl-pnl/catalog/taxonomies/", hydrated("#taxonomy-search"));
  await setValue("#taxonomy-search", slug);
  const edit = button(labels.edit);
  await until(`${edit} && ${contains(slug)}`);
  await click(edit);
  const block = `[...document.querySelectorAll('input[type=checkbox]')].find(input => [...input.labels].some(label => label.textContent.trim() === ${quote(labels.blocked)}))`;
  await until(`${block} && !${block}.disabled`);
  await click(block);
  await click(button(labels.save));
  await until(contains(labels.saved));
  assert.equal((await fetch(new URL(pathname, origin))).status, 404);
  assert.equal((await fetch(new URL("v1" + pathname.slice(0, -1), api))).status, 404);
  console.log("PASS designer publishes through studio and administrator moderation makes the public page return 404");

  const adminToken = await evaluate("localStorage.getItem('auth_token')");
  const admin = { Authorization: "Bearer " + adminToken, Accept: "application/json", "Content-Type": "application/json" };
  const endpoint = new URL("v1/admin/catalog/collections", api);
  const publicSlug = slug + "-admin";
  const response = await fetch(endpoint, { method: "POST", headers: admin, body: JSON.stringify({
    translations: {
      fa: { name: "Browser admin collection", slug: publicSlug + "-fa", status: "published" },
      en: { name: "Browser English collection", slug: publicSlug + "-en", status: "published" },
    },
  }) });
  assert.equal(response.status, 201);
  const administrative = (await response.json()).data;
  const sitemap = new URL("/sitemap.xml", origin);
  const collectionUrl = "/en/collections/" + publicSlug + "-en/";
  await open(collectionUrl, selector("main h1"));
  await until(`${robots}?.content === 'index, follow'`);
  await until(contains("There are no products to display here yet."));
  assert.equal(await evaluate("document.documentElement.dir"), "ltr");
  let xml = await (await fetch(sitemap)).text();
  assert.ok(xml.includes(new URL(collectionUrl, origin).href));
  assert.ok(!xml.includes(pathname) && !xml.includes(tagPath));
  const disable = await fetch(endpoint.href + "/" + administrative.id, {
    method: "PUT", headers: admin, body: JSON.stringify({ version: administrative.version, is_active: false }),
  });
  assert.equal(disable.status, 200);
  xml = await (await fetch(sitemap)).text();
  assert.ok(!xml.includes(collectionUrl));
  console.log("PASS admin index, designer exclusions and fresh sitemap after disabling");
}

async function designerComponents() {
  await send("Page.enable");
  await send("Storage.clearDataForOrigin", { origin: origin.origin, storageTypes: "cookies,local_storage" });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  await signIn("buyer", "/designer-request/?form=1");
  await until(contains(seller.step1));
  await submitApplication(sessions.get("buyer"));
  await signIn("buyer", "/designer-request/?form=1");
  await until(contains(seller.pending_review));
  assert.equal(await evaluate(contains("common.seller.")), false, "No untranslated key");
  console.log("PASS one-time-code sign-in, complete application and pending state");

  const applicationDialog = selector('[role="dialog"]');
  const openApplicationInAdmin = async () => {
    await adminSession();
    await open("/grdl-pnl/designers/", `${selector("tbody tr")} && ${hydrated("#designer-search")}`);
    await setInput("q", "Buyer");
    await click(button(words.searchButton));
    await until("document.querySelectorAll('tbody tr').length === 1");
    await click(selector("tbody button"));
    await until(`${applicationDialog}?.innerText.includes(${quote("طرح آبی")})`);
  };
  const reviewNote = "Please include your portfolio.";
  await openApplicationInAdmin();
  await click(button(words.actions.reject, applicationDialog));
  await until(hydrated("#designer-reason"));
  await setValue("#designer-reason", reviewNote);
  await click(`${applicationDialog}.querySelector('button[type="submit"]')`);
  // The next queued application opens by itself; otherwise the dialog reports the save.
  const decided = `${contains(words.saved)} || !${applicationDialog}?.innerText.includes(${quote("طرح آبی")})`;
  await until(decided);
  await signIn("buyer", "/designer-request/?form=1");
  await until(contains(reviewNote));
  const step = number => `[...document.querySelectorAll('#form button')].find(item => item.textContent.includes(${quote(seller["step" + number])}))`;
  await until(`${step(6)} && !${step(6)}.disabled`);
  await click(step(6));
  await until(selector("#accept_terms input"));
  for (const id of ["accept_terms", "accept_rights", "accept_accuracy"]) {
    if (!await evaluate(`${selector(`#${id} input`)}.checked`)) await click(selector(`#${id} input`));
  }
  await click(button(seller.review));
  await until(button(seller.submit));
  await click(button(seller.submit));
  await until(contains(seller.pending_review));
  await openApplicationInAdmin();
  await click(button(words.actions.approve, applicationDialog));
  await until(decided);
  await signIn("buyer", "/account/");
  await until(selector('a[href="/studio/"]'));
  console.log("PASS admin rejection, private reason, resubmitted application and approval");

  await requestCode("pending", "/account/");
  await setInput("otp", "000000");
  await until(selector('input[name="otp"][aria-invalid="true"]'));
  assert.equal(await evaluate("Boolean(localStorage.getItem('auth_token'))"), false);
  await setInput("otp", otp);
  await until("localStorage.getItem('auth_token') && location.pathname === '/account/'");
  console.log("PASS wrong code is refused and a pending designer keeps buyer access");

  await signIn("fixture");
  const studioWords = JSON.parse(await readFile(new URL("../src/dictionaries/fa/studio.json", import.meta.url), "utf8"));
  await until(`location.pathname === '/studio/' && ${contains(studioWords.dashboard)} && ${selector('main h1')}`);
  await open("/studio/terms/", `${selector('input[type="checkbox"]')} || ${contains(words.accepted)}`);
  if (await evaluate(`Boolean(${selector('input[type="checkbox"]')})`)) {
    await until(hydrated('input[type="checkbox"]'));
    await until(`${button(words.saveAcceptance)}?.disabled`);
    await click(selector('input[type="checkbox"]'));
    await until(`!${button(words.saveAcceptance)}?.disabled`);
    await click(button(words.saveAcceptance));
  }
  await until(contains(words.accepted));
  console.log("PASS dashboard and rules checkbox, submission, confirmation");

  await open("/studio/settings/", selector('[role="textbox"][contenteditable="true"]'));
  const phone = await evaluate(`${selector('input[name="phone"]')}.value`) === "09111112346" ? "09111112347" : "09111112346";
  await setInput("phone", phone);
  await until(`!${button(words.save)}?.disabled`);
  assert.equal(await evaluate(`(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  })()`), true);
  await click(button(words.save));
  await until(contains(words.saved));
  assert.equal(await evaluate(`${selector('input[name="phone"]')}.value`), phone);
  await until(`${selector('[role="textbox"][contenteditable="true"]')}?.getAttribute('aria-labelledby')`);
  assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true);
  console.log("PASS account settings, labels, save and unsaved change warning");

  const avatarInput = selector('input[name="avatar"]');
  await evaluate(`(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const image = await new Promise(resolve => canvas.toBlob(resolve));
    const transfer = new DataTransfer();
    transfer.items.add(new File([image], 'small.png', { type: 'image/png' }));
    ${avatarInput}.files = transfer.files;
    ${avatarInput}.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await until(`!${button(words.uploadAvatar)}?.disabled`);
  await click(button(words.uploadAvatar));
  await until(`${avatarInput}.getAttribute('aria-invalid') === 'true'`);
  await evaluate(`${avatarInput}.value = ''; ${avatarInput}.dispatchEvent(new Event('change', { bubbles: true }));`);
  await click(button(words.sendCode));
  await until(contains(words.codeSent));
  console.log("PASS avatar validation feedback and password email code request");

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await adminSession();
  await open("/grdl-pnl/designers/", selector("tbody tr"));
  await setInput("q", "designer-test-fixture@example.test");
  await click(button(words.searchButton));
  await until("document.querySelectorAll('tbody tr').length === 1");
  await click(selector("tbody button"));
  const dialog = selector('[role="dialog"]');
  await until(button(words.editProfile, dialog));
  await click(button(words.editProfile, dialog));
  const englishTab = selector('button[role="tab"][id$="-tab-en"]');
  await until(englishTab);
  await click(englishTab);
  await until(selector('input[name="translations.en.name"]'));
  const englishName = await evaluate(`${selector('input[name="translations.en.name"]')}.value`) === "Updated English Designer"
    ? "Updated English Designer Again" : "Updated English Designer";
  await setInput("translations.en.name", englishName);
  await click(button(words.save, dialog));
  await until(`${dialog}?.innerText.includes(${quote(words.saved)})`);
  await open("/en/designers/designer-fixture-en/", contains(englishName));
  assert.equal(await evaluate(contains(phone)), false);
  console.log("PASS admin search, detail, English profile editing and public privacy");
  if (process.env.DESIGNER_WORKFLOW_COMPONENTS === "1") {
    await productWorkflow();
  }
}

try {
  if (process.env.DESIGNER_TAXONOMY_COMPONENTS === "1") {
    await taxonomyPanel();
  } else {
    await designerComponents();
  }
} finally {
  socket.close();
  await fetch(new URL(`/json/close/${tab.id}`, cdp)).catch(() => undefined);
}
