import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function frontend(fetcher,options={project:true}){
  const elements=Object.fromEntries(['side','main','modal','toast'].map(id=>[id,{innerHTML:'',classList:{toggle(){}},scrollIntoView(){}}]));
  const listeners={},timers=new Map();let timerId=0;const storage=options.storage||{};
  const context={console,isDeliveryDownload:()=>false,document:{getElementById:id=>elements[id]||null,addEventListener:(name,fn)=>(listeners[name]||=[]).push(fn),querySelector:()=>null,querySelectorAll:()=>[],documentElement:{setAttribute(){}}},window:{addEventListener(){},scrollTo(){}},location:{hash:'#project-pa',pathname:options.pathname||'/',hostname:options.hostname||'guanwei-original-preview.cottonmite5.chatgpt.site'},localStorage:{getItem:k=>storage[k]||null,setItem:(k,v)=>storage[k]=v},setTimeout:(fn)=>{timers.set(++timerId,fn);return timerId},setInterval:()=>0,clearTimeout:id=>timers.delete(id),Date,encodeURIComponent,AbortController,AbortSignal,fetch:fetcher};
  vm.createContext(context);
  const html=fs.readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
  const inline=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
  vm.runInContext(inline,context);if(options.project)vm.runInContext("S.projects.push({...seedData().projects[0],apps:[],refs:[],reviews:{},findings:[],flags:{},gaps:{}})",context);vm.runInContext(fs.readFileSync(new URL('../src/real-data.js',import.meta.url),'utf8'),context);
  return {context,elements,listeners,timers,storage,emit:(name,target,extra={})=>{for(const fn of listeners[name]||[])fn({target,...extra})},run:code=>vm.runInContext(code,context)};
}
const app={key:'ios:cn:1142110895',id:'1142110895',platform:'ios',name:'抖音',country:'cn',channel:'App Store',version:'41.4.0',sourceUrl:'https://apps.apple.com/cn/app/id1142110895',sourceName:'Apple App Store 公开接口',lastSuccessAt:new Date().toISOString(),lastAttemptAt:new Date().toISOString(),nextCheckAt:new Date(Date.now()+3600000).toISOString(),status:'ok',versions:[]};
test('type then save resolves real identity, registers monitoring and shows app in project without inventing research',async()=>{
  const calls=[];const f=frontend(async(url,options)=>{calls.push(url);return Response.json(url.includes('/api/search')?{apps:[app]}:{app})});
  f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',platform:'iOS',channel:'App Store',date:'2026-12-06',scene:'home',insight:'保留手写洞察',shots:[{kind:'img',src:'data:image/png;base64,eA=='}]})");
  await f.run("ACT['rf-save']()");
  assert.equal(f.run('UI.modal'),null);assert.equal(calls.length,2);
  assert.equal(f.run("S.apps.filter(a=>a.binding?.key==='ios:cn:1142110895').length"),1);
  assert.equal(f.run("S.records.at(-1).insight"),'保留手写洞察');assert.equal(f.run('S.records.at(-1).shots.length'),1);
  assert(f.run("viewProject(PROJ('pa'))").includes('抖音'));assert(f.run("viewProject(PROJ('pa'))").includes('41.4.0'));
});
test('source failure preserves typed research and creates no fabricated app',async()=>{
  const f=frontend(async()=>Response.json({error:'来源响应 429'},{status:502}));
  f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',platform:'iOS',channel:'App Store',insight:'尚未保存的洞察',shots:[{kind:'img',src:'data:image/png;base64,eA=='}]})");
  const before=f.run('S.apps.length');await f.run("ACT['rf-save']()");
  assert.equal(f.run('S.apps.length'),before);assert.equal(f.run('UI.modal.d.insight'),'尚未保存的洞察');assert.equal(f.run('UI.modal.d.shots.length'),1);assert.match(f.run('UI.modal.err'),/429/);assert.equal(f.run('UI.modal.saving'),false);
});
test('offline edits retain real identity, screenshots, previous versions and project linkage',async()=>{
  const f=frontend(async()=>Response.json({error:'后台不可用'},{status:503}));f.context.row=app;
  f.run("const a=recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});ACT['record-form']({dataset:{app:a.id,pid:'pa',scene:'home'}});UI.modal.d.insight='已有真实洞察';UI.modal.d.shots=[{kind:'img',src:'data:image/png;base64,eA=='}]");
  await f.run("ACT['rf-save']()");
  assert.equal(f.run('UI.modal'),null);assert.equal(f.run('S.records.at(-1).insight'),'已有真实洞察');
  assert.equal(f.run("S.apps.find(a=>a.binding?.key===row.key).latestObservedVersion"),app.version);
  assert.match(f.run("RealData.statusText(S.apps.find(a=>a.binding?.key===row.key))"),/后台连接失败/);
});
test('ambiguous names require explicit choice and never register the wrong app',async()=>{
  const f=frontend(async()=>Response.json({apps:[app,{...app,id:'999999',key:'ios:cn:999999'}]}));
  f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',platform:'iOS',channel:'App Store'})");
  const before=f.run('S.apps.length');await f.run("ACT['rf-save']()");assert.equal(f.run('S.apps.length'),before);assert(f.run('UI.modal'));assert.match(f.run('UI.modal.err'),/选择/);
});
test('missing catalog registration is reported while last good version and research survive',async()=>{
  const f=frontend(async()=>Response.json({apps:[]}));f.context.row=app;
  f.run("recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row})");await f.run('RealData.refresh()');
  assert.match(f.run("RealData.statusText(S.apps.find(a=>a.binding?.key===row.key))"),/未找到/);
  assert.equal(f.run("S.apps.find(a=>a.binding?.key===row.key).latestObservedVersion"),app.version);
});
test('manual walkthrough version is preserved when resolving the current store version',async()=>{
 const f=frontend(async(url)=>Response.json(url.includes('/api/search')?{apps:[app]}:{app}));
 f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',platform:'iOS',channel:'App Store',version:'40.0.0',versionEdited:true})");await f.run("ACT['rf-save']()");
 assert.equal(f.run('S.records.at(-1).version'),'40.0.0');assert.equal(f.run("S.apps.find(a=>a.binding?.key==='ios:cn:1142110895').latestObservedVersion"),'41.4.0');
});
test('source failure feedback differs from backend transport failure and preserves last good data',async()=>{
 const failed={...app,status:'error',error:'来源响应 429',failures:3};
 const f=frontend(async()=>Response.json({error:'来源响应 429',scope:'source',app:failed},{status:502}));f.context.row=app;
 f.run("const a=recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});ACT['record-form']({dataset:{app:a.id,pid:'pa',scene:'home'}});UI.modal.d.insight='来源失败仍能保存'");await f.run("ACT['rf-save']()");
 assert.equal(f.run('UI.modal'),null);assert.match(f.run("RealData.statusText(S.apps.find(a=>a.binding?.key===row.key))"),/商店检查失败（连续 3 次）/);assert.equal(f.run('S.records.at(-1).insight'),'来源失败仍能保存');
});

