const assert=require('node:assert/strict');
const {inspectPage}=require('./inspect.js');
const {extractCreatedOn}=require('./takeout.js');
const {parseGeminiStatus}=require('./rpc.js');
function inspect(kind,url,text,slot='0'){
  global.location=new URL(url);global.document={body:{innerText:text}};
  return inspectPage(kind,slot);
}
const terms='https://policies.google.com/terms?authuser=0';
const sec='https://myaccount.google.com/security?authuser=0';
const pay='https://payments.google.com/gp/w/home/settings?authuser=0';
const age='https://myaccount.google.com/personal-info?authuser=0';
const verify='https://myaccount.google.com/age-verification?authuser=0';
const gem='https://gemini.google.com/app?authuser=0';
function mockElement(text='',attrs={},flags={}){
  return {innerText:text,getAttribute:k=>attrs[k]||null,getClientRects:()=>flags.hidden?[]:[{}],closest:s=>s.includes('[hidden]')?null:s.includes('model-response')?(flags.chat?{}:null):flags.composer?{}:null,matches:()=>!!flags.disabled};
}
function geminiUI({alerts=[],controls=[],composers=[],url=gem}={}){
  global.location=new URL(url);global.getComputedStyle=()=>({visibility:'visible'});
  global.document={querySelectorAll:s=>s.startsWith('a[href')?controls:s.startsWith('h1,')?alerts:composers};
  return inspectPage('gemini','0');
}
function rpc(code, id='otAQ7b', count=15){const data=Array(count).fill(null);data[0]=9;data[1]=[false,null,false];if(count>=15)data[14]=code;return JSON.stringify([['wrb.fr',id,JSON.stringify(data),null,null,null,'generic']]);}
const tests=[
['region inline',()=>assert.equal(inspect('region',terms,'Google Terms of Service\nCountry version: United States\nWhat is covered').value,'United States')],
['region multiline',()=>assert.equal(inspect('region',terms,'Google Terms of Service\nCountry version:\nIreland').value,'Ireland')],
['region Chinese',()=>assert.equal(inspect('region',terms,'Google 服务条款\n国家/地区版本：美国').value,'美国')],
['signed out',()=>assert.equal(inspect('region',terms,'Sign in\nCountry version: United States').state,'unknown')],
['ambiguous region',()=>assert.equal(inspect('region',terms,'Country version: United States\nCountry version: Ireland').state,'unknown')],
['mismatched account',()=>assert.equal(inspect('region',terms,'Country version: United States','1').state,'unknown')],
['mismatched path',()=>assert.equal(inspect('twofa','https://myaccount.google.com/u/1/security?authuser=0','2-Step Verification\nOn').state,'unknown')],
['auth challenge',()=>assert.equal(inspect('twofa',sec,'Verify it’s you\n2-Step Verification\nOn').state,'unknown')],
['2FA on',()=>assert.equal(inspect('twofa',sec,'How you sign in to Google\n2-Step Verification\nOn since May 20, 2020').value,'已开启')],
['2FA off',()=>assert.equal(inspect('twofa',sec,'2-Step Verification is off').value,'未开启')],
['2FA conflict',()=>assert.equal(inspect('twofa',sec,'2-Step Verification\nOn\n2-Step Verification\nOff').state,'unknown')],
['2FA unknown',()=>assert.equal(inspect('twofa',sec,'2-Step Verification\nManage your security').state,'unknown')],
['payment country',()=>assert.equal(inspect('payment',pay,'Payments profile\nCountry/Region\nUnited States (US)\nEdit').value,'United States')],
['payment missing',()=>assert.equal(inspect('payment',pay,"You don't have a payments profile").value,'页面提示无支付资料')],
['payment ambiguous',()=>assert.equal(inspect('payment',pay,'Country/Region\nIreland\nCountry/Region\nJapan').state,'unknown')],
['payment address not country',()=>assert.equal(inspect('payment',pay,'Address\nJapan').state,'unknown')],
['birthday adult',()=>assert.equal(inspect('age',age,'Birthday\nJanuary 3, 1999').value,'已满 18 岁')],
['birthday child',()=>assert.equal(inspect('age',age,`Birthday\n${new Date().getFullYear()-10}-01-03`).value,'未满 18 岁')],
['birthday Chinese',()=>assert.equal(inspect('age',age,'生日\n1999年1月3日').value,'已满 18 岁')],
['birthday invalid',()=>assert.equal(inspect('age',age,'Birthday\nFebruary 30, 1999').state,'unknown')],
['birthday ambiguous date',()=>assert.equal(inspect('age',age,'Birthday\n03/04/1999').state,'unknown')],
['Takeout date',()=>assert.equal(extractCreatedOn('<table><tr><td>Created on:</td><td>2012-03-04 05:06:07 UTC</td></tr></table>'),'2012-03-04 05:06:07 UTC')],
['Takeout Chinese',()=>assert.equal(extractCreatedOn('创建日期：2012年3月4日'),'2012年3月4日')],
['Takeout conflicting',()=>assert.equal(extractCreatedOn('Created on: 2012-03-04 Created on: 2013-03-04'),null)],
['Takeout ignores script',()=>assert.equal(extractCreatedOn('<script>Created on: 2012-03-04</script>'),null)],
['Age verification confirmed Chinese',()=>assert.equal(inspect('ageVerification',verify,'已验证您的年龄\n您此前已验证过年龄。感谢您确认自己已达到可使用某些 Google 服务的年龄。').value,'年龄认证已通过')],
['Age verification confirmed English',()=>assert.equal(inspect('ageVerification',verify,"You've already verified your age.").state,'pass')],
['Age verification requested',()=>assert.equal(inspect('ageVerification',verify,'Verify your age\nChoose a method').value,'页面要求年龄认证')],
['Age verification failed',()=>assert.equal(inspect('ageVerification',verify,"Couldn't verify your age").value,'年龄认证失败 / 未通过')],
['Age verification pending',()=>assert.equal(inspect('ageVerification',verify,'Your verification is pending').value,'年龄认证审核中')],
['Age verification conflict',()=>assert.equal(inspect('ageVerification',verify,'Your age is verified\nAge verification failed').state,'unknown')],
['Age verification instructions not confirmation',()=>assert.equal(inspect('ageVerification',verify,'If your age is verified, you can access some features.').state,'unknown')],
['Age verification different page',()=>assert.equal(inspect('ageVerification',age,'已验证您的年龄').state,'unknown')],
['Age verification wrong account',()=>assert.equal(inspect('ageVerification',verify,'已验证您的年龄','1').state,'unknown')],
['Age verification redirect',()=>assert.equal(inspect('ageVerification','https://accounts.google.com/v3/signin/challenge','Your age is verified').state,'unknown')],
['Gemini Chinese error',()=>assert.equal(geminiUI({alerts:[mockElement('出了点问题\n请稍后再试。')]}).value,'访问异常 / 请稍后再试')],
['Gemini English error',()=>assert.equal(geminiUI({alerts:[mockElement('Something went wrong')]}).state,'attention')],
['Gemini loaded composer',()=>assert.equal(geminiUI({composers:[mockElement('',{'aria-label':'Enter a prompt here'})]}).value,'聊天输入框已加载')],
['Gemini hidden composer',()=>assert.equal(geminiUI({composers:[mockElement('',{'aria-label':'Enter a prompt here'},{hidden:true})]}).state,'unknown')],
['Gemini disabled composer',()=>assert.equal(geminiUI({composers:[mockElement('',{'aria-label':'Enter a prompt here'},{disabled:true})]}).state,'unknown')],
['Gemini conversation text ignored',()=>assert.equal(geminiUI({alerts:[mockElement('Something went wrong',{}, {chat:true})]}).state,'unknown')],
['Gemini logged out',()=>assert.equal(geminiUI({controls:[mockElement('Sign in')],composers:[mockElement('',{'aria-label':'Enter a prompt here'})]}).state,'unknown')],
['Gemini unknown page',()=>assert.equal(geminiUI({url:'https://gemini.google.com/settings'}).state,'unknown')],
['Gemini wrong account',()=>assert.equal(geminiUI({url:'https://gemini.google.com/u/1/app?authuser=1'}).state,'unknown')],
['RPC 1033',()=>assert.equal(parseGeminiStatus(rpc(1033)).value,'1033 / ACCOUNT_UNTRUSTED')],
['RPC null',()=>assert.equal(parseGeminiStatus(rpc(null)).value,'null / AVAILABLE（参考）')],
['RPC 1000',()=>assert.equal(parseGeminiStatus(rpc(1000)).value,'1000 / AVAILABLE')],
['RPC unknown code',()=>assert.equal(parseGeminiStatus(rpc(9999)).state,'unknown')],
['RPC missing status',()=>assert.equal(parseGeminiStatus(rpc(null,'otAQ7b',14)).state,'unknown')],
['RPC other method',()=>assert.equal(parseGeminiStatus(rpc(1033,'other')).state,'unknown')],
['RPC malformed',()=>assert.equal(parseGeminiStatus(rpc(1033).slice(0,-1)).state,'unknown')],
['RPC conflicting',()=>assert.equal(parseGeminiStatus(rpc(1033)+'\n'+rpc(null)).state,'unknown')],
['RPC framing',()=>assert.equal(parseGeminiStatus(")]}'\n\n"+rpc(1033).length+'\n'+rpc(1033)+'\n27\n[["e",4,null,null,430]]').value,'1033 / ACCOUNT_UNTRUSTED')],
['RPC split XSSI prefix',()=>assert.equal(parseGeminiStatus(")\n]\n} '\n\n"+rpc(1033)).value,'1033 / ACCOUNT_UNTRUSTED')],
['RPC rejects headers',()=>assert.equal(parseGeminiStatus('Cookie: example\n'+rpc(1033)).state,'unknown')]

];
let fails=0; for(const [name,test] of tests){try{test();console.log('PASS',name);}catch(e){fails++;console.error('FAIL',name,e.message);}}
console.log(`${tests.length-fails}/${tests.length} passed`);if(fails)process.exitCode=1;
