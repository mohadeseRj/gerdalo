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

try {
await send('Page.enable'); await send('Runtime.enable');
for (const [locale,width] of [['en',1440],['fa',375]]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
  const localizedSlug=locale==='en'?'en-detail-browser-fixture':'detail-browser-fixture';
  const title=locale==='en'?'English browser product title':'عنوان محصول مرورگر';
  const description=locale==='en'?'English integration fixture description.':'توضیح واقعی محصول برای آزمون مرورگر.';
  const sideAlt=locale==='en'?'English side image':'تصویر جانبی فارسی';
  const address=`${origin}/${locale}/products/${localizedSlug}/`;
  // Size labels are translated; the address keys are the same in both languages.
  const sizes=locale==='en'?{s:'S',m:'M',l:'L',xl:'XL'}:{s:'کوچک',m:'متوسط',l:'بزرگ',xl:'خیلی بزرگ'};
  const unavailable=locale==='en'?'Out of stock':'ناموجود';
  const button=key=>`document.querySelector('button[value="${key}"]')`;
  const pressed=key=>`${button(key)}?.getAttribute('aria-pressed')==='true'`;
  const hydrated=`Object.keys(${button('m')}??{}).some(key=>key.startsWith('__reactProps'))`;
  const aside='document.querySelector("aside").textContent';
  const words=JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}/common.json`,import.meta.url),'utf8')).shoppingCart;
  const addButton=`[...document.querySelectorAll('aside button')].find(b=>b.textContent.trim()===${JSON.stringify(words.add)})`;
  const open=async query=>{ await send('Page.navigate',{url:address+query}); await until(hydrated); };
  await open('');
  assert.equal(await evaluate(`document.title.includes(${JSON.stringify(title)})`),true);
  assert.equal(await evaluate('document.querySelector("meta[name=description]").content'), description);
  assert.equal(await evaluate('document.querySelector("meta[name=catalog-product-locales]").content'),'fa,en');
  assert.equal(await evaluate('new URL(document.querySelector("link[rel=canonical]").href).search'),'');
  assert.equal(await evaluate(pressed('m')),true,'Default combination');
  for (const [key,label] of Object.entries(sizes)) {
    const sold=key==='s'||key==='xl';
    assert.equal(await evaluate(`${button(key)}.textContent`),label);
    assert.equal(await evaluate(`${button(key)}.disabled`),false,'Sold out sizes stay selectable');
    assert.equal(await evaluate(`${button(key)}.getAttribute('aria-label').includes(${JSON.stringify(unavailable)})`),sold);
    assert.equal(await evaluate(`getComputedStyle(${button(key)}).textDecorationLine`),sold?'line-through':'none');
  }
  assert.equal(await evaluate(`${addButton}?.disabled`),false,'A purchasable combination can be added');
  const firstPrice=await evaluate('document.querySelector("aside p.MuiTypography-h5").textContent');
  await evaluate(`${button('l')}.click()`);
  await until(pressed('l'));
  assert.equal(await evaluate('new URL(location.href).searchParams.get("size")'),'l');
  assert.notEqual(await evaluate('document.querySelector("aside p.MuiTypography-h5").textContent'),firstPrice);
  await until(`${aside}.includes(${JSON.stringify(locale==='en'?'Only 3 left':'فقط ۳ عدد مانده')})`);
  await evaluate(`${button('xl')}.click()`);
  await until(`${aside}.includes(${JSON.stringify(locale==='en'?'Notify me':'خبرم کن')})`);
  assert.equal(await evaluate(`Boolean(${addButton})`),false,'A sold out combination has no add button');
  // F-138: adding turns the button into the quantity control of that combination.
  await evaluate(`${button('m')}.click()`);
  await until(`${addButton} && !${addButton}.disabled`);
  await evaluate(`${addButton}.click()`);
  await until(`${aside}.includes(${JSON.stringify(words.inCart)}) && !${addButton}`);
  assert.ok(await evaluate('Boolean(document.querySelector(\'aside a[href$="/cart/"]\'))'));
  await open('?color=blue&size=l');
  assert.equal(await evaluate(pressed('l')),true,'The shared address opens its combination');
  await open('?color=nothing&size=none');
  assert.equal(await evaluate(pressed('m')),true,'Invalid values fall back to the default');
  const gallery='[role=group][tabindex="0"]';
  const imageIsContained = `(() => {
    const frame = document.querySelector('${gallery}');
    const image = frame.querySelector('img');
    if (!image?.naturalWidth) return false;
    const box = frame.getBoundingClientRect();
    const photo = image.getBoundingClientRect();
    return Math.abs(box.width - box.height) <= 1
      && photo.left >= box.left - 1 && photo.right <= box.right + 1
      && photo.top >= box.top - 1 && photo.bottom <= box.bottom + 1
      && getComputedStyle(image).objectFit === 'contain';
  })()`;
  await until(imageIsContained);
  await evaluate(`document.querySelector('${gallery}').focus()`);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35});
  await until(`document.querySelector("[role=group] img")?.alt===${JSON.stringify(sideAlt)}`);
  await until(imageIsContained);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});
  await until(`document.querySelector("[role=group] img")?.alt===${JSON.stringify(title)}`);
  await evaluate(`(()=>{const el=document.querySelector('${gallery}');const point=new Touch({identifier:1,target:el,clientX:250,clientY:100});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[point]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[new Touch({identifier:1,target:el,clientX:50,clientY:100})]}));})()`);
  await until(`document.querySelector("[role=group] img")?.alt===${JSON.stringify(sideAlt)}`);
  const centre=await evaluate(`(()=>{const el=document.querySelector('${gallery}');el.scrollIntoView({block:'center'});const box=el.getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2};})()`);
  for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...centre});
  await until('document.querySelector("[role=dialog] img")');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until('!document.querySelector("[role=dialog]")');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true,'No page overflow');
  // Suggestion rows are requested when they come near the screen.
  await evaluate('window.scrollTo(0,document.body.scrollHeight)');
  const relatedSlug=locale==='en'?'en-detail-browser-fixture-related':'detail-browser-fixture-related';
  await until(`[...document.querySelectorAll('#row-similar article a')].some(a=>a.getAttribute('href').includes(${JSON.stringify(relatedSlug)}))`);
  console.log(`PASS ${locale} ${width}: metadata, choices, address, price, stock, gallery, keyboard, swipe, rows, overflow`);
  await send('Page.navigate',{url:`${origin}/${locale}/products/no-such-product-fixture/`});
  await until(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(locale==='fa'?'محصول پیدا نشد':'Product not found')})`);
  console.log(`PASS ${locale}: product not found`);
}
} finally { ws.close(); await fetch(`http://localhost:9223/json/close/${tab.id}`); }
