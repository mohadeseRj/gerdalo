import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Run against a disposable local API and a local Next.js server with Chrome CDP enabled.
const origin = process.env.CATALOG_TEST_ORIGIN ?? 'http://127.0.0.1:3186';
const api = process.env.CATALOG_TEST_API ?? 'http://localhost:8000/api';
const cdp = process.env.CATALOG_TEST_CDP ?? 'http://127.0.0.1:9223';
const email = process.env.CATALOG_TEST_EMAIL;
const password = process.env.CATALOG_TEST_PASSWORD;
assert.ok(email?.endsWith('@example.test') && password, 'Dedicated fixture credentials are required.');
for (const url of [origin, api, cdp]) assert.ok(['127.0.0.1', 'localhost'].includes(new URL(url).hostname));

const login = await fetch(api + '/fa/v1/auth/login', {
  method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
assert.equal(login.status, 200);
const { data: { access_token: token } } = await login.json();
const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
assert.equal(claims.type, 'admin');
assert.ok(claims.exp > Date.now() / 1000, 'Fixture access token expired.');
const request = async (path, method, data) => {
  const response = await fetch(api + path, {
    method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  assert.ok(response.ok, path + ' returned ' + response.status + ': ' + (response.ok ? '' : await response.text()));
  return response.json();
};

const adminRoute = await fetch(origin + '/en/grdl-pnl/catalog/categories/?page=2', { redirect: 'manual' });
assert.equal(adminRoute.status, 308);
assert.equal(new URL(adminRoute.headers.get('location'), origin).pathname, '/grdl-pnl/catalog/categories/');
assert.equal(new URL(adminRoute.headers.get('location'), origin).search, '?page=2');
assert.equal((await fetch(origin + '/en/authentication/sign-in/')).status, 200);
const dashboard = await fetch(origin + '/grdl-pnl/catalog/categories/', {
  redirect: 'manual', headers: { Cookie: 'auth_token=' + token },
});
assert.equal(dashboard.status, 200, 'Authenticated panel redirected to ' + dashboard.headers.get('location'));

const suffix = randomUUID().slice(0, 7);
const completeName = 'Ready ' + suffix;
const incompleteName = 'Incomplete ' + suffix;
const admin = '/v1/admin/catalog';
await request(admin + '/languages', 'POST', { code: 'de', name: 'Deutsch', direction: 'ltr', is_active: true, position: 3 });
const category = await request(admin + '/categories', 'POST', {
  translations: { en: { name: incompleteName } },
});

const tab = await (await fetch(cdp + '/json/new?about:blank', { method: 'PUT' })).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Browser CDP connection timed out.')), 10000);
  socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
  socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Browser CDP connection failed.')); }, { once: true });
});
let messageId = 0;
const pending = new Map();
let confirmation;
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Page.javascriptDialogOpening') {
    confirmation = message.params.message;
    void send('Page.handleJavaScriptDialog', { accept: false });
  }
  if (message.id) {
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  }
});
async function send(method, params = {}) {
  const id = ++messageId;
  const response = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Browser operation timed out: ' + method));
    }, 14000);
    pending.set(id, message => { clearTimeout(timer); resolve(message); });
  });
  socket.send(JSON.stringify({ id, method, params }));
  const message = await response;
  if (message.error) throw new Error(JSON.stringify(message.error));
  return message.result;
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true });
  assert.ok(!result.exceptionDetails, 'Failed browser expression: ' + expression);
  return result.result.value;
}
async function until(expression) {
  for (let attempt = 0; attempt < 240; attempt++) {
    if (await evaluate('Boolean(' + expression + ')')) return;
    await new Promise(resolve => setTimeout(resolve, 125));
  }
  const page = await evaluate('({ path: location.pathname, title: document.title, text: document.body?.innerText.slice(0, 360) })');
  throw new Error('Timed out: ' + expression + '\n' + JSON.stringify(page));
}
const quoted = JSON.stringify;
const byText = (selector, value) =>
  '[...document.querySelectorAll(' + quoted(selector) + ')].find(el => el.getClientRects().length && el.textContent.trim() === ' + quoted(value) + ')';
const clickText = async (selector, value) => {
  const element = byText(selector, value);
  await until(element + ' && !(' + element + ').disabled');
  await evaluate('(' + element + ').click()');
};
const input = async (selector, value) => {
  await until('document.querySelector(' + quoted(selector) + ')');
  await evaluate('(() => { const el = document.querySelector(' + quoted(selector) + '); ' +
    'Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ' + quoted(value) + '); ' +
    'el.dispatchEvent(new Event("input", { bubbles: true })); })()');
};
const select = async (label, option, scope = '') => {
  const control = '[...document.querySelectorAll(' + quoted(scope + '[role=combobox]') + ')].find(el => el.getClientRects().length && ' +
    '(el.getAttribute("aria-labelledby") || "").split(" ").some(id => document.getElementById(id)?.textContent.trim() === ' + quoted(label) + '))';
  await until(control);
  await evaluate('(' + control + ').dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))');
  await clickText('[role=option]', option);
};
const panel = '[role=tabpanel]:not([hidden])';
const activeTab = '[role=tab][aria-selected=true]';

