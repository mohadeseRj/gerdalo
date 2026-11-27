// Opt-in Node preload: observe physical server HTTP requests, never headers/bodies.
const dc = require('node:diagnostics_channel');
const fs = require('node:fs');
const file = process.env.PRODUCTS_SERVER_TRACE;
if (file) {
 const requests = new WeakMap();
 dc.channel('undici:request:create').subscribe(({request}) => {
  if (new URL(request.origin).port !== '8000') return;
  requests.set(request, {start:performance.now(),at:new Date().toISOString(),path:request.path.split('?')[0],method:request.method});
 });
 const finish = (request,status,error) => {
  const r=requests.get(request); if(!r) return;
  requests.delete(request);
  fs.appendFileSync(file,JSON.stringify({at:r.at,path:r.path,method:r.method,ms:performance.now()-r.start,status,error,pid:process.pid})+'\n');
 };
 dc.channel('undici:request:headers').subscribe(({request,response}) => {const r=requests.get(request);if(r)r.status=response.statusCode;});
 dc.channel('undici:request:trailers').subscribe(({request})=>finish(request,requests.get(request)?.status));
 dc.channel('undici:request:error').subscribe(({request,error})=>finish(request,null,error.code||error.name));
}
