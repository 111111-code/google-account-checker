const params = new URLSearchParams(location.search);
const slot = /^\d{1,3}$/.test(params.get("slot")||"") ? params.get("slot") : "0";
const withAccount=(base, lang=true)=>{const u=new URL(base);u.searchParams.set("authuser",slot);if(lang)u.searchParams.set("hl","en-US");return u.href;};
const defs=[
  {key:"region",title:"账号关联国家 / 地区",page:"https://policies.google.com/terms",action:"https://policies.google.com/country-association-form",actionLabel:"申请更正账号地区"},
  {key:"created",title:"账号注册时间",page:"https://takeout.google.com/",action:"https://takeout.google.com/",actionLabel:"前往 Google Takeout"},
  {key:"twofa",title:"两步验证",page:"https://myaccount.google.com/security",action:"https://myaccount.google.com/signinoptions/two-step-verification",actionLabel:"管理 / 开启两步验证"},
  {key:"payment",title:"支付资料国家 / 地区",page:"https://payments.google.com/settings",action:"https://payments.google.com/settings",actionLabel:"管理 / 新建真实地区支付资料",help:"https://support.google.com/faqs/answer/7644076?hl=zh-Hans"},
  {key:"age",title:"年龄是否已满 18 岁",page:"https://myaccount.google.com/personal-info",action:"https://myaccount.google.com/birthday",actionLabel:"核实 / 更正真实生日",help:"https://support.google.com/accounts/answer/1333913?hl=zh-Hans"},
  {key:"ageVerification",title:"Google 年龄认证状态",page:"https://myaccount.google.com/age-verification",action:"https://myaccount.google.com/age-verification",actionLabel:"前往官方年龄认证",help:"https://support.google.com/accounts/answer/10071085?hl=zh-Hans"},
  {key:"gemini",title:"Gemini 网页访问状态",page:"https://gemini.google.com/app",action:"https://support.google.com/gemini/community",actionLabel:"Gemini 官方帮助社区",help:"https://support.google.com/gemini?p=no_access"}
];
const ui=new Map(), tabIds=new Map(); let busy=false, geminiRun=null;
// Authorize only this dashboard's active dedicated tab, using browser-assigned IDs.
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  const run=geminiRun;
  if(msg?.type!=='gac:authorize:v1'||!run||sender.tab?.id!==run.tabId||sender.frameId!==0||Date.now()>run.expires)return;
  try{if(new URL(sender.url).origin!=='https://gemini.google.com')return;}catch(_){return;}
  run.authorized=true;run.documents.add(sender.documentId||sender.url.split('?')[0]);
  reply({nonce:run.nonce,slot});
});
const $=id=>document.getElementById(id);
$("account").textContent=`目标：Google 登录序号 ${slot}（${params.get("gmail")==="1"?"从 Gmail 标签页获取":"默认序号，请核实"}）`;
$("takeoutLink").href=withAccount("https://takeout.google.com/");
function make(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
function link(url,text){const a=make("a",text,"button");a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;}
function set(key,state,value,note){const r=ui.get(key);r.value.textContent=value;r.value.dataset.state=state;r.note.textContent=note||"";}
for(const d of defs){
  const article=make("article"), head=make("div",null,"head"), h=make("h2",d.title), val=make("div","待检测","value"), note=make("p",""), actions=make("div",null,"actions");
  head.append(h); article.append(head,val,note,actions);ui.set(d.key,{value:val,note});
  actions.append(link(withAccount(d.page),"打开官方页面"));
  if(d.key!=="created"){
    if(d.action!==d.page)actions.append(link(withAccount(d.action),d.actionLabel));
    if(d.help)actions.append(link(d.help,"官方说明"));
    const retry=make("button","重新读取此页"); retry.type="button"; retry.disabled=true; retry.addEventListener("click",()=>{if(!busy)runRetry(d);}); actions.append(retry);ui.get(d.key).retry=retry;
    const focus=make("button","切换到检测标签页"); focus.type="button"; focus.disabled=true; focus.addEventListener("click",async()=>{try{const id=tabIds.get(d.key); if(id!=null)await chrome.tabs.update(id,{active:true});}catch(_){set(d.key,"unknown","标签页已关闭","点击重新读取此页可再次打开官方页面。");}});actions.append(focus);ui.get(d.key).focus=focus;
  }else{
    const f=make("input");f.type="file";f.accept=".html,.htm,.txt,text/html,text/plain";f.setAttribute("aria-label","选择 Takeout 导出文件");article.append(f);
    set(d.key,"unknown","需导入 Takeout 文件","普通账号设置页不提供可靠的精确注册日期。请选择包含 Created on 的 Google Account 导出文件。");
    f.addEventListener("change",async()=>{try{const file=f.files?.[0];if(!file)return;if(file.size>8*1024*1024)throw Error("文件超过 8 MB，请选择对应的 Subscribe.info.html 文件。");const value=extractCreatedOn(await file.text());set(d.key,value?"read":"unknown",value||"未找到唯一日期",value?"来自你选择的本地导出文件。请核实文件属于目标账号。":"请检查是否选中了 Google Account 下的正确文件，或手动查看 Created on。");}catch(e){set(d.key,"unknown","读取失败",e.message);}finally{f.value="";}});
  }
  if(d.key==='gemini'){
    const panel=make('section',null,'rpc-panel'), title=make('h3','Gemini 内部状态码（自动检测）'), description=make('p','自动识别本次检测标签页发出的 otAQ7b 响应。无需打开开发者工具或手动粘贴。');
    const rpcValue=make('div','待检测','value'), rpcNote=make('p','内部状态码与网页访问状态独立展示；未捕获时显示未知。'), rpcStats=make('p','尚未运行诊断','rpc-stats');
    rpcValue.dataset.state='unknown';rpcValue.setAttribute('aria-live','polite');
    ui.get(d.key).setRpc=(got)=>{rpcValue.textContent=got.value;rpcValue.dataset.state=got.state;rpcNote.textContent=got.note;rpcStats.textContent=got.stats||'尚未取得监听统计';};
    ui.get(d.key).retry.textContent='重新检测 Gemini';
    panel.append(title,description,rpcValue,rpcNote,rpcStats,link('https://github.com/HanaokaYuzu/Gemini-API/blob/master/src/gemini_webapi/constants.py','第三方状态映射参考'));article.append(panel);
  }
  $("results").append(article);
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function readTab(tabId,d){
  // Wait for navigation, then for identifiable page content. Fixed polling, no stealth or synthetic actions.
  let last={state:"unknown",value:"未识别 / 需核实",note:"页面未加载完成或需要人工核实。"};
  const start=Date.now();
  while(Date.now()-start<(d.key==='gemini'?30000:14000)){
    try{
      const t=await chrome.tabs.get(tabId);
      if(t.status!=="complete"){await sleep(500);continue;}
      if(!t.url||!t.url.startsWith(new URL(d.page).origin+"/")){return {...last,note:"页面可能跳转到登录或验证页。请打开该标签页手动核实。"};}
      const got=await chrome.scripting.executeScript({target:{tabId},func:inspectPage,args:[d.key,slot]});
      last=got[0]?.result||last;
      if(last.state!=="unknown"||/要求验证身份|尚未登录|账号序号与目标不符|页面已跳转/.test(last.note))return last;
    }catch(_){return {...last,note:"无法读取该页面（可能跳转到身份验证页或标签页已关闭）。请手动确认。"};}
    await sleep(700);
  }
  return last;
}
function rpcUnknown(note,value='未捕获 / 需核实',stats=''){return {state:'unknown',value,note,stats};}
function statsText(run,v,start){
  const sec=((Date.now()-start)/1000).toFixed(1);
  if(!v)return `监听授权：${run.authorized?'已授权，等待当前页面监听器':'尚未确认'} · 文档数：${run.documents.size} · 耗时：${sec} 秒`;
  return `监听：已启动 · batchexecute：${v.batch} · otAQ7b：${v.seen} · 解析成功：${v.parsed} · 读取失败：${v.invalid} · 等待响应：${v.pending} · 耗时：${sec} 秒`;
}
async function snapshotRpc(tabId,nonce,finish=false){
  const t=await chrome.tabs.get(tabId);
  if(!t.url)return null;
  const u=new URL(t.url);
  if(u.origin!=='https://gemini.google.com')return null;
  const slots=[u.searchParams.get('authuser'),u.pathname.match(/\/u\/(\d+)(?:\/|$)/)?.[1]];
  if(slots.some(n=>n&&/^\d+$/.test(n)&&n!==slot))throw Error('页面账号序号与目标不符。');
  const result=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:(n,stop)=>{
    const observe=window.__googleAccountCheckRpcV1;
    return typeof observe==='function'?observe(n,stop):null;
  },args:[nonce,finish]});
  const v=result[0]?.result;
  if(!v||v.nonce!==nonce||v.slot!==slot||!Array.isArray(v.codes)||v.codes.length>2||!v.codes.every(c=>c===null||Number.isSafeInteger(c)))return null;
  return v;
}
async function readRpc(run,update){
  let last=null,firstAt=0,error='',previousDocCount=0;
  const started=Date.now(), {tabId,nonce}=run;
  try{
    while(Date.now()-started<60000){
      try{
        const t=await chrome.tabs.get(tabId);
        if(t.status==='complete'&&t.url&&t.url.startsWith('https://accounts.google.com/')){error='页面已跳转至 Google 登录或身份验证；请手动完成后重新检测。';break;}
        const v=await snapshotRpc(tabId,nonce);
        if(run.documents.size!==previousDocCount){firstAt=0;last=null;previousDocCount=run.documents.size;}
        last=v;
        if(v){
          if(v.reason==='账号序号不一致'){error='页面账号序号与目标不符。';break;}
          if(v.codes.length&&!firstAt)firstAt=Date.now();
          if(!v.codes.length)firstAt=0;
          if(v.codes.length>1||!v.active||(firstAt&&Date.now()-firstAt>=1200&&v.pending===0))break;
        }else firstAt=0;
        update(rpcUnknown('正在等待目标状态请求，最多 60 秒。','正在自动检测…',statsText(run,v,started)));
      }catch(e){if(/账号序号与目标不符/.test(e.message)){error=e.message;last=null;break;}}
      await sleep(400);
    }
    try{last=await snapshotRpc(tabId,nonce,true);}catch(e){last=null;error=e.message;}
    const stats=statsText(run,last,started);
    if(error)return rpcUnknown(error,'未捕获 / 需核实',stats);
    if(last?.reason==='账号序号不一致')return rpcUnknown('页面账号序号与目标不符，请核对账号。','账号不一致',stats);
    if(last&&last.codes.length>1)return rpcUnknown('本次检测收到不同状态值，无法确认唯一状态；请重新检测。','状态冲突',stats);
    if(last&&last.codes.length===1){const got=describeGeminiStatus(last.codes[0]);return {...got,note:got.note+' 已从本次 Gemini 标签页自动读取；请核对账号头像。',stats:stats+` · data[14] = ${String(last.codes[0])}`};}
    if(!last)return rpcUnknown(run.authorized?'已授权，但当前页面监听器未取得有效快照。页面可能再次跳转、脚本未运行或扩展站点权限被限制。':'未完成专用标签页授权。请检查扩展是否允许访问 gemini.google.com，确认登录后重试。','监听未就绪 / 需核实',stats);
    if(last.seen)return rpcUnknown((last.pending?'目标请求仍在等待响应。':last.missed?'目标响应在授权前已被网页读取，无法克隆。':last.reason||'已捕获目标请求，但未取得有效状态字段。')+' 请重新检测。','响应读取失败 / 需核实',stats);
    return rpcUnknown(last.batch?'已监听到 batchexecute，但未发现包含 otAQ7b 的请求；接口可能已变化。':'监听已启动，本次页面未观察到目标请求。可能由缓存、请求通道或接口变化造成。','未发现目标请求 / 需核实',stats);
  }catch(_){return rpcUnknown('读取未完成，请检查 Gemini 标签页是否仍然打开。');}
  finally{if(geminiRun===run)geminiRun=null;}
}
async function runOne(d,retry=false){
  const r=ui.get(d.key); if(r.running)return;
  r.running=true;r.retry.disabled=true;
  try{
    let id=tabIds.get(d.key);
    if(d.key==='gemini'){
      // Register the dedicated tab before navigation, including redirected documents.
      r.setRpc(rpcUnknown('正在等待 Gemini 网页的状态请求。','正在自动检测…'));
      set(d.key,'unknown','正在读取…','正在打开 Gemini 专用检测页；如需验证，请手动操作。');
      const dashboardTab=await chrome.tabs.getCurrent();
      const t=await chrome.tabs.create({url:'about:blank',active:true});id=t.id;tabIds.set(d.key,id);r.focus.disabled=false;
      const run={tabId:id,nonce:crypto.randomUUID(),expires:Date.now()+70000,authorized:false,documents:new Set()};geminiRun=run;
      try{
        await chrome.tabs.update(id,{url:withAccount(d.page)});
        await Promise.all([
          readTab(id,d).then(got=>set(d.key,got.state,got.value,got.note)),
          readRpc(run,r.setRpc).then(got=>r.setRpc(got))
        ]);
      }finally{
        if(geminiRun===run)geminiRun=null;
        try{const current=await chrome.tabs.query({active:true,windowId:t.windowId});if(current[0]?.id===id&&dashboardTab?.id!=null)await chrome.tabs.update(dashboardTab.id,{active:true});}catch(_){}
      }
      return;
    }
    if(retry&&id!=null){try{await chrome.tabs.get(id);}catch(_){id=null;}}
    if(!retry||id==null){const t=await chrome.tabs.create({url:withAccount(d.page),active:false});id=t.id;tabIds.set(d.key,id);r.focus.disabled=false;}
    set(d.key,'unknown','正在读取…','已打开官方标签页；如需验证，请手动操作。');
    const got=await readTab(id,d);set(d.key,got.state,got.value,got.note);
  }catch(e){set(d.key,'unknown','读取失败','请手动打开官方页面核实。 '+String(e.message||e).slice(0,160));if(d.key==='gemini')r.setRpc(rpcUnknown('无法启动检测，请重新检测。'));}
  finally{r.running=false;r.retry.disabled=busy;}
}
async function runRetry(d){
  if(busy)return;busy=true;$("start").disabled=true;for(const r of ui.values())if(r.retry)r.retry.disabled=true;
  try{$("progress").textContent=`重新读取：${d.title}`;await runOne(d,true);$("progress").textContent="重新读取结束。";}
  finally{busy=false;$("start").disabled=false;for(const r of ui.values())if(r.retry)r.retry.disabled=false;}
}
$("start").addEventListener("click",async()=>{
  if(busy)return;busy=true;$("start").disabled=true;for(const r of ui.values()){if(r.retry)r.retry.disabled=true;}
  const jobs=defs.filter(d=>d.key!=="created");
  try{
    for(let i=0;i<jobs.length;i++){$("progress").textContent=`${i+1}/${jobs.length} · ${jobs[i].title}`;await runOne(jobs[i]);}
    $("progress").textContent="网页检测结束；未知项请人工核实。";
  }finally{busy=false;$("start").disabled=false;for(const r of ui.values()){if(r.retry)r.retry.disabled=false;}}
});
