import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../server/worker.mjs';
class Bucket { data=new Map(); async get(k){const v=this.data.get(k);return v===undefined?null:{json:async()=>JSON.parse(v)}} async put(k,v){this.data.set(k,v)} async list({prefix}){return {objects:[...this.data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}} }
const fixture=fs.readFileSync(new URL('./fixtures/apple.json',import.meta.url),'utf8');
test('search uses persistent cache on hosts without the default Cache API',async()=>{const bucket=new Bucket(),pending=[],ctx={waitUntil:p=>pending.push(p)};const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response(fixture)};Object.defineProperty(globalThis,'caches',{configurable:true,get(){throw Error('default cache is unavailable')}});try{const request=new Request('https://example.test/api/search?platform=ios&q=抖音');const first=await worker.fetch(request,{BUCKET:bucket},ctx);assert.equal(first.status,200);assert.equal((await first.json()).apps[0].name,'抖音');await Promise.all(pending);assert.equal((await worker.fetch(request,{BUCKET:bucket},ctx)).status,200);assert.equal(calls,1)}finally{globalThis.fetch=original;delete globalThis.caches}});
test('monitor writes require authorization and reject foreign browser origins',async()=>{const env={BUCKET:new Bucket(),MONITOR_TOKEN:'test-secret',MONITOR_OWNER_EMAIL:'owner@example.test'},ctx={waitUntil(){}};let res=await worker.fetch(new Request('https://example.test/api/monitor/run',{method:'POST',body:'{}'}),env,ctx);assert.equal(res.status,403);res=await worker.fetch(new Request('https://example.test/api/track',{method:'POST',headers:{Origin:'https://foreign.test'},body:'{}'}),env,ctx);assert.equal(res.status,403);res=await worker.fetch(new Request('https://example.test/api/monitor/run',{method:'POST',headers:{Authorization:'Bearer test-secret'},body:'{}'}),env,ctx);assert.equal(res.status,200);assert.equal((await res.json()).checked,0);const mcp=await worker.fetch(new Request('https://example.test/mcp',{method:'POST',headers:{'oai-authenticated-user-email':'owner@example.test'},body:JSON.stringify({id:1,method:'tools/call',params:{name:'get_monitor_status'}})}),env,ctx);assert.equal(JSON.parse((await mcp.json()).result.content[0].text).apps,0)});
test('health checks real storage access and fails explicitly when unavailable',async()=>{
 const ctx={waitUntil(){}};let res=await worker.fetch(new Request('https://example.test/api/health'),{},ctx);assert.equal(res.status,503);assert.equal((await res.json()).ok,false);
 res=await worker.fetch(new Request('https://example.test/api/health'),{BUCKET:{async get(){throw Error('storage offline')}}},ctx);assert.equal(res.status,503);
 res=await worker.fetch(new Request('https://example.test/api/health'),{BUCKET:new Bucket()},ctx);assert.equal(res.status,200);assert.equal((await res.json()).storage,true);
});
test('status tool denies unauthenticated callers and reads persisted app failures for owner',async()=>{
 const bucket=new Bucket();await bucket.put('catalog/test.json',JSON.stringify({key:'ios:cn:123456',name:'Test',platform:'ios',version:'1.0',status:'error',error:'source unavailable',failures:3,lastSuccessAt:new Date().toISOString(),nextCheckAt:new Date(Date.now()+60000).toISOString()}));
 const body=JSON.stringify({id:1,method:'tools/call',params:{name:'get_monitor_status'}}),env={BUCKET:bucket,MONITOR_OWNER_EMAIL:'owner@example.test'},ctx={waitUntil(){}};
 let res=await worker.fetch(new Request('https://example.test/mcp',{method:'POST',body}),env,ctx);assert.equal((await res.json()).error.code,-32001);
 res=await worker.fetch(new Request('https://example.test/mcp',{method:'POST',headers:{'oai-authenticated-user-email':'owner@example.test'},body}),env,ctx);
 const status=JSON.parse((await res.json()).result.content[0].text);assert.equal(status.failed,1);assert.equal(status.appStatuses[0].version,'1.0');assert.equal(status.appStatuses[0].failures,3);
});
test('known exact names resolve from verified catalog without hitting a rate-limited store search',async()=>{
 const bucket=new Bucket(),lastSuccessAt='2026-12-06T13:42:34.844Z';
 await bucket.put('catalog/test.json',JSON.stringify({key:'ios:cn:1142110895',id:'1142110895',name:'抖音',platform:'ios',version:'41.4.0',lastSuccessAt,status:'ok'}));
 const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response('limited',{status:429})};
 try{const res=await worker.fetch(new Request('https://example.test/api/search?platform=ios&q=抖音'),{BUCKET:bucket},{waitUntil(){}});assert.equal(res.status,200);const body=await res.json();assert.equal(body.source,'monitored-catalog');assert.equal(body.apps[0].id,'1142110895');assert.equal(body.checkedAt,lastSuccessAt);assert.equal(calls,0)}finally{globalThis.fetch=original}
});
