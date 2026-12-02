/* Only reads a user-selected local Takeout export as plain text. Never renders imported HTML. */
function extractCreatedOn(html) {
  const clean=html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<[^>]*>/g," ")
    .replace(/&(?:nbsp|#160|#xA0);/gi," ")
    .replace(/&(?:colon|#58|#x3a);/gi,":")
    .replace(/\s+/g," ");
  const date="(?:\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{4}\\s*年\\s*\\d{1,2}\\s*月\\s*\\d{1,2}\\s*日?|[A-Za-z]{3,12}\\.?\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+[A-Za-z]{3,12}\\.?,?\\s+\\d{4}|\\d{1,2}/\\d{1,2}/\\d{4})";
  const re=new RegExp("(?:Created on|创建时间|创建日期|建立日期|建立時間|建立於)\\s*[:：]?\\s*("+date+"(?:[T ]\\d{1,2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:\\s*(?:AM|PM|UTC|GMT|Z|[+-]\\d{2}:?\\d{2}))?)?)", "gi");
  const hits=[...new Set(Array.from(clean.matchAll(re),m=>m[1]))];
  return hits.length===1?hits[0]:null;
}
if(typeof module!=="undefined") module.exports={extractCreatedOn};
