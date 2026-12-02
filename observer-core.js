/* MAIN world, document_start. Early passive hooks cover redirects without relying
 * on URL markers. On ordinary tabs no body is cloned or read; the hooks promptly
 * restore themselves. Only the isolated bridge's per-tab authorization activates
 * response inspection. No request is sent, blocked, modified or replayed. */
const key='__googleAccountCheckRpcV1';
const control='gac:observer-control:v1';
const origin='https://gemini.google.com';
if(location.origin!==origin || typeof window[key]==='function')return;
const codes=new Set(), early=[];
const maxBytes=2*1024*1024, maxEarly=12;
let nonce=null, slot=null, active=true, authorized=false, batch=0, seen=0,
    invalid=0, pending=0, parsed=0, missed=0, reason='', deadline;
const originalFetch=window.fetch;
const xhr=window.XMLHttpRequest&&window.XMLHttpRequest.prototype;
const originalOpen=xhr&&xhr.open, originalSend=xhr&&xhr.send;
const xhrURLs=new WeakMap();
function classify(input){
  try{
    const raw=typeof input==='string'||input instanceof URL?input:input&&input.url;
    if(!raw)return null;
    const u=new URL(raw,location.href);
    if(u.origin!==origin||!/(?:^|\/)batchexecute\/?$/.test(u.pathname))return null;
    return {target:u.searchParams.getAll('rpcids').some(v=>v.split(',').map(x=>x.trim()).includes('otAQ7b')),
      slots:[u.searchParams.get('authuser'),u.pathname.match(/\/u\/(\d+)(?:\/|$)/)?.[1]].filter(n=>n&&/^\d+$/.test(n))};
  }catch(_){return null;}
}
function mismatch(slots){return slots.some(n=>n!==slot);}
function pageMismatch(){
  const u=new URL(location.href);
  return [u.searchParams.get('authuser'),u.pathname.match(/\/u\/(\d+)(?:\/|$)/)?.[1]].some(n=>n&&/^\d+$/.test(n)&&n!==slot);
}
function consume(body){
  if(!active||!authorized)return;
  try{
    const result=parseGeminiStatus(body);
    if(Object.prototype.hasOwnProperty.call(result,'code')){
      parsed++;if(codes.size<2)codes.add(result.code);
    }else{invalid++;reason=result.note||'响应解析失败';}
  }catch(_){invalid++;reason='响应解析失败';}
}
async function readBody(response){
  // Do not alter the original response stream. Read at most 2 MB of the clone.
  if(response.bodyUsed){missed++;throw new Error('页面已先读取响应');}
  const copy=response.clone();
  if(!copy.body||!copy.body.getReader){const text=await copy.text();if(text.length>maxBytes)throw new Error('响应超过 2 MB');return text;}
  const reader=copy.body.getReader(),decoder=new TextDecoder();
  let count=0,text='';
  try{
    while(active&&authorized){
      const {done,value}=await reader.read();
      if(done)return text+decoder.decode();
      count+=value.byteLength;if(count>maxBytes)throw new Error('响应超过 2 MB');
      text+=decoder.decode(value,{stream:true});
    }
    throw new Error('检测已结束');
  }finally{try{reader.cancel().catch(()=>{});}catch(_){}}
}
function deliver(meta,read,done=()=>{}){
  // Store at most a few deferred readers before authorization; no cloning or
  // reading response bodies until the dedicated tab is authorized.
  if(!active){done();return;}
  if(!authorized){if(early.length<maxEarly)early.push({meta,read,done});else{missed++;done();}return;}
  if(mismatch(meta.slots)||pageMismatch()){invalid++;reason='账号序号不一致';done();return;}
  try{const result=read();if(result&&typeof result.then==='function')result.then(done,done);else done();}catch(_){invalid++;reason='无法读取响应';done();}
}
function destinationOK(url){if(!url)return true;const dest=classify(url);return !!dest&&!mismatch(dest.slots);}
function observeFetchResult(meta,promise){
  promise.then(response=>{
    deliver(meta,async()=>{
      try{
        if(!active||!authorized)return;
        if(!response.ok||!destinationOK(response.url))throw Error('HTTP 异常或响应地址不匹配');
        consume(await readBody(response));
      }catch(e){if(active){invalid++;reason=String(e.message||'响应读取失败').slice(0,100);}}
    },()=>{pending--;});
  },()=>{pending--;if(active){invalid++;reason='目标请求失败';}}).catch(()=>{});
}
function observedFetch(...args){
  const meta=active?classify(args[0]):null;
  const promise=Reflect.apply(originalFetch,this,args);
  if(meta){batch++;if(meta.target){seen++;pending++;observeFetchResult(meta,promise);}}
  return promise;
}
function observedOpen(...args){
  const ret=Reflect.apply(originalOpen,this,args);
  if(active)xhrURLs.set(this,classify(args[1]));
  return ret;
}
function observedSend(...args){
  const meta=active?xhrURLs.get(this):null;
  if(meta){batch++;if(meta.target){seen++;pending++;this.addEventListener('loadend',function(){
    const request=this;
    deliver(meta,()=>{
      try{
        if(request.status<200||request.status>=300||!destinationOK(request.responseURL))throw Error('HTTP 异常或响应地址不匹配');
        if(!request.responseType||request.responseType==='text')consume(request.responseText);
        else if(request.responseType==='json')consume(JSON.stringify(request.response));
        else if(request.responseType==='arraybuffer'&&request.response&&request.response.byteLength<=maxBytes)consume(new TextDecoder().decode(request.response));
        else throw Error('不支持的响应类型');
      }catch(e){invalid++;reason=String(e.message||'响应读取失败').slice(0,100);}
    },()=>{pending--;});
  },{once:true});}}
  return Reflect.apply(originalSend,this,args);
}
function stop(){
  active=false;clearTimeout(deadline);for(const item of early.splice(0))item.done();
  window.removeEventListener(control,authorize);
  try{if(window.fetch===observedFetch)window.fetch=originalFetch;}catch(_){}
  try{if(xhr&&xhr.open===observedOpen)xhr.open=originalOpen;}catch(_){}
  try{if(xhr&&xhr.send===observedSend)xhr.send=originalSend;}catch(_){}
}
function authorize(e){
  if(!active)return;
  let v;try{v=JSON.parse(e.detail);}catch(_){return;}
  if(v?.deny){if(!authorized)stop();return;}
  if(authorized)return;
  if(!/^[0-9a-f-]{36}$/i.test(v?.nonce||'')||!/^\d{1,3}$/.test(v?.slot||''))return;
  nonce=v.nonce;slot=v.slot;authorized=true;
  if(pageMismatch()){reason='账号序号不一致';stop();return;}
  clearTimeout(deadline);deadline=setTimeout(stop,65000);
  for(const item of early.splice(0))deliver(item.meta,item.read,item.done);
}
Object.defineProperty(window,key,{value:(expected,finish=false)=>{
  if(!authorized||expected!==nonce)return null;
  if(finish)stop();
  return {nonce,slot,active,batch,seen,invalid,pending,parsed,missed,reason,codes:[...codes]};
},configurable:true});
try{
  if(typeof originalFetch==='function')window.fetch=observedFetch;
  if(xhr&&typeof originalOpen==='function'&&typeof originalSend==='function'){xhr.open=observedOpen;xhr.send=observedSend;}
  window.addEventListener(control,authorize);
  deadline=setTimeout(stop,5500);
  window.dispatchEvent(new Event('gac:observer-ready:v1'));
}catch(_){stop();}
