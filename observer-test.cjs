const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {parseGeminiStatus}=require('./rpc.js');
const source=fs.readFileSync('gemini-observer.js','utf8');
const uuid='12345678-1234-1234-1234-123456789abc';
const target='https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=otAQ7b';
const other='https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=other';
function rpc(code){const data=Array(15).fill(null);data[0]=9;data[1]=[false,null,false];data[14]=code;return JSON.stringify([['wrb.fr','otAQ7b',JSON.stringify(data),null,null,null,'generic']]);}
function setup({url='https://gemini.google.com/app?authuser=0',body=rpc(1033),authorize=true}={}){
  let cloned=0, calls=0;
  class XHR extends EventTarget {
    open(method,url){this.responseURL=new URL(url,'https://gemini.google.com').href;}
    send(){this.status=200;this.responseType='';this.responseText=body;this.dispatchEvent(new Event('loadend'));}
  }
  const origOpen=XHR.prototype.open,origSend=XHR.prototype.send;
  let lastPromise;
  const originalFetch=function(input){calls++;const url=typeof input==='string'?input:input.url;const res=new Response(body);Object.defineProperty(res,'url',{value:new URL(url,'https://gemini.google.com').href});const clone=res.clone.bind(res);res.clone=()=>{cloned++;return clone();};lastPromise=Promise.resolve(res);return lastPromise;};
  const win=Object.assign(new EventTarget(),{fetch:originalFetch,XMLHttpRequest:XHR});
  vm.runInNewContext(source,{window:win,location:new URL(url),URL,TextDecoder,Event,setTimeout:()=>1,clearTimeout:()=>{},console});
  const signal=detail=>{const ev=new Event('gac:observer-control:v1');Object.defineProperty(ev,'detail',{value:JSON.stringify(detail)});win.dispatchEvent(ev);};
  if(authorize)signal({nonce:uuid,slot:'0'});
  return {win,XHR,originalFetch,origOpen,origSend,signal,get lastPromise(){return lastPromise;},get cloned(){return cloned;},get calls(){return calls;},snap:(finish=false)=>win.__googleAccountCheckRpcV1?.(uuid,finish)};
}
const sleep=()=>new Promise(r=>setTimeout(r,25));
const tests=[
['Fetch 1033: original response and promise preserved',async()=>{const x=setup();const p=x.win.fetch(target);assert.equal(p,x.lastPromise);assert.equal(await (await p).text(),rpc(1033));await sleep();assert.deepEqual(Array.from(x.snap().codes),[1033]);assert.equal(x.cloned,1);assert.equal(x.calls,1);x.snap(true);assert.equal(x.win.fetch,x.originalFetch);assert.equal(x.XHR.prototype.open,x.origOpen);assert.equal(x.XHR.prototype.send,x.origSend);}],
['Fetch null is a valid code',async()=>{const x=setup({body:rpc(null)});await x.win.fetch(target);await sleep();assert.deepEqual(Array.from(x.snap().codes),[null]);}],
['XHR 1033',async()=>{const x=setup();const q=new x.XHR();q.open('POST',target);q.send('not examined');assert.deepEqual(Array.from(x.snap().codes),[1033]);assert.equal(x.snap().pending,0);}],
['Unrelated requests are not cloned',async()=>{const x=setup();await x.win.fetch(other);await x.win.fetch('https://example.com/batchexecute?rpcids=otAQ7b');await sleep();assert.equal(x.cloned,0);assert.equal(x.snap().seen,0);}],
['Ordinary tab: no response clone without authorization; restore hooks on denial',async()=>{const x=setup({authorize:false});await x.win.fetch(target);await sleep();assert.equal(x.cloned,0);assert.equal(x.snap(),null);x.signal({deny:true});assert.equal(x.win.fetch,x.originalFetch);assert.equal(x.XHR.prototype.open,x.origOpen);}],
['No URL marker needed on redirected document',async()=>{const x=setup({url:'https://gemini.google.com/app'});await x.win.fetch(target);await sleep();assert.deepEqual(Array.from(x.snap().codes),[1033]);}],
['Response received before authorization: no cloning until authorized',async()=>{const x=setup({authorize:false});await x.win.fetch(target);await sleep();assert.equal(x.cloned,0);x.signal({nonce:uuid,slot:'0'});await sleep();assert.deepEqual(Array.from(x.snap().codes),[1033]);}],
['Other account request rejected',async()=>{const x=setup();await x.win.fetch(target+'&authuser=1');await sleep();assert.equal(x.cloned,0);assert.equal(x.snap().codes.length,0);}],
['Other account page rejected',async()=>{const x=setup({url:'https://gemini.google.com/u/1/app'});await x.win.fetch(target);await sleep();assert.equal(x.cloned,0);assert.equal(x.snap().active,false);}],
['Target missing: batch count but no target capture',async()=>{const x=setup();await x.win.fetch(other);await sleep();assert.equal(x.snap().batch,1);assert.equal(x.snap().seen,0);assert.equal(x.cloned,0);}],
['Malformed payload does not become normal',async()=>{const x=setup({body:'not JSON'});await x.win.fetch(target);await sleep();assert.equal(x.snap().codes.length,0);assert.equal(x.snap().invalid,1);}],
['Conflicting responses are detected',async()=>{const x=setup({body:rpc(1033)+'\n'+rpc(null)});await x.win.fetch(target);await sleep();assert.equal(x.snap().codes.length,0);assert.equal(x.snap().invalid,1);}],
['Nonce prevents stale results',async()=>{const x=setup();await x.win.fetch(target);await sleep();assert.equal(x.win.__googleAccountCheckRpcV1('stale'),null);}],
['Stops observing after finish',async()=>{const x=setup();x.snap(true);await x.win.fetch(target);await sleep();assert.equal(x.cloned,0);assert.equal(x.snap().active,false);}],
['Unknown numeric code retained',async()=>{const x=setup({body:rpc(9999)});await x.win.fetch(target);await sleep();assert.deepEqual(Array.from(x.snap().codes),[9999]);}],
];
(async()=>{let fails=0;for(const [name,test] of tests){try{await test();console.log('PASS',name);}catch(e){fails++;console.error('FAIL',name,e);}}console.log(`${tests.length-fails}/${tests.length} observer tests passed`);if(fails)process.exitCode=1;})();
