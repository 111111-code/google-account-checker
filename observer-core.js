/* Runs only in the explicit diagnostic document, before page scripts.
 * Passive observer: forwards original requests unchanged, reads only the response
 * to same-origin batchexecute calls explicitly containing otAQ7b. No storage,
 * network requests of its own, headers, cookies, request bodies or tokens. */
const diagnosticURL = new URL(location.href);
const nonce = diagnosticURL.searchParams.get('gac_diag');
const slot = diagnosticURL.searchParams.get('authuser');
if (diagnosticURL.origin !== 'https://gemini.google.com' ||
    !/^[0-9a-f-]{36}$/i.test(nonce || '') || !/^\d{1,3}$/.test(slot || '') ||
    !/^\/(?:u\/\d+\/)?(?:app\/?|)$/.test(diagnosticURL.pathname)) return;
const key = '__googleAccountCheckRpcV12';
const codes = new Set();
let active = true, seen = 0, invalid = 0, deadline, pending = 0;
const maxBytes = 2 * 1024 * 1024;
const originalFetch = window.fetch;
const xhr = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
const originalOpen = xhr && xhr.open, originalSend = xhr && xhr.send;
const xhrURLs = new WeakMap();
function matches(input) {
  try {
    const raw = typeof input === 'string' || input instanceof URL ? input : input && input.url;
    if (!raw) return false;
    const u = new URL(raw, location.href);
    const slots=[u.searchParams.get('authuser'),u.pathname.match(/\/u\/(\d+)(?:\/|$)/)?.[1]];
    if(slots.some(n=>n&&/^\d+$/.test(n)&&n!==slot))return false;
    return u.origin === diagnosticURL.origin && /\/batchexecute$/.test(u.pathname) &&
      u.searchParams.getAll('rpcids').some(v => v.split(',').includes('otAQ7b'));
  } catch (_) {return false;}
}
function consume(body) {
  if (!active) return;
  try {
    const result = parseGeminiStatus(body);
    if (Object.prototype.hasOwnProperty.call(result, 'code')) {
      if (codes.size < 2) codes.add(result.code);
    } else invalid++;
  } catch (_) {invalid++;}
}
async function readBody(response) {
  // Bound memory; cancel only the cloned reader, never the page's original response.
  const copy = response.clone();
  if (!copy.body || !copy.body.getReader) return copy.text();
  const reader = copy.body.getReader(), decoder = new TextDecoder();
  let count = 0, text = '';
  try {
    while (active) {
      const {done,value} = await reader.read();
      if (done) return text + decoder.decode();
      count += value.byteLength;
      if (count > maxBytes) throw new Error('response too large');
      text += decoder.decode(value, {stream:true});
    }
    throw new Error('observation finished');
  } finally {try {reader.cancel().catch(()=>{});} catch (_) {}}
}
function observedFetch(...args) {
  const watch = active && matches(args[0]);
  const promise = Reflect.apply(originalFetch,this,args);
  if (watch) {
    seen++; pending++;
    // Return exactly the original promise, not a chained replacement.
    promise.then(async response => {
      try {
        if (!active || !response.ok || (response.url && !matches(response.url))) {if(active)invalid++;return;}
        consume(await readBody(response));
      } catch (_) {if(active)invalid++;}
      finally {pending--;}
    },()=>{pending--;if(active)invalid++;}).catch(()=>{});
  }
  return promise;
}
function observedOpen(...args) {
  const ret=Reflect.apply(originalOpen,this,args);
  if(active) xhrURLs.set(this,matches(args[1]));
  return ret;
}
function observedSend(...args) {
  if(active && xhrURLs.get(this)) {
    seen++;pending++;
    this.addEventListener('loadend',function(){
      pending--;
      if(!active)return;
      try {
        if(this.status<200 || this.status>=300 || (this.responseURL && !matches(this.responseURL))) {invalid++;return;}
        if(!this.responseType || this.responseType==='text') consume(this.responseText);
        else if(this.responseType==='json') consume(JSON.stringify(this.response));
        else if(this.responseType==='arraybuffer' && this.response && this.response.byteLength<=maxBytes) consume(new TextDecoder().decode(this.response));
        else invalid++;
      }catch(_){invalid++;}
    },{once:true});
  }
  return Reflect.apply(originalSend,this,args);
}
function stop() {
  active=false;clearTimeout(deadline);
  try{if(window.fetch===observedFetch)window.fetch=originalFetch;}catch(_){}
  try{if(xhr&&xhr.open===observedOpen)xhr.open=originalOpen;}catch(_){}
  try{if(xhr&&xhr.send===observedSend)xhr.send=originalSend;}catch(_){}
}
// Only the small parsed summary is exposed to the extension, not the response body.
Object.defineProperty(window,key,{value: (expected, finish=false) => {
  if(expected!==nonce)return null;
  if(finish)stop();
  return {nonce,slot,active,seen,invalid,pending,codes:[...codes]};
},configurable:true});
try {
  if(typeof originalFetch==='function')window.fetch=observedFetch;
  if(xhr&&typeof originalOpen==='function'&&typeof originalSend==='function'){
    xhr.open=observedOpen;xhr.send=observedSend;
  }
}catch(_){stop();}
if(active)deadline=setTimeout(stop,30000);
