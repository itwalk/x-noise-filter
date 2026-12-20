// X 降噪过滤 —— 后台 service worker：右键选中文字快速添加屏蔽词
importScripts("rules-default.js");

const MENU_ID = "xnf-add-keyword";
const URL_PATTERNS = ["https://x.com/*", "https://twitter.com/*"];

function setupMenu() {
  // 先移除再创建，保证重复执行也不会报“id 重复”
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create(
      {
        id: MENU_ID,
        title: "添加到 X 降噪过滤：“%s”",
        contexts: ["selection"],
        documentUrlPatterns: URL_PATTERNS,
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  });
}

chrome.runtime.onInstalled.addListener(setupMenu);
chrome.runtime.onStartup.addListener(setupMenu);

function toast(tabId, text) {
  if (tabId == null) return;
  try {
    chrome.tabs.sendMessage(tabId, { type: "XNF_TOAST", text }, () => {
      void chrome.runtime.lastError; // 页面没有内容脚本时忽略
    });
  } catch (e) {
    // 忽略
  }
}

function shortLabel(s) {
  return s.length > 30 ? s.slice(0, 30) + "…" : s;
}

// 串行处理，避免连续快速添加时互相覆盖
let queue = Promise.resolve();

function addSelection(selectionText, tabId) {
  const XF = globalThis.XNoiseFilter;
  return new Promise((resolve) => {
    chrome.storage.local.get(["rulesText"], (stored) => {
      const current = stored && stored.rulesText != null ? stored.rulesText : XF.DEFAULT_RULES_TEXT;
      const res = XF.appendKeyword(current, selectionText);
      const label = shortLabel(res.keyword);
      if (res.status === "empty") {
        resolve();
        return;
      }
      if (res.status === "too_long") {
        toast(tabId, "选中的文字太长（超过 " + XF.MAX_KEYWORD_LENGTH + " 字），请只选关键词");
        resolve();
        return;
      }
      if (res.status === "duplicate") {
        toast(tabId, "已在屏蔽列表中：「" + label + "」");
        resolve();
        return;
      }
      chrome.storage.local.set({ rulesText: res.rulesText }, () => {
        if (chrome.runtime.lastError) {
          toast(tabId, "添加失败，请稍后再试");
        } else {
          toast(tabId, "已添加屏蔽词：「" + label + "」");
        }
        resolve();
      });
    });
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!info || info.menuItemId !== MENU_ID) return;
  const tabId = tab && tab.id;
  queue = queue.then(() => addSelection(info.selectionText, tabId)).catch(() => {});
});
