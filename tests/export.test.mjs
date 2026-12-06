import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
function exporter(){
  const elements=Object.fromEntries(['side','main','modal','toast'].map(id=>[id,{innerHTML:'',classList:{toggle(){}},scrollIntoView(){}}]));
  const listeners={},anchors=[];
  class Image {width=400;height=800;set src(value){this.source=value;queueMicrotask(()=>this.onload?.())}}
  const context={console,Uint8Array,ArrayBuffer,Blob,URL,btoa,setImmediate,clearTimeout,setInterval:()=>0,
    setTimeout:(fn,ms)=>ms===1000?setImmediate(fn):setTimeout(fn,ms),Image,
    document:{getElementById:id=>elements[id]||null,addEventListener:(name,fn)=>(listeners[name]||=[]).push(fn),querySelector:()=>null,querySelectorAll:()=>[],documentElement:{setAttribute(){}},
      body:{appendChild(){}},createElement(tag){if(tag==='canvas')return {getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>`data:image/png;base64,${png}`};
        const a={tagName:'A',dataset:{},classList:{contains:()=>false},click(){this.clicked=true;for(const fn of listeners.click||[])fn({target:{closest:selector=>selector==='[data-act]'?null:a}})},remove(){this.removed=true}};anchors.push(a);return a}},
    window:{addEventListener(){},scrollTo(){}},location:{hash:'#home'},localStorage:{getItem:()=>null,setItem(){}}};
  vm.createContext(context);
  for(const path of ['vendor/jszip.min.js','export.js'])vm.runInContext(fs.readFileSync(new URL('../src/'+path,import.meta.url),'utf8'),context);context.JSZip=context.window.JSZip;
  const html=fs.readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
  vm.runInContext([...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n'),context);
  const run=code=>vm.runInContext(code,context);
  run("S=seedData();UI.filters.pa={scene:'home',status:'all',order:'desc'}");
  return {context,elements,anchors,run};
}

test('Excel click dispatches a local XLSX download with the same five columns, latest rows and embedded screenshots',async()=>{
  const f=exporter();
  f.run("UI.modal={type:'export',pid:'pa'}");await f.run('prepareDeliveryExport(UI.modal)');
  assert.equal(f.run('UI.modal.preparing'),false);assert.equal(f.run('UI.modal.preparationFailed'),false,f.run('UI.modal.err'));
  assert.match(f.elements.modal.innerHTML,/data-act="export-download" data-format="excel"/);
  f.run("ACT['export-download']({dataset:{format:'excel'}})");
  assert.equal(f.anchors.length,1);const a=f.anchors[0];assert(a.clicked);assert.match(a.download,/\.xlsx$/);
  assert.match(a.href,/^blob:/);
  assert.match(f.elements.modal.innerHTML,/已发起下载/);assert.match(f.elements.modal.innerHTML,/打开独立下载页/);
  f.context.bytes=new Uint8Array(await (await fetch(a.href)).arrayBuffer());
  const zip=await f.run('JSZip.loadAsync(bytes)');const sheet=await zip.file('xl/worksheets/sheet1.xml').async('string');
  for(const title of ['产品名','版本号','截图','洞察','备注'])assert(sheet.includes(title));
  const expected=f.run("deliveryRows(PROJ('pa'))");assert.equal((sheet.match(/<row /g)||[]).length,expected.length+1);
  for(const row of expected){assert(sheet.includes(row.app.name));assert(sheet.includes(row.r.version));}
  const imageCount=expected.reduce((n,row)=>n+row.r.shots.length,0);assert(imageCount>0);
  assert.equal(Object.keys(zip.files).filter(x=>/^xl\/media\/image\d+\.png$/.test(x)).length,imageCount);
  const drawing=await zip.file('xl/drawings/drawing1.xml').async('string');assert.equal((drawing.match(/<xdr:oneCellAnchor>/g)||[]).length,imageCount);
  assert.deepEqual(Buffer.from(await zip.file('xl/media/image1.png').async('uint8array')),Buffer.from(png,'base64'));
  assert(f.run('UI.modal.svg').includes('data:image/png;base64,'));
});

test('exports retain scene/status filters and record order, and a screenshot failure reports retry without pretending to download',async()=>{
  const f=exporter();f.run("UI.filters.pa={scene:'asset',status:'all',order:'asc'};UI.modal={type:'export',pid:'pa'}");
  await f.run('prepareDeliveryExport(UI.modal)');
  assert(f.run("deliveryRows(PROJ('pa')).every(x=>x.r.scene==='asset')"));
  const ascending=f.run("deliveryRows(PROJ('pa')).map(x=>x.r.id).join(',')");f.run("UI.filters.pa.order='desc'");
  assert.equal(f.run("deliveryRows(PROJ('pa')).map(x=>x.r.id).reverse().join(',')"),ascending);
  f.run("UI.filters.pa.status='same'");assert(f.run("deliveryRows(PROJ('pa')).every(x=>statusOf(PROJ('pa'),x.app.id,x.r.scene).key==='same')"));
  f.run("UI.filters.pa.status='all';releaseDelivery(UI.modal);deliveryPng=()=>Promise.reject(Error('截图无法读取'))");
  await f.run('prepareDeliveryExport(UI.modal)');assert.equal(f.run('UI.modal.preparing'),false);assert.equal(f.run('UI.modal.preparationFailed'),true);
  assert.match(f.elements.modal.innerHTML,/截图无法读取/);assert.match(f.elements.modal.innerHTML,/export-retry/);
  f.run("ACT['export-download']({dataset:{format:'excel'}})");assert.equal(f.anchors.length,0);
});

test('a stalled screenshot times out explicitly instead of leaving both exports disabled forever',async()=>{
  const f=exporter();let timeout;
  f.context.Image=class{set src(value){}};f.context.setTimeout=fn=>{timeout=fn;return 0};f.context.clearTimeout=()=>{};
  const result=f.run("deliveryPng({kind:'img',src:'data:image/png;base64,broken'},S.apps[0])");timeout();await assert.rejects(result,/超时/);
});

test('embedded export opens a standalone page and transfers bytes only to its matching same-origin window',async()=>{
  const f=exporter();f.run("UI.modal={type:'export',pid:'pa'}");await f.run('prepareDeliveryExport(UI.modal)');
  const messages=[],events={};let destination;
  const child={postMessage:(data,origin)=>messages.push({data,origin})};
  Object.assign(f.context.location,{origin:'https://guanwei.example',href:'https://guanwei.example/#project-pa'});
  f.context.crypto={randomUUID:()=> 'test-token'};
  Object.assign(f.context.window,{self:{},top:{},addEventListener:(name,fn)=>events[name]=fn,removeEventListener:name=>delete events[name],open:url=>{destination=url;return child}});
  f.run("ACT['export-download']({dataset:{format:'excel'}})");assert.equal(destination,'https://guanwei.example/#delivery-download=test-token');assert.equal(f.anchors.length,0);
  const receive=events.message,bytes=f.run('UI.modal.excelData');f.run('releaseDelivery(UI.modal)');
  for(const event of [{origin:'https://foreign.example',source:child,data:{type:'guanwei-delivery-ready',token:'test-token'}},{origin:'https://guanwei.example',source:{},data:{type:'guanwei-delivery-ready',token:'test-token'}},{origin:'https://guanwei.example',source:child,data:{type:'guanwei-delivery-ready',token:'wrong-token'}}])receive(event);
  assert.equal(messages.length,0);
  receive({origin:'https://guanwei.example',source:child,data:{type:'guanwei-delivery-ready',token:'test-token'}});
  assert.equal(messages.length,1);assert.equal(messages[0].origin,'https://guanwei.example');assert.equal(messages[0].data.bytes,bytes);assert.equal(events.message,undefined);
});

test('a blocked export popup reports the actual failure and retains the generated workbook for retry',async()=>{
  const f=exporter();f.run("UI.modal={type:'export',pid:'pa'}");await f.run('prepareDeliveryExport(UI.modal)');
  Object.assign(f.context.location,{origin:'https://guanwei.example',href:'https://guanwei.example/#project-pa'});
  f.context.crypto={randomUUID:()=> 'test-token'};
  Object.assign(f.context.window,{self:{},top:{},addEventListener(){},removeEventListener(){},open:()=>null});
  f.run("ACT['export-download']({dataset:{format:'excel'}})");
  assert.match(f.run('UI.modal.err'),/弹出窗口/);assert(f.run('UI.modal.excelData.length')>0);assert.equal(f.run('UI.modal.downloadStarted'),undefined);
});
