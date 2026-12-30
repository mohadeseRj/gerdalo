// Browser component tests against the actual local app and catalog; no API mocks.
// Start Chrome headless with a dedicated profile and --remote-debugging-port=9223.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const origin = process.env.PRODUCTS_TEST_ORIGIN ?? 'http://localhost:3100';
const tab=await(await fetch('http://localhost:9223/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let id=0;const pending=new Map();
ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id){pending.get(d.id)?.(d);pending.delete(d.id)}});
async function send(method,params={}){const n=++id;const p=new Promise(r=>pending.set(n,r));ws.send(JSON.stringify({id:n,method,params}));const d=await p;if(d.error)throw Error(JSON.stringify(d.error));return d.result;}
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value;
async function until(expression){for(let i=0;i<100;i++){if(await evaluate(`Boolean(${expression})`))return;await new Promise(r=>setTimeout(r,150));}throw Error('Timed out: '+expression);}
const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1000,deviceScaleFactor:1,mobile:false});
const words = locale => JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}/common.json`, import.meta.url), 'utf8')).products;
const cardCount = 'document.querySelectorAll("main article").length';
const columns = 'getComputedStyle(document.querySelector("[data-testid=product-grid]")).gridTemplateColumns.split(" ").length';
const search = name => `new URL(location.href).searchParams.get('${name}')`;
const settled = '!document.querySelector(".MuiSkeleton-root")';
const hydrated = selector => `Object.keys(document.querySelector('${selector}') ?? {}).some(key => key.startsWith('__reactProps'))`;
const key = async (name, code) => {
  await send('Input.dispatchKeyEvent', {type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(name === 'Enter' ? {text: '\r'} : {})});
  await send('Input.dispatchKeyEvent', {type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code});
};
const mouse = async expression => {
  const point = await evaluate(`(() => { const el = ${expression}; el.scrollIntoView({block: 'center'}); const box = el.getBoundingClientRect(); return {x: box.x + box.width / 2, y: box.y + box.height / 2}; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, button: 'left', clickCount: 1, ...point});
};
// A price range that no product can match gives the empty state.
const minimum = async (prefix, value) => {
  await input(`#${prefix}listing-price-from`, value);
  await evaluate(`document.querySelector('#${prefix}listing-price-from').focus()`);
  await key('Enter', 13);
};
const sortBy = async value => {
  await mouse('document.querySelector("#listing-sort")');
  await until(`document.querySelector('[role=option][data-value=${value}]')`);
  await click(`[role=option][data-value=${value}]`);
  await until(`${search('sort')} === '${value}' && !document.querySelector('[role=listbox]')`);
};

for (const locale of ['fa', 'en']) {
  const t = words(locale);
  await send('Page.navigate', {url: `${origin}/${locale}/products/?type=ready`});
  await until(`${cardCount} > 0 && document.documentElement.lang === '${locale}' && ${hydrated('#listing-sort')}`);
  const total = await evaluate(cardCount);
  assert.equal(await evaluate(columns), 4);
  assert.ok(await evaluate(`(()=>{const a=document.querySelector('aside').getBoundingClientRect();const g=document.querySelector('[data-testid=product-grid]').getBoundingClientRect();return ${locale === 'fa' ? 'a.x>g.x' : 'a.x<g.x'};})()`), 'Sidebar follows inline start');
  assert.ok(await evaluate('document.querySelectorAll("article del").length>0'), 'Discount rendering');

  await click('aside .MuiAccordionDetails-root input[type=checkbox]');
  await until(`${search('category')} && ${settled} && ${cardCount} > 0 && ${cardCount} < ${total}`);
  await click('aside .MuiAccordionDetails-root input[type=checkbox]');
  await until(`!${search('category')} && ${cardCount} === ${total}`);

  await minimum('', '999999999');
  await until(`${search('min_price')} === '999999999' && ${settled} && ${cardCount} === 0`);
  assert.ok(await evaluate(`/[0۰]/.test(document.querySelector('[role=status]').textContent)`), 'Empty result announced');
  assert.ok(await evaluate(`document.querySelector('main').textContent.includes(${JSON.stringify(t.filterEmpty)})`));
  await evaluate(`[...document.querySelectorAll('main button')].find(b => b.textContent.trim() === ${JSON.stringify(t.clearFilters)}).click()`);
  await until(`!${search('min_price')} && ${cardCount} === ${total}`);

  await sortBy('price_asc');
  console.log(`PASS desktop ${locale}: cards, discounts, inline start, category, empty/recovery, sort`);
}

