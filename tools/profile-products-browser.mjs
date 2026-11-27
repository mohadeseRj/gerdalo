// Requires a dedicated Chrome launched with --remote-debugging-port=9223.
// Only navigates local development servers; no API responses are mocked.
// Ready marker currently targets this workspace's empty catalog ("0 products").
import { writeFile } from 'node:fs/promises';
const tab = await (await fetch('http://localhost:9223/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', event => {
  const data = JSON.parse(event.data);
  if (data.id) { pending.get(data.id)?.(data); pending.delete(data.id); }
});
async function send(method, params = {}) {
  const key = ++id;
  const response = new Promise(resolve => pending.set(key, resolve));
  ws.send(JSON.stringify({ id: key, method, params }));
  let timer;
  const value = await Promise.race([response, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('CDP timeout: ' + method)), 20000); })]);
  clearTimeout(timer);
  if (value.error) throw new Error(JSON.stringify(value.error));
  return value.result;
}
const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
await send('Page.enable');
await send('Network.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
window.__lcp = 0;
new PerformanceObserver(list => { for (const e of list.getEntries()) window.__lcp = e.startTime; }).observe({type:'largest-contentful-paint', buffered:true});
window.__ready = 0;
new MutationObserver(() => {
 const s = document.querySelector('[role="status"]');
 if (!window.__ready && s && /۰|0/.test(s.textContent) && !document.querySelector('[aria-hidden="true"] .MuiSkeleton-root')) window.__ready = performance.now();
}).observe(document, {subtree:true,childList:true,characterData:true});
` });
const results = [];
for (const port of [3000, 3100]) {
  for (let run = 0; run < 6; run++) {
    const cold = run < 3;
    if (cold) await send('Network.clearBrowserCache');
    await send('Page.navigate', { url: `http://localhost:${port}/fa/products/` });
    const start = Date.now();
    while (Date.now() - start < 60000) {
      if (await evaluate(`location.pathname.endsWith('/products/') && !!window.__ready`)) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
    const metrics = await evaluate(`JSON.stringify({ready:window.__ready,lcp:window.__lcp,navigation:performance.getEntriesByType('navigation')[0]?.toJSON(),paints:performance.getEntriesByType('paint').map(e=>e.toJSON()),resources:performance.getEntriesByType('resource').map(e=>({name:e.name,type:e.initiatorType,start:e.startTime,duration:e.duration,transfer:e.transferSize,encoded:e.encodedBodySize})),images:[...document.images].map(i=>({src:i.currentSrc,width:i.naturalWidth,height:i.naturalHeight,loading:i.loading})),status:document.querySelector('[role="status"]')?.textContent,articles:document.querySelectorAll('article').length})`);
    const result = { port, run, browserCache: cold ? 'cold (cleared)' : 'warm', ...JSON.parse(metrics) };
    results.push(result);
    console.log(JSON.stringify({port,run,cache:result.browserCache,ready:result.ready,lcp:result.lcp,ttfb:result.navigation?.responseStart,bytes:result.resources.reduce((s,r)=>s+r.transfer,0),status:result.status,articles:result.articles}));
  }
}
await writeFile('docs/products-browser-measurements.json', JSON.stringify(results, null, 2));
await send('Browser.close');
