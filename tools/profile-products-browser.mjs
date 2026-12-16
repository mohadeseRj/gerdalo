// Requires a dedicated Chrome launched with --remote-debugging-port=9223.
// Only navigates local development servers; no API responses are mocked.
// Measures product cards (or an empty result) after loading completes.
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
// This debugging port must belong to the dedicated profiling browser only.
for (const oldTab of await (await fetch('http://localhost:9223/json/list')).json()) {
  if (oldTab.type === 'page') await fetch(`http://localhost:9223/json/close/${oldTab.id}`);
}
const tab = await (await fetch('http://localhost:9223/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let id = 0;
const pending = new Map();
const browserRequests = [];
ws.addEventListener('message', event => {
  const data = JSON.parse(event.data);
  if (data.method === 'Network.requestWillBeSent') browserRequests.push(data.params.request.url);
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
await send('Emulation.setDeviceMetricsOverride', {width:1365,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
window.__lcp = 0;
new PerformanceObserver(list => { for (const e of list.getEntries()) window.__lcp = e.startTime; }).observe({type:'largest-contentful-paint', buffered:true});
window.__ready = 0;
new MutationObserver(() => {
 const s = document.querySelector('[role="status"]');
 if (!window.__ready && s && /[0-9۰-۹]/.test(s.textContent) && !document.querySelector('[aria-hidden="true"] .MuiSkeleton-root')) window.__ready = performance.now();
}).observe(document, {subtree:true,childList:true,characterData:true});
` });
const results = [];
for (const port of (process.env.PRODUCTS_PORTS || '3000,3100').split(',').map(Number)) {
  for (let run = 0; run < 6; run++) {
    const cold = run < 3;
    if (cold) await send('Network.clearBrowserCache');
    await evaluate('window.__ready = 0');
    await send('Page.navigate', { url: `http://localhost:${port}/fa/products/all/` });
    const start = Date.now();
    while (Date.now() - start < 60000) {
      if (await evaluate(`location.port === '${port}' && location.pathname.endsWith('/products/all/') && !!window.__ready`)) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
    const metrics = await evaluate(`JSON.stringify({ready:window.__ready,lcp:window.__lcp,navigation:performance.getEntriesByType('navigation')[0]?.toJSON(),paints:performance.getEntriesByType('paint').map(e=>e.toJSON()),resources:performance.getEntriesByType('resource').map(e=>({name:e.name,type:e.initiatorType,start:e.startTime,duration:e.duration,transfer:e.transferSize,encoded:e.encodedBodySize})),images:[...document.images].map(i=>({src:i.currentSrc,width:i.naturalWidth,height:i.naturalHeight,loading:i.loading,complete:i.complete,visible:i.getBoundingClientRect().top<innerHeight})),status:document.querySelector('[role="status"]')?.textContent,articles:document.querySelectorAll('article').length})`);
    const result = { port, run, measuredAt: new Date().toISOString(), browserCache: cold ? 'cold (cleared)' : 'warm', ...JSON.parse(metrics) };
    results.push(result);
    console.log(JSON.stringify({port,run,cache:result.browserCache,ready:result.ready,lcp:result.lcp,ttfb:result.navigation?.responseStart,bytes:result.resources.reduce((s,r)=>s+r.transfer,0),status:result.status,articles:result.articles}));
  }
}
await writeFile(process.env.PRODUCTS_BROWSER_OUTPUT || 'docs/products-browser-measurements.json', JSON.stringify(results, null, 2));
if (process.env.PRODUCTS_VERIFY === '1') {
  for (const result of results) {
    assert.equal(result.articles, 10, 'All public demo cards render');
    assert.ok(result.ready > 0, 'Loading completes');
    assert.equal(result.resources.filter(r => r.name.includes('_rsc=')).length, 0, 'No speculative navigation requests');
    assert.ok(result.images.filter(i => i.src.includes('/demo/products/') && i.visible).every(i => i.complete && i.width > 0), 'Visible demo images load');
  }
  const requestsBeforeClick = browserRequests.length;
  const href = await evaluate(`(() => { const a = [...document.querySelectorAll('header a')].find(a => /\\/blog\\/?$/.test(a.pathname)); if (!a) return null; a.click(); return a.href; })()`);
  assert.ok(href, 'Blog navigation link exists');
  // The existing /blog/page.tsx explicitly redirects to /; verify that behavior.
  for (let i=0; i<50; i++) {
    if (await evaluate(`location.pathname === '/'`)) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.equal(await evaluate('location.pathname'), '/', 'Blog click follows its existing redirect');
  assert.ok(browserRequests.slice(requestsBeforeClick).some(url => /\/blog\/?$/.test(new URL(url).pathname)), 'Click requested the blog route');
  console.log('PASS: 10 cards, loaded visible images, zero speculative requests, navigation on click');
}
await send('Browser.close');
