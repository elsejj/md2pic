const APP_ENTRY = "app/index.html";
const MENU_OPEN_APP = "md2pic-open-app";
const MENU_OPEN_SELECTION = "md2pic-open-selection";
const STORAGE_AUTO_OPEN_KEY = "autoOpenLocalMd";

function isLocalMarkdownUrl(url) {
  if (typeof url !== "string") return false;
  return /^file:\/\/\/.+\.(md|markdown|txt)(\?.*|#.*)?$/i.test(url);
}

function isAutoOpenMarkdownUrl(url) {
  if (typeof url !== "string") return false;
  return /^file:\/\/\/.+\.(md|markdown)(\?.*|#.*)?$/i.test(url);
}

function hasRawBypass(url) {
  try {
    const parsed = new URL(url);
    return parsed.searchParams.has("md2pic_raw");
  } catch {
    return false;
  }
}

function buildAppUrl(queryParams = {}) {
  const baseUrl = chrome.runtime.getURL(APP_ENTRY);
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(queryParams)) {
    if (typeof value === "string" && value.length > 0) {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

async function openMd2PicApp(queryParams = {}) {
  const baseUrl = chrome.runtime.getURL(APP_ENTRY);
  const targetUrl = buildAppUrl(queryParams);
  const hasQuery = new URL(targetUrl).search.length > 0;

  try {
    const allTabs = await chrome.tabs.query({});
    const existing = allTabs.find((t) => {
      if (!t.url) return false;
      if (hasQuery) return t.url === targetUrl;
      return t.url === baseUrl;
    });

    if (existing && typeof existing.id === "number") {
      await chrome.tabs.update(existing.id, { active: true });
      if (typeof existing.windowId === "number") {
        await chrome.windows.update(existing.windowId, { focused: true });
      }
      return;
    }

    await chrome.tabs.create({ url: targetUrl });
  } catch (err) {
    console.error("[md2pic] Failed to open app tab:", err);
  }
}

async function maybeRedirectLocalMarkdownTab(tabId, rawUrl) {
  if (typeof tabId !== "number" || !isAutoOpenMarkdownUrl(rawUrl) || hasRawBypass(rawUrl)) {
    return;
  }

  try {
    const stored = await chrome.storage.local.get({ [STORAGE_AUTO_OPEN_KEY]: true });
    if (stored[STORAGE_AUTO_OPEN_KEY] === false) {
      return;
    }

    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      return;
    }
    const appBaseUrl = chrome.runtime.getURL(APP_ENTRY);
    const currentUrl = tab?.pendingUrl || tab?.url || "";
    if (!tab || currentUrl.startsWith(appBaseUrl)) {
      return;
    }
    if (!isAutoOpenMarkdownUrl(currentUrl) || hasRawBypass(currentUrl)) {
      return;
    }

    const targetUrl = buildAppUrl({ file: currentUrl });
    await chrome.tabs.update(tabId, { url: targetUrl });
  } catch (err) {
    console.error("[md2pic] Auto-redirect local markdown failed:", err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_OPEN_APP,
      title: "用 md2pic 打开",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: MENU_OPEN_SELECTION,
      title: "将选中文本导入 md2pic",
      contexts: ["selection"],
    });
  } catch (err) {
    console.error("[md2pic] Failed to register context menus:", err);
  }
});

chrome.tabs.onCreated.addListener(async (tab) => {
  const candidateUrl = tab?.pendingUrl || tab?.url;
  if (typeof tab?.id === "number" && candidateUrl) {
    await maybeRedirectLocalMarkdownTab(tab.id, candidateUrl);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const candidateUrl = changeInfo.url || (changeInfo.status === "loading" ? tab?.url : undefined);
  if (candidateUrl) {
    await maybeRedirectLocalMarkdownTab(tabId, candidateUrl);
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (tab?.url && isLocalMarkdownUrl(tab.url)) {
      await openMd2PicApp({ file: tab.url });
      return;
    }
    await openMd2PicApp();
  } catch (err) {
    console.error("[md2pic] Action click error:", err);
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === MENU_OPEN_APP) {
      if (tab?.url && isLocalMarkdownUrl(tab.url)) {
        await openMd2PicApp({ file: tab.url });
      } else {
        await openMd2PicApp();
      }
      return;
    }

    if (info.menuItemId === MENU_OPEN_SELECTION) {
      const text = typeof info.selectionText === "string" ? info.selectionText : "";
      if (!text.trim()) {
        await openMd2PicApp();
        return;
      }
      const pendingKey = `pending_${Date.now()}`;
      await chrome.storage.session.set({ [pendingKey]: text });
      await openMd2PicApp({ pendingKey });
    }
  } catch (err) {
    console.error("[md2pic] Context menu error:", err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OPEN_LOCAL_FILE") {
    (async () => {
      try {
        const fileUrl = message.fileUrl;
        if (typeof fileUrl !== "string" || !fileUrl.startsWith("file://")) {
          sendResponse({ ok: false, error: "Invalid file:// URL" });
          return;
        }
        await openMd2PicApp({ file: fileUrl });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }
  return false;
});