test('fresh browser has no demo projects, apps or records and shows the requested empty state',()=>{
 const f=frontend(async()=>Response.json({apps:[]}),{project:false});
 assert.equal(f.run('S.apps.length+S.records.length+S.projects.length'),0);
 assert.match(f.run('viewHome()'),/暂无更新数据/);assert.match(f.run('viewHome()'),/创建新项目/);
 assert.match(f.run('sidebar(route())'),/查看演示示例/);assert.doesNotMatch(f.run('viewHome()+sidebar(route())+viewArchiveIndex()'),/星汇|安泰|中衡|工融|交汇|邮诚/);
});
test('demo toggle creates one labelled project and six archive entries and always restores default records',()=>{
 const f=frontend(async()=>Response.json({apps:[]}),{project:false});
 f.run("ACT['demo-toggle']()");assert.equal(f.run('S.projects.length'),1);assert.equal(f.run('S.apps.length'),6);
 assert.match(f.run('sidebar(route())'),/银行产品首页/);assert.match(f.run('sidebar(route())'),/演示示例/);assert.match(f.run('viewArchiveIndex()'),/星汇银行/);
 const original=f.run('S.records[0].changes');f.run("S.records[0].changes='改过的示例';S.apps[0].name='改过的名称';ACT['demo-toggle']()");
 assert.equal(f.run('S.apps.length+S.records.length+S.projects.length'),0);assert.match(f.run('viewHome()'),/暂无更新数据/);
 f.run("ACT['demo-toggle']()");assert.equal(f.run('S.records[0].changes'),original);assert.equal(f.run('S.apps[0].name'),'星汇银行');
});
test('deleting demo from the project menu closes its entire dataset without touching real work',()=>{
 const f=frontend(async()=>Response.json({apps:[]}));f.context.row=app;
 f.run("recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});ACT['demo-toggle']();ACT['project-delete']({dataset:{pid:'demopa'}})");
 assert.equal(f.run('S.demoVisible'),false);assert.equal(f.run('S.projects.length'),1);assert.equal(f.run('S.projects[0].id'),'pa');assert.equal(f.run('S.apps.length'),1);assert.equal(f.run('S.apps[0].name'),'抖音');
 assert.match(f.run('sidebar(route())'),/查看演示示例/);
});
test('legacy migration hides old fixture data while retaining real records and projects mixed into it',()=>{
 const f=frontend(async()=>Response.json({apps:[]}),{project:false});f.context.row=app;
 f.run("S=seedData();const a=recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});S.records.push({id:'realr',app:a.id,scene:'home',version:row.version,shots:[{kind:'img',src:'real.png'}],insight:'保留洞察'});S.projects[0].apps.push({id:a.id,scenes:['home']});S.projects[0].refs.push({rid:'realr',scene:'home',active:true});migrate()");
 assert.equal(f.run('S.apps.length'),1);assert.equal(f.run('S.projects.length'),1);assert.equal(f.run('S.records[0].insight'),'保留洞察');assert.equal(f.run('S.records[0].shots[0].src'),'real.png');assert.equal(f.run('S.projects[0].refs.length'),1);
 assert.doesNotMatch(f.run('viewArchiveIndex()'),/星汇|安泰|中衡|工融|交汇|邮诚/);
});
test('no update or all latest versions reviewed gives the same home empty state',()=>{
 const f=frontend(async()=>Response.json({apps:[]}));f.context.row=app;
 f.run("recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row})");assert.match(f.run('viewHome()'),/暂无更新数据/);
 f.run("const a=S.apps[0];a.store.push({v:'40.0.0',d:'2026-01-01'});S.projects[0].apps.push({id:a.id,scenes:['home']})");assert.equal(f.run('queueItems().length'),1);
 f.run("S.records.push({id:'walk',app:S.apps[0].id,scene:'home',version:row.version,date:'2026-12-06',shots:[{kind:'img',src:'real.png'}],insight:'已复查',noChange:true});S.projects[0].refs.push({rid:'walk',scene:'home',active:true})");assert.equal(f.run('queueItems().length'),0);assert.match(f.run('viewHome()'),/暂无更新数据/);
});
test('legacy real apps across the whole collection are registered, demos never sent to sources',async()=>{
 const calls=[],f=frontend(async(url)=>{calls.push(url);return Response.json(url.includes('/api/search')?{apps:[app]}:{app})},{project:false});
 f.run("ACT['demo-toggle']();S.apps.push({id:'legacy',name:'抖音',platform:'iOS',demo:false,store:[{v:'40.0.0',d:'2026-01-01'}]})");await f.run('RealData.bindExistingApps()');
 assert.equal(calls.length,2);assert.equal(f.run("APP('legacy').binding.key"),app.key);assert(calls.every(url=>!url.includes('银行')));assert.match(f.run("RealData.badge(APP('legacy'))"),/七麦 · 待接入/);
});


