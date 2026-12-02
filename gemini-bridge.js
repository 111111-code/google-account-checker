/* Isolated-world bridge. Only an active dashboard can authorize this tab.
 * No response contents, account details, or authentication data cross this bridge. */
(()=>{
  'use strict';
  const event='gac:observer-control:v1';
  const publish=(data)=>window.dispatchEvent(new CustomEvent(event,{detail:JSON.stringify(data)}));
  let grant=null, settled=false;
  const ready=()=>{if(settled)publish(grant||{deny:true});};
  window.addEventListener('gac:observer-ready:v1',ready);
  const timer=setTimeout(()=>{if(!settled){settled=true;publish({deny:true});}},5000);
  chrome.runtime.sendMessage({type:'gac:authorize:v1'}).then(r=>{
    if(settled)return;
    grant=r&&typeof r.nonce==='string'&&typeof r.slot==='string'?{nonce:r.nonce,slot:r.slot}:null;
    settled=true;clearTimeout(timer);ready();
  }).catch(()=>{if(!settled){settled=true;clearTimeout(timer);ready();}});
  // Both worlds may start in either order. Re-send the decision when MAIN announces readiness.
  setTimeout(()=>window.removeEventListener('gac:observer-ready:v1',ready),6500);
})();
