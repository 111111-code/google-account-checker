chrome.action.onClicked.addListener(async (tab) => {
  let slot = "0", fromGmail = false;
  try {
    const u = new URL(tab.url || "");
    if (u.origin === "https://mail.google.com") {
      fromGmail = true;
      const n = u.pathname.match(/\/mail\/u\/(\d+)(?:\/|$)/)?.[1] || u.searchParams.get("authuser");
      if (n && /^\d{1,3}$/.test(n)) slot = n;
    }
  } catch (_) {}
  const url = chrome.runtime.getURL(`dashboard.html?slot=${slot}&gmail=${fromGmail ? 1 : 0}`);
  await chrome.tabs.create({url});
});
