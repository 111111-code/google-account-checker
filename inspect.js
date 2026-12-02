/* Self-contained function for chrome.scripting.executeScript. No clicks, requests, storage or writes. */
function inspectPage(kind, expectedSlot) {
  const origins = {region:"https://policies.google.com", twofa:"https://myaccount.google.com", age:"https://myaccount.google.com", payment:"https://payments.google.com", ageVerification:"https://myaccount.google.com", gemini:"https://gemini.google.com"};
  const result = (state, value, note="") => ({state, value, note});
  const unknown = (note) => result("unknown", "未识别 / 需核实", note);
  if (location.origin !== origins[kind]) return unknown("页面已跳转，请手动核实登录状态。");
  const url = new URL(location.href);
  const slots = [url.searchParams.get("authuser"), url.pathname.match(/\/u\/(\d+)(?:\/|$)/)?.[1]];
  if (slots.some(slot => slot && /^\d+$/.test(slot) && slot !== String(expectedSlot))) return unknown("页面账号序号与目标不符，请检查头像。");
  // Gemini: inspect only UI controls, headings and visible alerts, never read conversation bodies or send a prompt.
  if (kind === "gemini") {
    if (!/^\/(?:u\/\d+\/)?(?:app(?:\/.*)?|)$/.test(url.pathname)) return unknown("未进入 Gemini 聊天页面，请核对账号及页面。");
    function visible(el) {
      if (!el || el.closest?.('[hidden],[aria-hidden="true"],[inert]')) return false;
      return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
    }
    const controls = Array.from(document.querySelectorAll('a[href*="accounts.google.com/ServiceLogin"],a[href*="accounts.google.com/v3/signin"],button,[role="button"]')).filter(visible);
    const hasSignIn = controls.some(el => /^(sign in|log in|登录|登入|立即登录|立即登入)$/i.test((el.getAttribute("aria-label") || el.innerText || "").trim()));
    const alerts = Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="alertdialog"],[role="dialog"],mat-dialog-container,.error-container,.error-message')).filter(visible).filter(el => !el.closest('model-response,user-query,chat-history,[data-message-id],.conversation-container,.conversation-turn'));
    const text = alerts.map(el => (el.innerText || "").trim().slice(0, 900)).join("\n");
    if (/verify it.s you|confirm your identity|验证您的身份|确认是您本人|驗證您的身分/i.test(text)) return unknown("Google 要求验证身份。请手动完成，不自动输入密码或验证码。");
    if (/verify your age|验证您的年龄|验证你的年龄|驗證您的年齡/i.test(text)) return result("attention","页面要求年龄认证","仅表示 Gemini 页面出现认证要求；以官方年龄认证页为准。");
    if (/not available in your (?:country|region|location)|isn.t available in your (?:country|region|location)|所在(?:国家|地区).{0,12}(?:不可用|不支持|无法使用)|(?:所在|這個|此)地區.{0,12}(?:無法使用|不支援)/i.test(text)) return result("attention","页面提示地区不可用","仅依据页面提示，不能判断实际账号关联地区。");
    if (/^(?:something went wrong|出了点问题|出了一点问题|发生错误|發生錯誤|出了點問題)[.!。！]?$/im.test(text) || /(?:something went wrong|出了点问题|出了點問題)[\s\S]{0,160}(?:try again|请稍后再试|請稍後再試)/i.test(text)) return result("attention","访问异常 / 请稍后再试","Gemini 显示通用错误，不能仅凭网页推断内部状态码。内部状态码在下方独立自动检测。");
    if (/can.t access (?:this service|gemini)|(?:无法|不能)访问(?:此服务|Gemini)|無法存取(?:這項服務|Gemini)|you don.t have access to gemini/i.test(text)) return result("attention","页面提示无法访问","具体资格或限制原因需官方核实。");
    if (hasSignIn) return unknown("页面可能尚未登录，请先在官方页面确认账号。");
    const composers = Array.from(document.querySelectorAll('rich-textarea [contenteditable="true"],.ql-editor[contenteditable="true"],[contenteditable="true"][role="textbox"],textarea[aria-label],textarea[placeholder]')).filter(visible);
    const composer = composers.some(el => !el.matches('[aria-disabled="true"],:disabled') && (el.closest('rich-textarea,.input-area,.input-container,.text-input-field') || /(?:prompt|gemini|message|ask|chat|提问|提示|消息|问问|對話|訊息)/i.test((el.getAttribute('aria-label') || '')+' '+(el.getAttribute('placeholder') || '')+' '+(el.getAttribute('data-placeholder') || ''))));
    if (composer) return result("read","聊天输入框已加载","仅确认网页输入界面可用；未自动发送消息，不能保证实际生成成功。请核对当前账号头像。");
    return unknown("未检测到明确的访问提示或聊天输入框。请打开 Gemini 标签页人工确认。");
  }
  const lines = (document.body?.innerText || "").split(/\r?\n/).map(s => s.replace(/[\u00a0\t]+/g," ").trim()).filter(Boolean);
  if (!lines.length) return unknown("页面尚未加载。");
  const top = lines.slice(0, 24).join("\n");
  if (/verify it.s you|confirm your identity|enter your password|重新登录|验证您的身份|验证你的身份|确认是您本人|确认是你本人/i.test(top)) return unknown("Google 要求验证身份。请在官方标签页手动完成，不自动输入密码或验证码。");
  if (lines.slice(0,12).some(s => /^(sign in|log in|登录|登入)$/i.test(s))) return unknown("页面可能尚未登录，请先在官方页面确认账号。");
  const strip = s => s.replace(/^[\s:：]+/, "").replace(/\s*(?:Edit|修改|编辑)\s*$/i, "").trim();
  function nearby(label, count=2, source=lines) {
    const out=[];
    for(let i=0; i<source.length; i++) {
      const m=source[i].match(label);
      if(!m) continue;
      const tail=strip(source[i].slice(m[0].length));
      if(tail) out.push(tail);
      else for(let j=1; j<=count && i+j<source.length; j++) out.push(strip(source[i+j]));
    }
    return out.filter(Boolean);
  }
  function countryNames() {
    const names=new Map();
    for(const lang of ["en", "zh-CN", "zh-TW"]) {
      const dn=new Intl.DisplayNames([lang], {type:"region", fallback:"none"});
      for(let a=65;a<=90;a++) for(let b=65;b<=90;b++) {
        const code=String.fromCharCode(a,b), name=dn.of(code);
        if(name && name!==code && !/unknown region|未知地区/i.test(name)) names.set(name.toLocaleLowerCase(), name);
      }
    }
    for(const n of ["United States of America","USA","UK","South Korea","North Korea","Hong Kong","Taiwan","China","Macau","Czech Republic","Vietnam","Russia","中国香港","中国澳门","中国台湾","美利坚合众国","香港","台湾","澳门","英國","美國"]) names.set(n.toLowerCase(),n);
    return names;
  }
  function findCountry(candidates) {
    const names=countryNames(), hits=new Set();
    for(const s0 of candidates) {
      const s=strip(s0).replace(/\s*\([A-Z]{2}\)$/, "").trim();
      if(names.has(s.toLocaleLowerCase())) hits.add(s);
    }
    return hits.size===1 ? [...hits][0] : null;
  }
  if(kind==="ageVerification") {
    if(!/^\/(?:u\/\d+\/)?age-verification(?:\/|$)/.test(url.pathname)) return unknown("未进入年龄认证页面，请手动核实。" );
    const body = lines.slice(0, 45).join("\n").replace(/[’‘]/g,"'");
    const passed = /^(?:已验证您的年龄|已驗證您的年齡|您此前已验证过年龄|您先前已驗證過年齡|your age (?:is|has been) verified|you(?:'ve| have) already verified your age|you already verified your age|age (?:verification (?:is )?complete|verified successfully))(?=$|[.!。！])/im.test(body);
    const failed = /could(?:n't| not) verify your age|unable to verify your age|age verification failed|未能验证您的年龄|无法验证您的年龄|無法驗證您的年齡|年龄验证失败|年齡驗證失敗/i.test(body);
    const pending = /(?:age |your )?verification (?:is )?(?:pending|in progress|under review)|(?:年龄|年齡)(?:认证|验证|驗證)(?:正在|仍在)?(?:审核中|審核中|处理中|處理中)|正在(?:审核|審核|验证|驗證)您的年龄/i.test(body);
    if ([passed,failed,pending].filter(Boolean).length > 1) return unknown("页面出现冲突的认证提示，请手动核实。");
    if (failed) return result("attention","年龄认证失败 / 未通过","页面明确显示未能完成验证；请按 Google 官方指引处理。");
    if (pending) return result("attention","年龄认证审核中","等待 Google 审核结果。工具不提交任何认证材料。");
    if (passed) return result("pass","年龄认证已通过","依据 Google 官方页面的明确确认；不等于所有产品均已获得访问资格。");
    if (/^(?:verify your age|confirm your age|验证您的年龄|验证你的年龄|驗證您的年齡|确认您的年龄|確認您的年齡)[.。]?$/im.test(body)) return result("attention","页面要求年龄认证","请通过官方页面核实并提交真实资料；未自动操作。");
    return unknown("未发现明确认证结果；未提示认证不等于已认证。请打开官方页面手动确认。");
  }
  if(kind==="region") {
    // Avoid scanning the terms' definition of "country version" later on the page.
    if(!/^\/terms(?:\/|$)/.test(url.pathname)) return unknown("不是服务条款页面。");
    const value=findCountry(nearby(/^(?:Country version|国家\/地区版本|国家或地区版本|国家\/地区|国家版本|國家\/地區版本)\s*[:：]?/i,1,lines.slice(0,55)));
    return value?result("read",value,"服务条款页显示值；必须核对已登录的账号头像。未登录时此值可能只是访问地区。"):unknown("没有找到明确的 Country version 字段，或页面布局已变化。");
  }
  if(kind==="twofa") {
    if(!/^\/(?:u\/\d+\/)?(?:security|signinoptions)(?:\/|$)/.test(url.pathname)) return unknown("不是安全设置页面。");
    const c=nearby(/^(?:2[-\u2011 ]Step Verification|两步验证|两步认证|兩步驗證|兩步認證)\s*[:：]?/i,1);
    // Only interpret unambiguous status words near the named setting.
    const on=c.some(s=>/^(?:(?:is )?on(?:\s+since\b.*)?|enabled|已开启|已启用|已開啟|已啟用|开启时间.*|啟用時間.*)$/i.test(s));
    const off=c.some(s=>/^(?:(?:is )?off|disabled|not enabled|turn on(?: 2[-\u2011 ]step verification)?|未开启|未启用|未開啟|未啟用|已关闭|已關閉)$/i.test(s));
    if(on!==off) return result(on?"pass":"attention",on?"已开启":"未开启","依据安全设置中的明确状态；可打开官方页面复核。");
    return unknown("未看到明确的开启/关闭状态，或同时发现冲突提示。");
  }
  if(kind==="payment") {
    if(/(?:you (?:do not|don't) have (?:a|any) payments? profile|no payments? profiles?|您没有(?:任何)?付款资料|你没有(?:任何)?付款资料|尚未创建付款资料)/i.test(lines.join("\n"))) return result("attention","页面提示无支付资料","若存在多个资料，请使用官方页面的资料选择器确认。");
    if(!/settings/.test(url.pathname)) return unknown("未进入支付设置页。请从官方页面手动打开设置。");
    const value=findCountry(nearby(/^(?:Country\s*\/\s*Region|Country or region|Country|国家\s*\/\s*地区|国家或地区|國家\s*\/\s*地區|國家或地區|国家|國家)\s*[:：]?/i,2));
    return value?result("read",value,"当前选中的支付资料；其他资料可能属于不同地区。"):unknown("未找到唯一明确的支付资料国家/地区；请核对当前资料或确认是否尚未创建。");
  }
  if(kind==="age") {
    if(!/^\/(?:u\/\d+\/)?(?:personal-info|birthday)(?:\/|$)/.test(url.pathname)) return unknown("不是个人资料页面。");
    const month={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
    function parseBirthday(s) {
      let m,y,mo,d;
      if((m=s.match(/^(\d{4})\s*(?:年|[-/])\s*(\d{1,2})\s*(?:月|[-/])\s*(\d{1,2})\s*日?$/))) { [,y,mo,d]=m.map(Number); }
      else if((m=s.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/))) { mo=month[m[1].slice(0,3).toLowerCase()]; d=+m[2]; y=+m[3]; }
      else if((m=s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?[,]?\s+(\d{4})$/))) { d=+m[1]; mo=month[m[2].slice(0,3).toLowerCase()]; y=+m[3]; }
      else if((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
        // Do not guess ambiguous numerical dates, even when hl=en-US is requested.
        if(+m[1]<=12 && +m[2]<=12 && +m[1]!==+m[2]) return null;
        if(+m[1]>12) {d=+m[1];mo=+m[2];} else {mo=+m[1];d=+m[2];} y=+m[3];
      } else return null;
      if(!y||!mo||!d||y<1900||mo>12||d>31) return null;
      const dt=new Date(y,mo-1,d), now=new Date();
      if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d||dt>now) return null;
      let age=now.getFullYear()-y;
      if(now.getMonth()<mo-1||(now.getMonth()===mo-1&&now.getDate()<d)) age--;
      return age;
    }
    const c=nearby(/^(?:Birthday|Date of birth|出生日期|出生年月日|生日)\s*[:：]?/i,2);
    const ages=[...new Set(c.map(parseBirthday).filter(v=>v!==null))];
    if(ages.length!==1) return unknown("未找到唯一完整出生日期，或日期格式有歧义。请在生日页面手动核实。");
    const age=ages[0];
    return result(age>=18?"pass":"attention",age>=18?"已满 18 岁":"未满 18 岁","按资料中登记的生日计算；不代表年龄已验证，也不等同于所有 Google 服务的年龄资格。");
  }
  return unknown("不支持的页面。");
}
if(typeof module!=="undefined") module.exports={inspectPage};