try {
  await send('Page.enable');
  await send('Runtime.enable');
  assert.equal((await send('Network.setCookie', { name: 'auth_token', value: token, url: origin })).success, true);
  const opening = await send('Page.navigate', { url: origin + '/grdl-pnl/catalog/categories/' });
  assert.equal(opening.errorText, undefined, opening.errorText);
  await until(byText('button', 'دسته‌بندی جدید'));
  assert.equal(await evaluate('document.documentElement.lang + ":" + document.documentElement.dir'), 'fa:rtl');
  await clickText('button', 'دسته‌بندی جدید');
  await until(byText('[role=tab]', 'Deutsch'));
  await clickText('button', 'فقط انگلیسی');
  await clickText('[role=dialog] button', 'ذخیره');
  await until('document.querySelector(' + quoted(activeTab) + ')?.textContent.includes("English")');
  assert.equal(await evaluate('document.querySelector(' + quoted(panel) + ')?.dir'), 'ltr');
  assert.ok(await evaluate('document.querySelector(' + quoted(panel + ' input[aria-invalid=true]') + ')?.getAttribute("aria-describedby")'));
  await input(panel + ' input[id$="-name"]', completeName);
  await until('document.querySelector(' + quoted(panel + ' input[id$="-slug"]') + ')?.value === ' + quoted('ready-' + suffix));
  await clickText('[role=tab]', 'Deutsch');
  await input(panel + ' input[id$="-name"]', 'Entwurf');
  const currentTab = 'document.querySelector(' + quoted(activeTab) + ')';
  await evaluate(currentTab + '.focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await until(currentTab + '?.textContent !== "Deutsch"');
  await clickText('[role=tab]', 'English · دارای خطا');
  assert.equal(await evaluate('document.querySelector(' + quoted(panel + ' input[id$="-name"]') + ')?.value'), completeName);
  await clickText('[role=dialog] button', 'انصراف');
  assert.ok(confirmation?.includes('ذخیره نشده‌اند'));
  await clickText('[role=dialog] button', 'ذخیره');
  await until(byText('th', completeName) + ' && !document.querySelector("[role=dialog]")');

  const rows = await request(admin + '/categories', 'GET');
  const ready = rows.categories.data.find(row => row.translations.en?.name === completeName);
  assert.equal(ready.translations.en.status, 'published');
  assert.equal(ready.translations.fa.status, 'draft');
  assert.equal(ready.translations.de.name, 'Entwurf');
  for (const name of [completeName, incompleteName]) {
    const checkbox = 'document.querySelector(' + quoted('input[aria-label="انتخاب ' + name + '"]') + ')';
    await until(checkbox);
    await evaluate(checkbox + '.click()');
  }
  await select('زبان عملیات گروهی', 'English');
  await clickText('button', 'انتشار گروهی');
  await clickText('[role=dialog] button', 'تأیید');
  await until('document.querySelector("[role=alert]")?.textContent.includes("ردیف به‌روزرسانی شد")');
  assert.ok(await evaluate('document.querySelector("[role=alert]").textContent.includes(' + quoted('ردیف ' + category.id) + ')'));
  assert.ok(await evaluate('document.querySelector("[role=alert]").textContent.includes("نامک")'));

  await send('Page.navigate', { url: origin + '/grdl-pnl/catalog/products/' });
  await clickText('button', 'محصول جدید');
  await clickText('button', 'فقط انگلیسی');
  await clickText('[role=tab]', 'English');
  await input(panel + ' input[id$="-name"]', completeName);
  await input(panel + ' input[id$="-slug"]', 'public-' + suffix);
  await select('وضعیت کلی محصول', 'منتشرشده', '[role=dialog] ');
  await select('دسته‌بندی', incompleteName, '[role=dialog] ');
  await until('[...document.querySelectorAll("[role=alert]")].some(alert => alert.textContent.includes("بدون دسته نمایش داده می‌شود"))');
  await select('دسته‌بندی', completeName, '[role=dialog] ');
  await clickText('[role=dialog] button', 'ذخیره');
  await until(byText('th', completeName));
  const products = await request(admin + '/products', 'GET');
  const product = products.products.data.find(row => row.translations.en?.slug === 'public-' + suffix);
  assert.equal(product.translations.en.status, 'published');
  assert.equal(product.translations.fa.status, 'draft');
  const detail = await request('/v1/products/public-' + suffix + '?locale=en', 'GET');
  assert.deepEqual(detail.available_locales, ['en']);
  assert.equal(detail.id, product.id);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: origin + '/en/products/public-' + suffix + '/' });
  await until('document.querySelector("meta[name=catalog-product-locales]")?.content === "en"');
  const switcher = '[...document.querySelectorAll("button[aria-haspopup=menu]")].find(button => button.getClientRects().length && button.textContent.includes("EN"))';
  await until(switcher);
  for (let attempt = 0; attempt < 8; attempt++) {
    if (await evaluate(switcher + '?.getAttribute("aria-expanded") === "true"')) break;
    await evaluate(switcher + '?.click()');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  await clickText('[role=menuitemradio]', 'فارسی');
  await until('location.pathname === "/products/" && document.documentElement.lang === "fa" && document.querySelector("main h1")');
  await request(admin + '/languages/en', 'PUT', {
    code: 'en', name: 'English', direction: 'ltr', is_active: false, position: 1,
  });
  await send('Page.reload', { ignoreCache: true });
  await until('document.documentElement.lang === "fa" && document.querySelector("main h1") && !document.querySelector("button[aria-controls=header-language-menu]")');
  console.log('PASS Persian admin, accessible dynamic tabs, retained values, language errors, unsaved warning, single and partial bulk publication, and public language fallback');
} finally {
  socket.close();
  await fetch(cdp + '/json/close/' + tab.id);
}
