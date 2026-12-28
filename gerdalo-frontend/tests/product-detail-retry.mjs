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


await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate',{url:`${origin}/en/products/en-demo-product-1/`});
await until('document.querySelector("[role=alert]")?.textContent.includes("Unable to load")');
console.log('PASS genuine API connection failure renders retry');
// Start the actual API on localhost:8111 after this message; no fake response is supplied.
for(let attempt=0;attempt<120;attempt++){try{if((await fetch('http://localhost:8111/api/v1/products')).ok)break;}catch{} await new Promise(resolve=>setTimeout(resolve,500));}
assert.equal((await fetch('http://localhost:8111/api/v1/products')).status,200);
await click('[role=alert] button');
await until('document.querySelector("h1") && document.querySelector("aside")');
console.log('PASS retry recovers with actual API');
ws.close(); await fetch(`http://localhost:9223/json/close/${tab.id}`);
