/* Pure parser: input is the response body only. No network calls or storage. */
function parseGeminiStatus(input) {
  const unknown = (note) => ({state:'unknown',value:'未识别内部状态',note});
  if (typeof input !== 'string' || !input.trim() || input.length > 2*1024*1024) return unknown('没有可解析的 otAQ7b 响应，或响应超过 2 MB。');
  // Read JSON arrays separated by Google's XSSI prefix and optional length frames.
  // Match only top-level wrb.fr records, not arbitrary occurrences of a number or string.
  const text = input.trim().replace(/^\)\s*\]\s*\}\s*'?\s*/, '');
  const codes=[]; let i=0, malformed=false;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;
    const len = text.slice(i).match(/^\d+\s*(?=\[)/);
    if (len) i += len[0].length;
    if (text[i] !== '[') {malformed=true; break;}
    const start=i; let depth=0, quoted=false, escaped=false;
    for (;i<text.length;i++) {
      const ch=text[i];
      if (quoted) {if(escaped) escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue;}
      if(ch==='"')quoted=true;
      else if(ch==='[')depth++;
      else if(ch===']' && --depth===0) {i++;break;}
    }
    if(depth!==0||quoted) {malformed=true;break;}
    let frame;
    try {frame=JSON.parse(text.slice(start,i));} catch (_) {malformed=true;break;}
    const records=frame[0]==='wrb.fr'?[frame]:frame;
    for (const rec of records) {
      if (!Array.isArray(rec)||rec[0]!=='wrb.fr'||rec[1]!=='otAQ7b') continue;
      try {
        const data=JSON.parse(rec[2]);
        if(!Array.isArray(data)||data.length<15||!Number.isInteger(data[0])||!Array.isArray(data[1])||(data[14]!==null&&!Number.isInteger(data[14]))) {malformed=true;continue;}
        codes.push(data[14]);
      } catch (_) {malformed=true;}
    }
  }
  if(malformed) return unknown('响应格式不完整或不符合预期。');
  if(!codes.length) return unknown('未找到有效的 otAQ7b 内部数组下标 14；不会将缺失字段当成正常。');
  const distinct=[...new Set(codes)];
  if(distinct.length!==1) return unknown('检测到不同的状态值，无法确定唯一状态。');
  return describeGeminiStatus(distinct[0]);
}
function describeGeminiStatus(code) {
  const map={1000:['AVAILABLE','正常状态参考'],1014:['ACCESS_TEMPORARILY_UNAVAILABLE','暂时不可访问'],1016:['UNAUTHENTICATED','身份认证异常'],1021:['ACCOUNT_REJECTED','账号访问被拒绝'],1033:['ACCOUNT_UNTRUSTED','疑似账号信任检查未通过'],1040:['TOS_PENDING','可能待接受条款'],1042:['TOS_OUT_OF_DATE','可能需更新条款'],1054:['ACCOUNT_REJECTED_BY_GUARDIAN','可能受到家长或监护人限制'],1057:['GUARDIAN_APPROVAL_REQUIRED','可能需要家长或监护人批准'],1060:['LOCATION_REJECTED','可能地区受限']};
  const caveat='第三方逆向工程映射，非 Google 官方公开定义；仅代表本次响应，需核对账号及网页实际表现。';
  if(code===null) return {state:'read',code,value:'null / AVAILABLE（参考）',note:caveat};
  const entry=map[code];
  if(!entry) return {state:'unknown',code,value:`${code} / 未知状态`,note:caveat};
  return {state:code===1000?'read':'attention',code,value:`${code} / ${entry[0]}`,note:`${entry[1]}。${caveat}`};
}
if(typeof module!=='undefined') module.exports={parseGeminiStatus,describeGeminiStatus};