const dialog = 'document.querySelector("[role=dialog]")';
let trigger;
await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
for (const [locale, width, perRow] of [['fa', 375, 2], ['en', 900, 3]]) {
  const t = words(locale);
  const format = value => new Intl.NumberFormat(locale).format(value);
  const label = count => `${t.filters} (${count})`;
  trigger = `[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(t.filters + ' (')}))`;
  const restored = count => until(`!${dialog} && document.activeElement === ${trigger} && document.body.style.overflow !== 'hidden' && ${trigger}.textContent.trim() === ${JSON.stringify(label(count))}`);
  const open = async () => { await mouse(trigger); await until(`${dialog}?.getAttribute('aria-modal') === 'true' || document.querySelector('.MuiDialog-root [role=dialog]')`); };

  await send('Emulation.setDeviceMetricsOverride', {width, height: 800, deviceScaleFactor: 1, mobile: false});
  await send('Page.navigate', {url: `${origin}/${locale}/products/?type=ready`});
  await until(`${cardCount} > 0 && document.documentElement.lang === '${locale}' && ${hydrated('#listing-sort')}`);
  const total = await evaluate(cardCount);
  assert.equal(await evaluate('getComputedStyle(document.querySelector("aside")).display'), 'none');
  assert.equal(await evaluate(columns), perRow);
  assert.ok(await evaluate(`${trigger}.offsetHeight >= 36`));

  await open();
  assert.equal(await evaluate(`${dialog}.offsetHeight`), 800, 'Full screen');
  assert.ok(await evaluate(`document.getElementById(${dialog}.getAttribute('aria-labelledby')).textContent.trim().length > 0`));
  assert.equal(await evaluate('document.body.style.overflow'), 'hidden');
  for (let i = 0; i < 8; i++) {
    await key('Tab', 9);
    assert.ok(await evaluate(`${dialog}.contains(document.activeElement)`), 'Tab stays within the dialog');
  }
  await key('Escape', 27);
  await restored(0);

  // The browser back button closes the dialog too.
  await open();
  await evaluate('history.back()');
  await restored(0);

  await open();
  await click('[role=dialog] .MuiAccordionDetails-root input[type=checkbox]');
  await until(`document.querySelector('[role=dialog] .MuiAccordionDetails-root input[type=checkbox]').checked`);
  assert.equal(await evaluate(search('category')), null, 'Nothing changes before apply');
  await click('[data-testid=apply-mobile-filters]');
  await restored(1);
  await until(`${search('category')} && ${settled} && ${cardCount} > 0 && ${cardCount} < ${total}`);

  await open();
  await minimum('mobile-', '999999999');
  await until(`document.querySelector('[data-testid=apply-mobile-filters]').textContent.includes(${JSON.stringify(format(0))})`);
  await click('[data-testid=apply-mobile-filters]');
  await until(`!${dialog} && ${search('min_price')} === '999999999' && ${settled} && ${cardCount} === 0`);
  assert.equal(await evaluate(`${trigger}.textContent.trim()`), label(2));

  await open();
  await evaluate(`[...${dialog}.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(t.removeAll)}).click()`);
  await until(`document.querySelector('[data-testid=apply-mobile-filters]').textContent.includes(${JSON.stringify(format(total))})`);
  await click('[data-testid=apply-mobile-filters]');
  await until(`!${dialog} && !${search('category')} && !${search('min_price')} && ${cardCount} === ${total}`);
  assert.equal(await evaluate(`${trigger}.textContent.trim()`), label(0));

  await sortBy('price_asc');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'No page overflow');
  console.log(`PASS responsive ${locale}: full-screen dialog, focus trap and restoration, Escape/back, apply, count, empty/remove all, sort`);
}
await fetch(`http://localhost:9223/json/close/${tab.id}`);
ws.close();
