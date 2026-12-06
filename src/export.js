// Local delivery exports; no research data leaves the browser.
function deliveryRows(p){
  const seen=new Set();return projectWalkGroups(p).flatMap(g=>g.rows.filter(x=>x.r).map(x=>({r:x.r,app:g.app}))).filter(({r})=>{if(seen.has(r.id))return false;seen.add(r.id);return true}).map(({r,app})=>({r,app,insight:recordInsight(r),remarks:[r.remarks||'',`场景：${SC(r.scene)}`,`平台：${r.platform} · 渠道：${r.channel||'未记录'}`,`采集：${r.date} · ${r.author||'未记录采集人'}`,r.noChange?'复查后未发现明显变化':'',r.demo?'演示数据':''].filter(Boolean).join('\n')}));
}
const EXCEL_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function isDeliveryDownload(){return /^#delivery-download=[a-zA-Z0-9-]+$/.test(location.hash)}
function embeddedDelivery(){try{return window.self!==window.top}catch{return true}}
function downloadDelivery(url,name){const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);try{a.click()}finally{setTimeout(()=>a.remove(),1000)}}
function openDeliveryWindow(M,name){
  const bytes=M.excelData,token=crypto.randomUUID(),destination=new URL(location.href);destination.hash='delivery-download='+token;
  let child,timer;
  const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive)};
  const receive=event=>{
    if(event.origin!==location.origin||event.source!==child||event.data?.type!=='guanwei-delivery-ready'||event.data.token!==token)return;
    child.postMessage({type:'guanwei-delivery-file',token,name,bytes},location.origin);cleanup();
  };
  window.addEventListener('message',receive);
  child=window.open(destination.href,'_blank');
  if(!child){cleanup();throw Error('独立下载页被拦截，请允许此页面打开弹出窗口后重试')}
  timer=setTimeout(()=>{cleanup();if(UI.modal===M){M.err='下载页未能接收文件，请保持当前页面打开，允许弹出窗口后重试。';renderModal()}},30000);
  M.downloadInWindow=true;
}
function initDeliveryDownload(){
  const token=location.hash.slice('#delivery-download='.length),opener=window.opener;
  document.getElementById('side').hidden=true;
  document.getElementById('main').innerHTML='<div class="wrap"><h1>下载 Excel 表格</h1><p id="delivery-status" role="status">正在接收本地生成的表格，请保持原页面打开…</p><p id="delivery-name"></p><a id="delivery-save" class="btn pri" hidden>下载 Excel</a></div>';
  const status=document.getElementById('delivery-status'),link=document.getElementById('delivery-save');
  let timer;
  const receive=event=>{
    if(event.origin!==location.origin||event.source!==opener||event.data?.type!=='guanwei-delivery-file'||event.data.token!==token)return;
    const data=event.data;if(!(data.bytes instanceof Uint8Array)||!data.bytes.length)return;
    clearTimeout(timer);window.removeEventListener('message',receive);
    link.href=URL.createObjectURL(new Blob([data.bytes],{type:EXCEL_MIME}));link.download=String(data.name||'观微调研.xlsx');link.hidden=false;
    document.getElementById('delivery-name').textContent=link.download;
    status.textContent='表格已准备好。若未自动下载，请点击「下载 Excel」。表格与截图仅在浏览器窗口之间传递。';
    window.addEventListener('pagehide',()=>URL.revokeObjectURL(link.href),{once:true});link.click();
  };
  if(!opener){status.textContent='请回到观微项目页重新点击「导出 Excel」，此下载页需要从项目中打开。';return}
  window.addEventListener('message',receive);
  timer=setTimeout(()=>{window.removeEventListener('message',receive);status.textContent='尚未收到文件，请回到原页面重新导出，并保持原页面打开。'},30000);
  opener.postMessage({type:'guanwei-delivery-ready',token},location.origin);
}
function exportName(p){return `${p.group}-${p.name}-${todayISO()}`.replace(/[\\/:*?"<>|]/g,'_')}
function xmlText(t){return String(t??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))}
function wrapDelivery(t,width){return String(t||'—').split('\n').flatMap(line=>{const chunks=[];let part='',len=0;for(const char of line){const n=char.charCodeAt(0)>255?1:.55;if(len+n>width){chunks.push(part);part='';len=0}part+=char;len+=n}chunks.push(part);return chunks})}
function deliveryPng(shot,app){return new Promise((resolve,reject)=>{const img=new Image();const finish=(error,result)=>{clearTimeout(timer);img.onload=null;img.onerror=null;error?reject(error):resolve(result)};const timer=setTimeout(()=>finish(new Error('截图读取超时，请检查截图后重试')),15000);img.onload=()=>{try{if(!img.width||!img.height)throw new Error('截图尺寸无效');const scale=Math.min(1,800/img.width);const canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);const c=canvas.getContext('2d');if(!c)throw new Error('当前浏览器无法处理截图');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);finish(null,{data:canvas.toDataURL('image/png').split(',')[1],width:canvas.width,height:canvas.height})}catch(e){finish(e)}};img.onerror=()=>finish(new Error('截图无法读取，请检查截图后重试'));img.src=shotSrc(shot,app)})}
async function prepareDelivery(rows){return Promise.all(rows.map(async row=>({...row,images:await Promise.all((row.r.shots||[]).map(s=>deliveryPng(s,row.app)))})))}
async function excelDelivery(p,rows){
  const zip=new JSZip(),ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xml=s=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s;
  const cell=(ref,text,style=1)=>`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
  let sheet=`<row r="1" ht="28" customHeight="1">${['产品名','版本号','截图','洞察','备注'].map((x,i)=>cell('ABCDE'[i]+'1',x,2)).join('')}</row>`,drawings='',rels='',id=0;
  rows.forEach((row,i)=>{const rn=i+2,lines=Math.max(wrapDelivery(row.insight,30).length,wrapDelivery(row.remarks,27).length);const ht=Math.max(120,lines*15+20,...row.images.map(im=>Math.min(220,im.height*100/im.width)*.75+20));
    sheet+=`<row r="${rn}" ht="${Math.min(409,ht)}" customHeight="1">${cell('A'+rn,row.app.name)}${cell('B'+rn,row.r.version)}${cell('C'+rn,row.images.length?'':'无截图')}${cell('D'+rn,row.insight)}${cell('E'+rn,row.remarks)}</row>`;
    row.images.forEach((im,j)=>{id++;const maxH=Math.min(220,(Math.min(409,ht)-20)/.75),w=Math.min(100,im.width*maxH/im.height),h=w*im.height/im.width;
      zip.file(`xl/media/image${id}.png`,im.data,{base64:true});
      drawings+=`<xdr:oneCellAnchor><xdr:from><xdr:col>2</xdr:col><xdr:colOff>${Math.round((8+j*108)*9525)}</xdr:colOff><xdr:row>${rn-1}</xdr:row><xdr:rowOff>95250</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(w*9525)}" cy="${Math.round(h*9525)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="截图 ${id}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(w*9525)}" cy="${Math.round(h*9525)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
      rels+=`<Relationship Id="rId${id}" Type="${rel}/image" Target="../media/image${id}.png"/>`;
    });
  });
  const imageCols=Math.max(1,...rows.map(r=>r.images.length))*16;
  zip.file('[Content_Types].xml',xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${id?'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':''}</Types>`));
  zip.file('_rels/.rels',xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`));
  zip.file('xl/workbook.xml',xml(`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="竞品调研" sheetId="1" r:id="rId1"/></sheets></workbook>`));
  zip.file('xl/_rels/workbook.xml.rels',xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`));
  zip.file('xl/styles.xml',xml(`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><name val="Microsoft YaHei"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B5A86"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`));
  zip.file('xl/worksheets/sheet1.xml',xml(`<worksheet xmlns="${ns}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="17" customWidth="1"/><col min="3" max="3" width="${imageCols}" customWidth="1"/><col min="4" max="4" width="62" customWidth="1"/><col min="5" max="5" width="55" customWidth="1"/></cols><sheetData>${sheet}</sheetData><autoFilter ref="A1:E${rows.length+1}"/>${id?'<drawing r:id="rId1"/>':''}</worksheet>`));
  if(id){zip.file('xl/worksheets/_rels/sheet1.xml.rels',xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`));zip.file('xl/drawings/drawing1.xml',xml(`<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${rel}">${drawings}</xdr:wsDr>`));zip.file('xl/drawings/_rels/drawing1.xml.rels',xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`))}
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
function figmaDelivery(p,rows){
  let y=100,parts=[];const widths=[160,140,Math.max(280,...rows.map(r=>r.images.length*130+24)),480,380],xs=[24];widths.forEach(w=>xs.push(xs.at(-1)+w));
  const text=(x,y,t,size=15,color='#25312b')=>`<text x="${x}" y="${y}" font-family="Noto Sans SC, Microsoft YaHei, sans-serif" font-size="${size}" fill="${color}">${xmlText(t)}</text>`;
  parts.push(text(24,34,`${p.group} · ${p.name}`,22),text(24,60,`竞品调研交付 · ${todayISO()} · ${rows.length} 条走查记录`,13));
  ['产品名','版本号','截图','洞察','备注'].forEach((t,i)=>parts.push(text(xs[i]+12,88,t,15)));
  rows.forEach(row=>{const insight=wrapDelivery(row.insight,28),remarks=wrapDelivery(row.remarks,22),ht=Math.max(280,Math.max(insight.length,remarks.length)*23+28);parts.push(`<rect x="24" y="${y}" width="${xs.at(-1)-24}" height="${ht}" fill="#ffffff" stroke="#d9ddd4"/>`);widths.forEach((w,i)=>{if(i)parts.push(`<path d="M${xs[i]} ${y}v${ht}" stroke="#d9ddd4"/>`)});parts.push(text(xs[0]+12,y+27,row.app.name),text(xs[1]+12,y+27,row.r.version));if(!row.images.length)parts.push(text(xs[2]+12,y+27,'无截图'));row.images.forEach((im,j)=>{const w=Math.min(114,im.width*250/im.height),h=w*im.height/im.width;parts.push(`<image x="${xs[2]+12+j*130}" y="${y+12}" width="${w}" height="${h}" href="data:image/png;base64,${im.data}" xlink:href="data:image/png;base64,${im.data}"/>`)});insight.forEach((t,i)=>parts.push(text(xs[3]+12,y+27+i*23,t)));remarks.forEach((t,i)=>parts.push(text(xs[4]+12,y+27+i*23,t,14)));y+=ht;});
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${xs.at(-1)+24}" height="${y+24}" viewBox="0 0 ${xs.at(-1)+24} ${y+24}"><rect width="100%" height="100%" fill="#f4f5f2"/>${parts.join('')}</svg>`;
}
function releaseDelivery(M){if(M){if(M.excelUrl)URL.revokeObjectURL(M.excelUrl);delete M.excelUrl;delete M.excelData;delete M.svg}}
async function prepareDeliveryExport(M){
  if(!M||M.type!=='export'||M.preparing)return;
  const source=deliveryRows(PROJ(M.pid));if(!source.length)return;
  M.preparing=true;M.preparationFailed=false;M.err=null;renderModal();
  try{const p=PROJ(M.pid),rows=await prepareDelivery(source);const svg=figmaDelivery(p,rows);const excel=await excelDelivery(p,rows);if(UI.modal!==M)return;releaseDelivery(M);M.svg=svg;M.excelData=excel;M.excelUrl=URL.createObjectURL(new Blob([excel],{type:EXCEL_MIME}));M.preparing=false;renderModal()}
  catch(e){if(UI.modal===M){M.preparing=false;M.preparationFailed=true;M.err=e.message||'交付内容准备失败，请重试';renderModal()}}
}
function copyDeliverySvg(svg){
  // Invoke the clipboard API directly during the click, after pre-generation.
  if(navigator.clipboard){
    if(typeof ClipboardItem!=='undefined'&&typeof ClipboardItem.supports==='function'&&ClipboardItem.supports('image/svg+xml')&&navigator.clipboard.write){
      return navigator.clipboard.write([new ClipboardItem({'image/svg+xml':new Blob([svg],{type:'image/svg+xml'}),'text/plain':new Blob([svg],{type:'text/plain'})})]);
    }
    if(navigator.clipboard.writeText)return navigator.clipboard.writeText(svg);
  }
  const field=document.createElement('textarea');field.value=svg;field.setAttribute('readonly','');field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();let copied=false;try{copied=document.execCommand('copy')}finally{field.remove()}return copied?Promise.resolve():Promise.reject(new Error('当前浏览器未允许自动复制'));
}
function runDelivery(t){
  const M=UI.modal;if(!M||M.type!=='export'||M.busy)return;
  if(t.dataset.format==='excel'){if(!M.excelUrl)return;try{const name=exportName(PROJ(M.pid))+'.xlsx';if(embeddedDelivery()||t.dataset.method==='window')openDeliveryWindow(M,name);else{downloadDelivery(M.excelUrl,name);M.downloadInWindow=false}M.downloadStarted=true;M.err=null}catch(e){M.err='未能发起下载：'+(e.message||'请检查浏览器下载权限')}renderModal();return}
  if(!M.svg)return;M.err=null;M.copyFallback=false;M.copied=false;
  let copying;try{copying=copyDeliverySvg(M.svg)}catch(e){copying=Promise.reject(e)}
  M.busy=true;renderModal();
  return Promise.resolve(copying).then(()=>{if(UI.modal!==M)return;M.busy=false;M.copied=true;renderModal();toast('已复制，请到 Figma Design 画板粘贴')}).catch(e=>{if(UI.modal!==M)return;M.busy=false;M.copyFallback=true;M.err='浏览器未允许自动复制，请使用下方 SVG 内容手动复制。';renderModal();const field=document.getElementById('figma-copy-source');if(field){field.focus();field.select()}});
}
