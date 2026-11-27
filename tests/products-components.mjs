// Browser component tests against the actual local app and catalog; no API mocks.
// Start Chrome headless with a dedicated profile and --remote-debugging-port=9223.
import assert from 'node:assert/strict';
const tab=await(await fetch('http://localhost:9223/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let id=0;const pending=new Map();
ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id){pending.get(d.id)?.(d);pending.delete(d.id)}});
async function send(method,params={}){const n=++id;const p=new Promise(r=>pending.set(n,r));ws.send(JSON.stringify({id:n,method,params}));const d=await p;if(d.error)throw Error(JSON.stringify(d.error));return d.result;}
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value;
async function until(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,150));}throw Error('Timed out: '+expression);}
const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1000,deviceScaleFactor:1,mobile:false});
for(const locale of ['fa','en']){
 await send('Page.navigate',{url:`http://localhost:3100/${locale}/products/`});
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
await fetch(`http://localhost:9223/json/close/${tab.id}`);
ws.close();
