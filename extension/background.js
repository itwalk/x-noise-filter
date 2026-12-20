// X 降噪过滤 —— 后台 service worker：右键选中文字快速添加屏蔽词
importScripts("rules-default.js");

const MENU_ID = "xnf-add-keyword";
const URL_PATTERNS = ["https://x.com/*", "https://twitter.com/*"];

// 取本地化文案；chrome.i18n 不可用时按浏览器语言从兜底表里取
const FALLBACK = {
  en: {
    menuAdd: 'Add to X Noise Filter: "%s"',
    toastAdded: 'Added "$WORD$" to filter',
    toastDuplicate: 'Already in filter list: "$WORD$"',
    toastTooLong: "Selection is too long (max $COUNT$ chars)",
    toastFailed: "Could not add, please try again",
  },
  zh: {
    menuAdd: "添加到 X 降噪过滤：“%s”",
    toastAdded: "已添加屏蔽词：「$WORD$」",
    toastDuplicate: "已在屏蔽列表中：「$WORD$」",
    toastTooLong: "选中的文字太长（超过 $COUNT$ 字），请只选关键词",
    toastFailed: "添加失败，请稍后再试",
  },
  ja: {
    menuAdd: "X ノイズフィルターに追加：「%s」",
    toastAdded: "「$WORD$」をフィルターに追加しました",
    toastDuplicate: "すでにフィルターに登録されています：「$WORD$」",
    toastTooLong: "選択範囲が長すぎます（最大 $COUNT$ 文字）",
    toastFailed: "追加できませんでした。しばらくしてからもう一度お試しください",
  },
};

function t(key, subs) {
  const args = subs == null ? [] : [].concat(subs).map(String);
  try {
    if (chrome.i18n && chrome.i18n.getMessage) {
      const s = chrome.i18n.getMessage(key, args);
      if (s) return s;
    }
  } catch (e) {}
  const lang = globalThis.XNoiseFilter.detectLocale();
  const msg = (FALLBACK[lang] || FALLBACK.en)[key] || key;
  return msg.replace(/\$(WORD|COUNT)\$/g, (m, name) => (args[0] != null ? args[0] : m));
}

function setupMenu() {
  // 先移除再创建，保证重复执行也不会报“id 重复”
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create(
      {
        id: MENU_ID,
        title: t("menuAdd"),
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
      // 还没保存过规则时，以当前浏览器语言的默认词单为基础
      const current = stored && stored.rulesText != null ? stored.rulesText : XF.getDefaultRulesForLocale();
      const res = XF.appendKeyword(current, selectionText);
      const label = shortLabel(res.keyword);
      if (res.status === "empty") {
        resolve();
        return;
      }
      if (res.status === "too_long") {
        toast(tabId, t("toastTooLong", [XF.MAX_KEYWORD_LENGTH]));
        resolve();
        return;
      }
      if (res.status === "duplicate") {
        toast(tabId, t("toastDuplicate", [label]));
        resolve();
        return;
      }
      chrome.storage.local.set({ rulesText: res.rulesText }, () => {
        if (chrome.runtime.lastError) {
          toast(tabId, t("toastFailed"));
        } else {
          toast(tabId, t("toastAdded", [label]));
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
