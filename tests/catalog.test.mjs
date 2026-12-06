import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {CatalogStore,trackApp,checkedRow,failedRow,monitorTick} from '../server/catalog.mjs';
class Bucket{data=new Map();async get(k){const v=this.data.get(k);return v===undefined?null:{json:async()=>JSON.parse(v)}}async put(k,v){this.data.set(k,v)}async list({prefix}){return {objects:[...this.data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}}}
const fixture=fs.readFileSync(new URL('./fixtures/meituan.html',import.meta.url),'utf8');
test('registration persists real metadata, then failure retains last good version/history',async()=>{const store=new CatalogStore(new Bucket()),row=await trackApp(store,'android','com.sankuai.meituan',async()=>new Response(fixture));assert.equal(row.name,'美团');assert.equal(row.versions.length,1);const failed=failedRow(await store.get(row.key),new Error('timeout'));assert.equal(failed.version,row.version);assert.equal(failed.lastSuccessAt,row.lastSuccessAt);assert.equal(failed.status,'error');assert.equal(failed.versions.length,1)});
test('changed versions append history once and scheduled ticks persist status',async()=>{const store=new CatalogStore(new Bucket());let row=await trackApp(store,'android','com.sankuai.meituan',async()=>new Response(fixture));const updated=checkedRow(row,{...row,version:'999.0.0'});assert.equal(updated.versions.length,2);assert.equal(checkedRow(updated,{...row,version:'999.0.0'}).versions.length,2);const report=await monitorTick(store,async()=>new Response(fixture),6,true);assert.equal(report.checked,1);assert.equal(report.results[0].status,'ok');assert.equal((await store.runStatus()).checked,1);const due=await monitorTick(store,async()=>{throw Error('should not run')});assert.equal(due.checked,0)});
test('empty ticks retain the last actual check separately from invocation time',async()=>{
 const store=new CatalogStore(new Bucket());await trackApp(store,'android','com.sankuai.meituan',async()=>new Response(fixture));
 const actual=await monitorTick(store,async()=>new Response(fixture),6,true);await monitorTick(store,async()=>{throw Error('not due')});
 assert.equal((await store.runStatus()).checked,0);assert.deepEqual(await store.lastCheck(),actual);
});
test('batches drain overdue apps; repeated source errors retain versions and surface retry state',async()=>{
 const {monitorStatus}=await import('../server/catalog.mjs');const store=new CatalogStore(new Bucket());
 const seed=await trackApp(store,'android','com.sankuai.meituan',async()=>new Response(fixture));
 for(let i=0;i<8;i++)await store.put({...seed,key:`android:cn:com.test.app${i}`,id:`com.test.app${i}`,nextCheckAt:'invalid'});
 let report=await monitorTick(store,async()=>new Response('unavailable',{status:503}));assert.equal(report.checked,6);assert.equal(report.remainingDue,2);assert.equal(report.failed,6);
 report=await monitorTick(store,async()=>new Response('unavailable',{status:503}));assert.equal(report.remainingDue,0);
 const summary=await monitorStatus(store);assert.equal(summary.failed,8);assert.equal(summary.overdue,0);assert.equal(summary.status,'attention');
 const row=await store.get('android:cn:com.test.app0');assert.equal(row.version,seed.version);assert.deepEqual(row.versions,seed.versions);assert.equal(row.lastSuccessAt,seed.lastSuccessAt);assert.equal(row.failures,1);assert(row.nextCheckAt>row.lastAttemptAt);
});
test('catalog enumeration reads every page beyond the old 200 app boundary',async()=>{
 const bucket=new Bucket();bucket.list=async({prefix,cursor})=>{const keys=[...bucket.data.keys()].filter(k=>k.startsWith(prefix)),offset=Number(cursor||0),page=keys.slice(offset,offset+200);return {objects:page.map(key=>({key})),truncated:offset+200<keys.length,cursor:String(offset+200)}};
 const store=new CatalogStore(bucket);for(let i=0;i<205;i++)await store.put({key:'android:cn:com.example.app'+i,name:'App '+i});assert.equal((await store.all()).length,205);
});