test('new walkthroughs and new app cards default to Android Tencent; existing iOS walkthroughs keep their platform',()=>{
 const f=frontend(async()=>Response.json({apps:[]}));f.context.row=app;
 for(const open of ["ACT['record-form']({dataset:{}})","ACT['project-record-form']({dataset:{pid:'pa'}})","ACT['card-new']({dataset:{pid:'pa'}})"]){
  f.run(open);assert.equal(f.run('UI.modal.d.platform'),'Android');assert.equal(f.run('UI.modal.d.channel'),'应用宝');
 }
 f.run("const a=recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});ACT['record-form']({dataset:{app:a.id,pid:'pa',scene:'home'}})");
 assert.equal(f.run('UI.modal.d.platform'),'iOS');assert.equal(f.run('UI.modal.d.channel'),'App Store');
 f.run("S.records.push({id:'ios-walk',app:a.id,scene:'home',version:'40.0.0',platform:'iOS',channel:'App Store',date:'2026-12-06',shots:[],insight:'原有洞察'});ACT['rec-edit']({dataset:{rid:'ios-walk'}})");
 assert.equal(f.run('UI.modal.d.platform'),'iOS');assert.equal(f.run('UI.modal.d.version'),'40.0.0');assert.equal(f.run('UI.modal.d.insight'),'原有洞察');
});
test('changing platform re-searches the typed name and replaces automatic channel, version and icon without changing research',async()=>{
 const android={...app,key:'android:cn:com.ss.android.ugc.aweme',id:'com.ss.android.ugc.aweme',platform:'android',channel:'应用宝',version:'41.3.0',iconUrl:'https://pp.myapp.com/android.png'};
 const calls=[],f=frontend(async url=>{calls.push(url);return Response.json({apps:[url.includes('platform=android')?android:app]})});
 f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',insight:'保留洞察',shots:[{kind:'img',src:'keep.png'}]})");
 await f.run('RealData.search()');assert.equal(f.run('UI.modal.d.version'),'41.3.0');
 f.emit('change',{id:'rf-pf',dataset:{bind:'modal.d.platform'},value:'iOS'});
 await new Promise(setImmediate);assert.equal(f.run('UI.modal.d.channel'),'App Store');assert.equal(f.run('UI.modal.d.version'),app.version);assert.equal(f.run('UI.modal.d.remoteCandidate.platform'),'ios');
 f.emit('change',{id:'rf-pf',dataset:{bind:'modal.d.platform'},value:'Android'});
 await new Promise(setImmediate);assert.equal(f.run('UI.modal.d.channel'),'应用宝');assert.equal(f.run('UI.modal.d.version'),'41.3.0');assert.equal(f.run('UI.modal.d.remoteCandidate.iconUrl'),android.iconUrl);assert.equal(calls.length,3);
 assert.equal(f.run('UI.modal.d.insight'),'保留洞察');assert.equal(f.run('UI.modal.d.shots[0].src'),'keep.png');
});
test('a late iOS response cannot overwrite an Android selection; failed searches do not leave the other platform version',async()=>{
 let resolveIOS;const android={...app,key:'android:cn:com.ss.android.ugc.aweme',id:'com.ss.android.ugc.aweme',platform:'android',channel:'应用宝',version:'41.3.0'};
 const f=frontend(url=>url.includes('platform=ios')?new Promise(resolve=>{resolveIOS=resolve}):Promise.resolve(Response.json({apps:[android]})));
 f.run("ACT['project-record-form']({dataset:{pid:'pa'}});Object.assign(UI.modal.d,{appName:'抖音',platform:'iOS',channel:'App Store'})");
 const pending=f.run('RealData.search()');f.emit('change',{id:'rf-pf',dataset:{bind:'modal.d.platform'},value:'Android'});await new Promise(setImmediate);
 resolveIOS(Response.json({apps:[app]}));await pending;assert.equal(f.run('UI.modal.d.remoteCandidate.platform'),'android');assert.equal(f.run('UI.modal.d.version'),'41.3.0');
});
test('Chinese input composition does not schedule upstream searches before the word is committed',()=>{
 const f=frontend(async()=>Response.json({apps:[]}));f.run("ACT['project-record-form']({dataset:{pid:'pa'}})");
 const input={id:'rf-app',dataset:{bind:'modal.d.appName'},value:"票xin'qiu"};f.emit('input',input,{isComposing:true});assert.equal(f.timers.size,0);
 input.value='票星球';f.emit('compositionend',input);assert.equal(f.timers.size,1);f.emit('input',input,{isComposing:false});assert.equal(f.timers.size,1);
});


