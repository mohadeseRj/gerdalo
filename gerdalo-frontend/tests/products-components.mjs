// Browser component tests against the actual local app and catalog; no API mocks.
// Start Chrome headless with a dedicated profile and --remote-debugging-port=9223.
import assert from 'node:assert/strict';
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
for(const locale of ['fa','en']){
 await send('Page.navigate',{url:`${origin}/${locale}/products/all/`});
 await until('document.querySelectorAll("article").length > 0');
 assert.equal(await evaluate('getComputedStyle(document.querySelector("[data-testid=product-grid]")).gridTemplateColumns.split(" ").length'),4);
 assert.ok(await evaluate(`(()=>{const a=document.querySelector('aside').getBoundingClientRect();const g=document.querySelector('[data-testid=product-grid]').getBoundingClientRect();return ${locale==='fa'?'a.x>g.x':'a.x<g.x'};})()`),'Sidebar follows inline start');
 assert.ok(await evaluate('document.querySelectorAll("article del").length>0'),'Discount rendering');
 const category=await evaluate('document.querySelector("#desktop-category option:nth-child(2)").value');
 await evaluate(`(()=>{const s=document.querySelector('#desktop-category');s.value=${JSON.stringify(category)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await click('aside button[type=submit]');
 await until('document.querySelectorAll("article").length > 0 && document.querySelectorAll("article").length < 10');
 await input('#desktop-type','__no_such_product_type__');
 await click('aside button[type=submit]');
 await until('document.querySelectorAll("article").length===0 && !document.querySelector(".MuiSkeleton-root")');
 assert.ok(await evaluate('document.querySelector("[role=status]").textContent.includes("0")'),'Empty result announced');
 await input('#desktop-type','');
 await click('aside button[type=submit]');
 await until('document.querySelectorAll("article").length>0');
 console.log(`PASS desktop ${locale}: cards, discounts, inline start, category/type selection, empty/recovery`);
}
const chip = key => `[data-filter-panel="${key}"]`;
const dialog = 'document.querySelector("[role=dialog]")';
const cardCount = 'document.querySelectorAll("main article").length';
const assertRestored = async key => {
 await until(`!${dialog} && document.activeElement.matches('${chip(key)}') && document.body.style.overflow !== 'hidden'`);
};
const select = (selector, value) => evaluate(`(() => {
 const control = document.querySelector(${JSON.stringify(selector)});
 control.value = ${JSON.stringify(value)};
 control.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
for (const [locale, width] of [['fa', 375], ['en', 900]]) {
 await send('Emulation.setDeviceMetricsOverride', {width, height: 800, deviceScaleFactor: 1, mobile: false});
 await send('Page.navigate', {url: `${origin}/${locale}/products/all/`});
 await until(`${cardCount} > 0 && document.documentElement.lang === '${locale}'`);
 const total = await evaluate(cardCount);
 assert.equal(await evaluate('getComputedStyle(document.querySelector("aside")).display'), 'none');
 assert.equal(await evaluate('getComputedStyle(document.querySelector("[data-testid=product-grid]")).gridTemplateColumns.split(" ").length'), 2);
 assert.deepEqual(await evaluate('[...document.querySelectorAll("[data-filter-panel]")].map(button => button.dataset.filterPanel)'), ['all', 'sort', 'type', 'category_id']);
 assert.ok(await evaluate('[...document.querySelectorAll("[data-filter-panel]")].every(b => b.tagName === "BUTTON" && b.getAttribute("aria-haspopup") === "dialog" && b.offsetHeight >= 44)'));

 await click(chip('all'));
 await until(`${dialog}?.getAttribute('aria-modal') === 'true'`);
 assert.equal(await evaluate(`${dialog}.offsetHeight`), 680);
 assert.ok(await evaluate(`document.getElementById(${dialog}.getAttribute('aria-labelledby')).textContent.trim().length > 0`));
 assert.equal(await evaluate('document.body.style.overflow'), 'hidden');
 assert.equal(await evaluate(`document.querySelector('${chip('all')}').getAttribute('aria-expanded')`), 'true');
 const accordion = '[role=dialog] .MuiAccordionSummary-root';
 assert.equal(await evaluate(`document.querySelectorAll('${accordion}').length`), 2);
 await click(`${accordion}[aria-expanded=false]`);
 assert.equal(await evaluate(`document.querySelectorAll('${accordion}[aria-expanded=true]').length`), 2);
 for (let i = 0; i < 8; i++) {
   await send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9});
   await send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9});
   assert.ok(await evaluate(`${dialog}.contains(document.activeElement)`), 'Tab stays within the dialog');
 }
 await send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
 await assertRestored('all');

 await click(chip('category_id'));
 await until('document.querySelector("#mobile-category")');
 assert.equal(await evaluate(`${dialog}.offsetHeight`), 400);
 assert.ok(await evaluate('!document.querySelector("#mobile-type")'));
 const category = await evaluate('document.querySelector("#mobile-category option:nth-child(2)").value');
 await select('#mobile-category', category);
 await click('[data-testid=apply-mobile-filters]');
 await assertRestored('category_id');
 await until(`${cardCount} > 0 && ${cardCount} < ${total}`);
 assert.ok(await evaluate(`Boolean(document.querySelector('${chip('all')} [data-active-count="1"]') && document.querySelector('${chip('category_id')} [data-active-count="1"]'))`));

 await click(chip('type'));
 await until('document.querySelector("#mobile-type")');
 await input('#mobile-type', '__no_such_product_type__');
 await click('[data-testid=apply-mobile-filters]');
 await assertRestored('type');
 await until(`${cardCount} === 0 && /[0۰]/.test(document.querySelector('[role=status]').textContent) && !document.querySelector('.MuiSkeleton-root')`);
 assert.ok(await evaluate(`Boolean(document.querySelector('${chip('all')} [data-active-count="2"]'))`));

 await click(chip('all'));
 await until('document.querySelector("[data-testid=clear-product-filters]")');
 await click('[data-testid=clear-product-filters]');
 const expectedCount = new Intl.NumberFormat(locale).format(total);
 await until(`document.querySelector('[data-testid=apply-mobile-filters]').textContent.includes(${JSON.stringify(expectedCount)})`);
 await click('[data-testid=apply-mobile-filters]');
 await assertRestored('all');
 await until(`${cardCount} === ${total}`);
 assert.ok(await evaluate(`!document.querySelector('${chip('all')} [data-active-count]')`));

 await click(chip('sort'));
 await until('document.querySelector("[role=radiogroup]")');
 assert.equal(await evaluate('document.querySelectorAll("[role=radiogroup] input").length'), 4);
 await send('Input.dispatchMouseEvent', {type: 'mousePressed', x: 12, y: 12, button: 'left', clickCount: 1});
 await send('Input.dispatchMouseEvent', {type: 'mouseReleased', x: 12, y: 12, button: 'left', clickCount: 1});
 await assertRestored('sort');
 await click(chip('sort'));
 await until('document.querySelector("[role=radiogroup]")');
 await click('[role=radiogroup] input[value=price_asc]');
 await click('[data-testid=apply-mobile-filters]');
 await assertRestored('sort');
 assert.equal(await evaluate('document.querySelector("#product-sort").value'), 'price_asc');
 console.log(`PASS responsive ${locale}: chips, dialog scope/size, focus trap and restoration, Escape/backdrop, filters, count, empty/clear, sort`);
}
await fetch(`http://localhost:9223/json/close/${tab.id}`);
ws.close();
