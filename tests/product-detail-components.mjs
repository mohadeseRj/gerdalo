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

try {
await send('Page.enable'); await send('Runtime.enable');
for (const [locale,width] of [['en',1440],['fa',375]]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
  const localizedSlug=locale==='en'?'en-detail-browser-fixture':'detail-browser-fixture';
  const title=locale==='en'?'English browser product title':'عنوان محصول مرورگر';
  const description=locale==='en'?'English integration fixture description.':'توضیح واقعی محصول برای آزمون مرورگر.';
  const sideAlt=locale==='en'?'English side image':'تصویر جانبی فارسی';
  await send('Page.navigate',{url:`${origin}/${locale}/products/${localizedSlug}/`});
  await until('document.querySelectorAll("tbody tr").length===4');
  await new Promise(resolve => setTimeout(resolve, 1200)); // SSR table exists before hydration attaches event handlers.
  assert.equal(await evaluate(`document.title.includes(${JSON.stringify(title)})`),true);
  assert.equal(await evaluate('document.querySelector("meta[name=description]").content'), description);
  assert.equal(await evaluate('document.querySelector("meta[name=catalog-product-locales]").content'),'fa,en');
  assert.equal(await evaluate('document.querySelectorAll("thead th[scope=col]").length'),7);
  assert.equal(await evaluate('document.querySelectorAll("tbody input:disabled").length'),2);
  const selectors=await evaluate('[...document.querySelectorAll("tbody input")].map(el=>"#"+el.id)');
  await input(selectors[0],'4'); await input(selectors[1],'2');
  assert.deepEqual(await evaluate('[...document.querySelectorAll("tbody input")].slice(0,2).map(el=>el.value)'),['4','2']);
  await input(selectors[0],'7');
  await until('document.querySelector("tbody input").getAttribute("aria-invalid")==="true"');
  assert.equal(await evaluate('(()=>{const e=document.querySelector("tbody input");return !!document.getElementById(e.getAttribute("aria-describedby"));})()'),true);
  await input(selectors[0],'4');
  assert.equal(await evaluate('document.querySelector("button[aria-describedby=cart-coming-soon]").disabled'),true);
  assert.ok(await evaluate('document.querySelector("tbody label").textContent.length>0'));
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
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true,'No page overflow');
  const relatedSlug=locale==='en'?'en-detail-browser-fixture-related':'detail-browser-fixture-related';
  assert.equal(await evaluate(`document.querySelector('article a').getAttribute('href').includes(${JSON.stringify(relatedSlug)})`),true);
  console.log(`PASS ${locale} ${width}: metadata, table, quantities, stock, errors, keyboard, swipe, related, mobile overflow`);
  await send('Page.navigate',{url:`${origin}/${locale}/products/no-such-product-fixture/`});
  await until(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(locale==='fa'?'محصول پیدا نشد':'Product not found')})`);
  console.log(`PASS ${locale}: product not found`);
}
} finally { ws.close(); await fetch(`http://localhost:9223/json/close/${tab.id}`); }
