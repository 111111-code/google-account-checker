/* Integration tests using mocked extension APIs and DOM. No Google network. */
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {describeGeminiStatus}=require('./rpc.js');
const source=fs.readFileSync('dashboard.js','utf8');
function element(tag='div'){
  return {tag,children:[],dataset:{},textContent:'',handlers:{},append(...items){this.children.push(...items);},setAttribute(){},addEventListener(type,fn){this.handlers[type]=fn;}};
}
function setup(code){
  const els=new Map(),tabs=new Map();let listener,id=0,grant,blocked=false,order=[];
  const document={getElementById(k){if(!els.has(k))els.set(k,element());return els.get(k);},createElement:element};
  const chrome={runtime:{onMessage:{addListener(fn){listener=fn;}}},tabs:{
    async getCurrent(){return{id:100};},async create(opts){const t={id:++id,url:opts.url,windowId:1,status:'complete'};tabs.set(id,t);return t;},async get(n){return tabs.get(n);},async query(){return[{id:100}];},async update(n,opts){if(opts.url){order.push('navigate');tabs.get(n).url=opts.url;listener({type:'gac:authorize:v1'},{tab:{id:n+999},frameId:0,url:opts.url},()=>{blocked=true;});listener({type:'gac:authorize:v1'},{tab:{id:n},frameId:0,url:opts.url,documentId:'test-doc'},r=>{grant=r;});order.push('authorize');assert.ok(grant);}}},
    scripting:{async executeScript(opts){if(opts.world==='MAIN')return[{result:{nonce:opts.args[0],slot:'0',active:!opts.args[1],batch:1,seen:1,parsed:1,invalid:0,pending:0,missed:0,reason:'',codes:[code]}}];return[{result:{state:'read',value:'mock result',note:'mock'}}];}}};
  let now=0; const context=vm.createContext({document,chrome,location:{search:'?slot=0&gmail=1'},URL,URLSearchParams,crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789abc'},Date:{now:()=>{now+=500;return now;}},setTimeout:fn=>{queueMicrotask(fn);return 1;},clearTimeout(){},describeGeminiStatus,inspectPage(){},extractCreatedOn(){}});
  vm.runInContext(source,context);
  function find(el,pred){return pred(el)?el:el.children.map(e=>find(e,pred)).find(Boolean);}
  return {async run(){await els.get('start').handlers.click();const panel=find(els.get('results'),e=>e.className==='rpc-panel');return {panel,value:panel.children[2].textContent,stats:panel.children[4].textContent,grant,blocked,order};}};
}
(async()=>{
  for(const code of [null,1033]){const r=await setup(code).run();assert.equal(r.value,describeGeminiStatus(code).value);assert.ok(r.stats.includes('data[14] = '+String(code)));assert.equal(r.blocked,false);assert.ok(r.grant.nonce);assert.deepEqual(r.order,['navigate','authorize']);assert.ok(!r.panel.children.some(e=>e.tag==='textarea'));console.log('PASS dashboard mock automatic state and tab authorization:',code);}
  const bridge=fs.readFileSync('gemini-bridge.js','utf8');
  for(const grant of [{nonce:'12345678-1234-1234-1234-123456789abc',slot:'0'},undefined]){
    const win=new EventTarget(),received=[];class CE extends Event{constructor(name,opts){super(name);this.detail=opts.detail;}}
    win.addEventListener('gac:observer-control:v1',e=>received.push(JSON.parse(e.detail)));
    vm.runInNewContext(bridge,{window:win,CustomEvent:CE,chrome:{runtime:{sendMessage:()=>Promise.resolve(grant)}},setTimeout:()=>1,clearTimeout(){}});
    await new Promise(r=>setImmediate(r));assert.deepEqual(received,[grant||{deny:true}]);console.log('PASS bridge decision:',grant?'authorized':'denied');
  }
  console.log('4/4 mocked integration tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