function legacyRetiredState(mixed=false){
 const f=frontend(async()=>Response.json({apps:[]}),{project:false});
 f.run(`S=emptyData();delete S.retiredSampleCleanup;
 S.apps.push({id:'old-nio',name:'蔚来',platform:'Android',channel:'应用宝',store:[{v:'1.0.0',d:'2026-12-06'}]});
 S.records.push({id:'old-nio-record',app:'old-nio',scene:'home',version:'1.0.0',date:'2026-12-06',shots:[{kind:'img',src:'retired.png'}],insight:'旧样本'});
 S.projects.push({...seedData().projects[0],id:'old-nio-project',name:'蔚来',apps:[{id:'old-nio',scenes:['home']}],refs:[{rid:'old-nio-record',scene:'home',active:true}],reviews:{'old-nio-record':{state:'pending'}},findings:[{id:'old-nio-finding',apps:['old-nio'],rids:['old-nio-record']}],flags:{'old-nio|home':true},gaps:{'old-nio|home':true}});`);
 if(mixed){f.context.row=app;f.run(`const kept=recordApp({appName:row.name,platform:'iOS',version:row.version,date:'2026-12-06',remote:row});
 S.records.push({id:'keep-record',app:kept.id,scene:'home',version:row.version,date:'2026-12-06',shots:[{kind:'img',src:'keep.png'}],insight:'保留的洞察'});
 S.projects.push({...S.projects[0],id:'mixed-project',name:'保留混合研究',apps:[{id:'old-nio',scenes:['home']},{id:kept.id,scenes:['home']}],refs:[...S.projects[0].refs,{rid:'keep-record',scene:'home',active:true}],reviews:{'old-nio-record':{state:'pending'},'keep-record':{state:'adopted',final:'保留结论'}},findings:[...S.projects[0].findings,{id:'mixed-finding',apps:['old-nio',kept.id],rids:['old-nio-record','keep-record']}],flags:{'old-nio|home':true,[kept.id+'|home']:true},gaps:{'old-nio|home':true}});
 S.projects.push({...S.projects[0],id:'empty-user-project',name:'用户创建的空项目',apps:[],refs:[],reviews:{},findings:[],flags:{},gaps:{}});`)}
 return f.run('JSON.stringify(S)');
}
test('first visit to GitHub Pages has no projects or apps and never auto-imports the server catalog',async()=>{
 let calls=0;const f=frontend(async()=>{calls++;return Response.json({apps:[{...app,name:'蔚来'}]})},{project:false,pathname:'/User-Experience-Insight-Radar-for-Competing-Products/',hostname:'fcao0453.github.io'});
 await new Promise(setImmediate);assert.equal(calls,0);assert.equal(f.run('S.apps.length+S.records.length+S.projects.length'),0);
 assert.doesNotMatch(f.run('sidebar(route())+viewHome()+viewArchiveIndex()'),/蔚来/);assert.equal(f.run('S.demoVisible'),false);
});
test('old saved retired product, walkthroughs, reviews and its empty project are cleaned on upgrade',()=>{
 const raw=legacyRetiredState(),storage={'jingpin-fuchatai-v1':raw};
 const f=frontend(async()=>Response.json({apps:[]}),{project:false,storage});
 assert.equal(f.run('S.apps.length+S.records.length+S.projects.length'),0);assert.equal(f.run('S.retiredSampleCleanup'),1);
 assert.equal(storage['jingpin-fuchatai-v1'],raw);assert(storage[f.run('LS_KEY')]);
 f.run('load()');assert.equal(f.run('S.apps.length+S.records.length+S.projects.length'),0);
});
test('retired cleanup preserves other products, screenshots, mixed project research and user-created empty projects',()=>{
 const storage={'jingpin-fuchatai-v1':legacyRetiredState(true)},f=frontend(async()=>Response.json({apps:[]}),{project:false,storage});
 assert.equal(f.run('S.apps.length'),1);assert.equal(f.run('S.apps[0].name'),'抖音');assert.equal(f.run('S.records.length'),1);
 assert.equal(f.run('S.records[0].shots[0].src'),'keep.png');assert.equal(f.run('S.records[0].insight'),'保留的洞察');
 assert.equal(f.run('S.projects.length'),2);assert(f.run("!!PROJ('empty-user-project')"));assert.equal(f.run("PROJ('mixed-project').apps.length"),1);
 assert.equal(f.run("PROJ('mixed-project').refs[0].rid"),'keep-record');assert.equal(f.run("PROJ('mixed-project').reviews['keep-record'].final"),'保留结论');
 assert.equal(f.run("PROJ('mixed-project').findings.length"),1);assert.equal(f.run("PROJ('mixed-project').findings[0].rids.join(',')"),'keep-record');
 assert.equal(f.run("Object.keys(PROJ('mixed-project').flags).length"),1);assert.equal(f.run("Object.keys(PROJ('mixed-project').gaps).length"),0);
});
test('retired sample migration runs once and does not become a permanent ban on user-entered research',()=>{
 const f=frontend(async()=>Response.json({apps:[]}),{project:false});
 f.run("recordApp({appName:'蔚来',platform:'Android',channel:'应用宝',version:'2.0.0',date:todayISO()});save(true);load()");
 assert.equal(f.run('S.apps.length'),1);assert.equal(f.run('S.apps[0].name'),'蔚来');
});
test('GitHub Pages storage is isolated by project path and index.html shares its directory storage',()=>{
 const storage={},f=frontend(async()=>Response.json({apps:[]}),{project:false,storage,pathname:'/guanwei/'});f.context.row=app;
 f.run("recordApp({appName:row.name,platform:'iOS',version:row.version,date:todayISO(),remote:row});save(true)");
 const same=frontend(async()=>Response.json({apps:[]}),{project:false,storage,pathname:'/guanwei/index.html'});assert.equal(same.run('S.apps.length'),1);
 const other=frontend(async()=>Response.json({apps:[]}),{project:false,storage,pathname:'/another-project/'});assert.equal(other.run('S.apps.length+S.projects.length'),0);
});
