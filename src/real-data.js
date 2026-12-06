/* Real store metadata only. Research notes and screenshots stay in the current browser. */
(function(){
  if(isDeliveryDownload())return;
  const hosted='https://guanwei-original-preview.cottonmite5.chatgpt.site';
  const base=location.hostname==='guanwei-original-preview.cottonmite5.chatgpt.site'?'':hosted;
  let generation=0,timer=null,request=null,refreshing=false;
  const sourcePlatform=p=>p==='iOS'||p==='iPadOS'?'ios':p==='Android'?'android':null;
  function statusText(a){
    const m=a.monitor;if(!m)return a.demo?'演示数据':a.bindingError||'待核对商店身份';
    const time=t=>t?new Date(t).toLocaleString('zh-CN'):'无';
    if(m.readError)return '后台连接失败，保留已保存版本：'+m.readError+'；上次商店成功 '+time(m.lastSuccessAt);
    if(m.status==='error')return '商店检查失败'+(m.failures?'（连续 '+m.failures+' 次）':'')+'：'+(m.error||'来源暂不可用')+'；保留上次成功版本，成功时间 '+time(m.lastSuccessAt)+'；下次检查不早于 '+time(m.nextCheckAt);
    if(!m.lastSuccessAt)return '尚未成功检查';
    if(Date.now()-Date.parse(m.lastSuccessAt)>3*3600000)return '数据已过期，上次成功检查 '+time(m.lastSuccessAt);
    if(m.nextCheckAt&&Date.now()-Date.parse(m.nextCheckAt)>65*60000)return '后台检查延迟，上次成功 '+time(m.lastSuccessAt);
    return '上次检查 '+time(m.lastSuccessAt);
  }
  async function api(path,options={}){
    const timeout=AbortSignal.timeout(45000),signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
    try{const response=await fetch(base+path,{...options,signal,credentials:'omit',headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});
      if(!(response.headers.get('content-type')||'').includes('application/json'))throw Error('真实数据服务暂不可用，请使用在线版本');
      const body=await response.json();if(!response.ok){const error=Error(body.error||'数据服务请求失败');error.scope=body.scope;error.app=body.app;throw error}return body;
    }catch(e){if(e.name==='TimeoutError')throw Error('后台连接超时，请稍后重试');throw e}
  }
  function apply(a,row){if(!row?.key||!row.version||!row.lastSuccessAt)throw Error('后台返回的真实应用数据不完整');a.binding={key:row.key,platform:row.platform,id:row.id,country:row.country,sourceUrl:row.sourceUrl};a.iconUrl=row.iconUrl;a.name=row.name;a.platform=row.platform==='ios'?'iOS':'Android';a.channel=row.channel;a.demo=false;a.latestObservedVersion=row.version;a.monitor={status:row.status,error:row.error||null,lastSuccessAt:row.lastSuccessAt,lastAttemptAt:row.lastAttemptAt,nextCheckAt:row.nextCheckAt,failures:row.failures||0,readError:null};a.sourceName=row.sourceName;const history=row.versions?.length?row.versions:[{version:row.version,releasedAt:row.releasedAt,observedAt:row.lastSuccessAt,releaseNotes:row.releaseNotes,sourceUrl:row.sourceUrl}];a.store=(a.store||[]).filter(x=>x.src!=='演示数据'&&x.src!=='走查记录');for(const version of history){const value={id:'live-'+row.key+'-'+version.version,v:version.version,d:(version.releasedAt||version.observedAt||row.lastSuccessAt).slice(0,10),note:version.releaseNotes||'该来源未提供本版本更新说明',src:row.sourceName,registeredAt:version.observedAt,sourceUrl:version.sourceUrl||row.sourceUrl};const existing=a.store.find(x=>x.v===value.v);if(existing)Object.assign(existing,value);else a.store.push(value)}a.firstObservedVersion=a.firstObservedVersion||row.version;a.firstObservedAt=a.firstObservedAt||new Date().toISOString()}
  function badge(a){return `<span class="tiny muted" title="${h(statusText(a)+(a.monitor?.nextCheckAt?'；下次检查不早于 '+new Date(a.monitor.nextCheckAt).toLocaleString('zh-CN'):''))}">${a.binding?`<a href="${h(a.binding.sourceUrl)}" target="_blank" rel="noopener noreferrer">${h(a.channel)}</a> · `:''}${h(statusText(a))} · <a href="${a.binding?.platform==='ios'?'https://www.qimai.cn/app/baseinfo/appid/'+encodeURIComponent(a.binding.id)+'/country/cn':'https://www.qimai.cn/'}" target="_blank" rel="noopener noreferrer" title="七麦尚未完成授权接入；该链接仅供手动查看">七麦 · 待接入</a></span>`}
  function helper(){const M=UI.modal;if(!M||!['record','cardnew'].includes(M.type))return;const input=document.getElementById(M.type==='cardnew'?'cn-n':'rf-app');if(!input)return;let box=document.getElementById('real-app-match');if(!box){box=document.createElement('div');box.id='real-app-match';box.className='small stack';box.style.marginTop='6px';input.parentElement.appendChild(box)}const match=M.realMatch||{},D=M.d;const selected=D.remoteCandidate;box.innerHTML=selected?`<div class="row">${selected.iconUrl?`<img src="${h(selected.iconUrl)}" alt="${h(selected.name)} 图标" width="28" height="28" style="border-radius:6px">`:''}<b>${h(selected.name)}</b><span>${h(selected.channel)} · ${h(selected.version)}</span></div><span class="tiny muted">${h(selected.developer||'')} · ${h(selected.id)}${selected.lastSuccessAt?' · 后台已核验，成功时间 '+h(new Date(selected.lastSuccessAt).toLocaleString('zh-CN')):''}</span><a href="${h(selected.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看真实商店页面</a>`:match.loading?'<span role="status">正在查询真实 App 信息…</span>':match.error?`<span role="status" style="color:var(--st-pend)">${h(match.error)}</span>`:match.apps?.length?`<span>请选择要跟踪的真实 App：</span>${match.apps.map((a,i)=>`<button type="button" class="btn sm" style="display:flex;align-items:center;gap:8px;text-align:left" data-act="real-app-select" data-i="${i}">${a.iconUrl?`<img src="${h(a.iconUrl)}" alt="" width="28" height="28" style="border-radius:6px">`:''}<span>${h(a.name)}<br><span class="tiny muted">${h(a.developer)} · ${h(a.channel)} · ${h(a.version)}<br>${h(a.id)}</span></span></button>`).join('')}`:'<span class="tiny muted">输入名称后自动查询真实商店；也可粘贴 App Store／应用宝详情链接。iOS 为中国区，Android 为应用宝。</span>';
    const v=document.getElementById(M.type==='cardnew'?'cn-v':'rf-v');if(v){v.setAttribute('list','real-version-options');let list=document.getElementById('real-version-options');if(!list){list=document.createElement('datalist');list.id='real-version-options';v.parentElement.appendChild(list)}const stored=S.apps.find(a=>a.binding?.key===selected?.key);const versions=Array.from(new Set([selected?.version,...(stored?.store||[]).map(x=>x.v)].filter(Boolean)));list.innerHTML=versions.map(x=>`<option value="${h(x)}"></option>`).join('')}
  }
  function selectCandidate(candidate){const M=UI.modal;if(!M||!['record','cardnew'].includes(M.type))return;const D=M.d;D.remoteCandidate=candidate;if(M.type==='cardnew'){D.name=candidate.name;D.v=candidate.version;D.platform=candidate.platform==='ios'?'iOS':'Android';D.channel=candidate.channel;M.realMatch={apps:[candidate]};renderModal();return}D.appName=candidate.name;const existing=S.apps.find(a=>a.binding?.key===candidate.key);D.app=existing?.id||'';if((!M.editId&&!D.versionEdited)||!D.version)D.version=candidate.version;D.platform=candidate.platform==='ios'?'iOS':'Android';D.channel=candidate.channel;M.realMatch={apps:[candidate]};renderModal()}
  async function search(M=UI.modal){if(!M||!['record','cardnew'].includes(M.type))return;const D=M.d,platform=sourcePlatform(D.platform),q=String((M.type==='cardnew'?D.name:D.appName)||'').trim();const run=++generation;if(request)request.abort();if(!platform){M.realMatch={error:'此版本仅支持中国区 App Store（iOS）和应用宝（Android），请切换平台。'};helper();return}if(q.length<2){M.realMatch={};helper();return}request=new AbortController();M.realMatch={loading:true};helper();try{const result=await api('/api/search?q='+encodeURIComponent(q)+'&platform='+platform,{signal:request.signal});if(UI.modal!==M||run!==generation)return;M.realMatch={apps:result.apps};const exact=result.apps.filter(a=>normalizedAppName(a.name)===normalizedAppName(q));if(exact.length===1)selectCandidate(exact[0]);else if(result.apps.length===1&&(/^https?:/.test(q)||q===result.apps[0].id))selectCandidate(result.apps[0]);else{if(!result.apps.length)M.realMatch.error='未找到匹配的真实 App。请核对平台，或粘贴该渠道的官方商店详情链接。';helper()}}catch(e){if(e.name==='AbortError'||UI.modal!==M||run!==generation)return;M.realMatch={error:e.message};helper()}}
  const originalRenderModal=renderModal;renderModal=function(){originalRenderModal();helper()};
  ACT['real-app-select']=t=>{const candidate=UI.modal?.realMatch?.apps?.[Number(t.dataset.i)];if(candidate)selectCandidate(candidate)};
  const originalOpen=ACT['record-form'];ACT['record-form']=function(t){originalOpen(t);const M=UI.modal,a=APP(M.d.app);if(a?.binding){M.d.remoteCandidate={...a.binding,name:a.name,iconUrl:a.iconUrl,version:storeLatest(a).v,developer:'',channel:a.channel};helper()}else if(M.d.appName&&!a?.demo)search(M)};
  const originalEdit=ACT['rec-edit'];ACT['rec-edit']=function(t){originalEdit(t);const M=UI.modal,a=APP(M.d.app);if(a?.binding){M.d.remoteCandidate={...a.binding,name:a.name,iconUrl:a.iconUrl,version:storeLatest(a).v,channel:a.channel};helper()}else if(!a?.demo)search(M)};
  async function ensureMatch(M){
    const D=M.d,name=M.type==='cardnew'?D.name:D.appName;
    if(D.remoteCandidate&&normalizedAppName(D.remoteCandidate.name)===normalizedAppName(name)&&D.remoteCandidate.platform===sourcePlatform(D.platform))return D.remoteCandidate;
    clearTimeout(timer);await search(M);if(UI.modal!==M)return null;
    const selected=D.remoteCandidate,current=M.type==='cardnew'?D.name:D.appName;
    return selected&&normalizedAppName(selected.name)===normalizedAppName(current)&&selected.platform===sourcePlatform(D.platform)?selected:null;
  }
  function unchanged(M,selected){const D=M.d;return D.remoteCandidate?.key===selected.key&&normalizedAppName(selected.name)===normalizedAppName(M.type==='cardnew'?D.name:D.appName)&&selected.platform===sourcePlatform(D.platform)}
  const originalSave=ACT['rf-save'];ACT['rf-save']=async function(){
    const M=UI.modal;if(!M||M.saving)return;const D=M.d,existing=APP(D.app);
    if(existing?.demo&&normalizedAppName(existing.name)===normalizedAppName(D.appName))return originalSave();
    M.saving=true;M.err=null;
    try{
      const selected=await ensureMatch(M);if(UI.modal!==M)return;
      if(!selected){M.err=M.realMatch?.error||'请先选择匹配的真实 App，核对平台或粘贴官方商店链接。';renderModal();return}
      if(!D.version)D.version=selected.version;
      if(!D.date||!D.scene){M.err='请填写采集日期和业务场景';renderModal();return}
      const known=S.apps.find(a=>a.binding?.key===selected.key);
      let app;
      try{({app}=await api('/api/track',{method:'POST',body:JSON.stringify({platform:selected.platform,id:selected.id})}))}
      catch(e){
        if(UI.modal!==M||!unchanged(M,selected))return;
        if(!known)throw e;
        // Existing research remains editable even when the data service is unavailable.
        if(e.scope==='source'&&e.app?.key===known.binding.key)apply(known,e.app);else known.monitor={...known.monitor,readError:e.message};D.app=known.id;delete D.remote;
        originalSave();toast('记录已保存；商店核对失败，保留已有真实版本：'+e.message);return;
      }
      if(UI.modal!==M)return;if(!unchanged(M,selected)){M.err='输入已改变，请重新确认 App 后保存';renderModal();return}
      D.remote=app;D.appName=app.name;originalSave();
      if(app.status==='error')toast('记录已保存；来源检查失败，保留上次成功版本：'+app.error);
    }catch(e){if(UI.modal===M){M.err='未能绑定后台监测：'+e.message+'。已填写内容保留，请重试。';renderModal()}}
    finally{M.saving=false}
  };
  ACT['real-check']=async t=>{const a=APP(t.dataset.app);if(!a?.binding)return;try{toast('正在检查真实商店…');const {app}=await api('/api/track',{method:'POST',body:JSON.stringify(a.binding)});apply(a,app);save(true);render();toast(app.status==='error'?'来源检查失败，保留上次成功版本：'+app.error:'已读取后台真实商店版本 '+app.version)}catch(e){a.monitor={...a.monitor,readError:e.message};save(true);render();toast('检查失败，保留上次成功数据：'+e.message)}};
  const oldStoreForm=ACT['store-form'];ACT['store-form']=t=>{if(APP(t.dataset.app)?.binding)return ACT['real-check'](t);const available=S.apps.find(a=>!a.binding);if(!available)return toast('真实 App 请在档案中检查商店更新');oldStoreForm({dataset:{app:t.dataset.app||available.id}})};
  const oldCnSave=ACT['cn-save'];ACT['cn-save']=async()=>{
    const M=UI.modal,D=M.d;if(D.mode!=='new')return oldCnSave();if(M.saving)return;
    if(!D.scenes.length){M.err='至少选择一个要调查的业务场景。';renderModal();return}
    M.saving=true;
    try{
      const selected=await ensureMatch(M);if(UI.modal!==M)return;
      if(!selected){M.err=M.realMatch?.error||'请先选择匹配的真实 App';renderModal();return}
      const existing=S.apps.find(a=>a.binding?.key===selected.key);
      if(existing&&PROJ(M.pid).apps.some(a=>a.id===existing.id)){M.err='此 App 已在当前项目中';renderModal();return}
      const {app}=await api('/api/track',{method:'POST',body:JSON.stringify({platform:selected.platform,id:selected.id})});
      if(UI.modal!==M)return;if(!unchanged(M,selected)){M.err='输入已改变，请重新确认 App 后保存';renderModal();return}
      D.remote=app;D.name=app.name;D.v=app.version;oldCnSave();
    }catch(e){if(UI.modal===M){M.err='真实 App 登记失败：'+e.message;renderModal()}}
    finally{M.saving=false}
  };
  document.addEventListener('input',e=>{if(e.target.id==='rf-v'&&UI.modal?.type==='record'){UI.modal.d.versionEdited=true;return}if(!['rf-app','cn-n'].includes(e.target.id)||!UI.modal)return;++generation;if(request)request.abort();const M=UI.modal;delete M.d.remoteCandidate;delete M.d.remote;M.realMatch={};helper();clearTimeout(timer);if(!e.isComposing)timer=setTimeout(()=>{if(UI.modal===M)search(M)},650)});
  document.addEventListener('compositionend',e=>{if(!['rf-app','cn-n'].includes(e.target.id)||!UI.modal)return;clearTimeout(timer);const M=UI.modal;timer=setTimeout(()=>{if(UI.modal===M)search(M)},650)});
  document.addEventListener('change',e=>{if(!['rf-pf','cn-p'].includes(e.target.id)||!UI.modal)return;clearTimeout(timer);const M=UI.modal,D=M.d;delete D.remoteCandidate;delete D.remote;D.app='';if(!M.editId&&!D.versionEdited){if(M.type==='cardnew')D.v='';else D.version=''}D.channel=D.platform==='Android'?'应用宝':sourcePlatform(D.platform)==='ios'?'App Store':'';const channel=document.getElementById(M.type==='cardnew'?'cn-ch':'rf-ch');if(channel)channel.value=D.channel;const version=document.getElementById(M.type==='cardnew'?'cn-v':'rf-v');if(version)version.value=M.type==='cardnew'?D.v:D.version;search(M)});
  async function bindExistingApps(){
    for(const a of S.apps.filter(a=>!a.demo&&!a.demoScope&&!a.binding)){
      const platform=sourcePlatform(a.platform);if(!platform){a.bindingError='暂不支持此平台的真实商店核验';continue}
      try{const result=await api('/api/search?q='+encodeURIComponent(a.name)+'&platform='+platform);const matches=result.apps.filter(x=>normalizedAppName(x.name)===normalizedAppName(a.name));if(matches.length!==1){a.bindingError='需要选择准确的商店 App，请编辑档案后核对';continue}const {app}=await api('/api/track',{method:'POST',body:JSON.stringify({platform,id:matches[0].id})});if(!S.apps.includes(a))continue;apply(a,app);delete a.bindingError}catch(e){a.bindingError='商店身份核验失败，保留已有资料：'+e.message}
    }
    save(true);if(!UI.modal)render();
  }
  async function refresh(){if(refreshing)return;const apps=S.apps.filter(a=>a.binding?.key);if(!apps.length)return;refreshing=true;try{for(let offset=0;offset<apps.length;offset+=30){const batch=apps.slice(offset,offset+30),result=await api('/api/catalog?keys='+encodeURIComponent(batch.map(a=>a.binding.key).join(',')));for(const a of batch){const row=result.apps.find(row=>row.key===a.binding.key);if(row)apply(a,row);else a.monitor={...a.monitor,readError:'后台未找到该 App 的监测登记，请在档案中重新核对商店'};}}save(true);if(!UI.modal)render()}catch(e){for(const a of apps){a.monitor={...a.monitor,readError:'未能读取后台检查状态：'+e.message}}save(true);if(!UI.modal)render()}finally{refreshing=false}}
  globalThis.RealData={apply,badge,refresh,search,api,helper,statusText,bindExistingApps};
  bindExistingApps().then(refresh);setInterval(refresh,60000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh()});render();
})();
