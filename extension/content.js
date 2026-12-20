// X 降噪过滤 —— 内容脚本
(function () {
  "use strict";

  var XF = globalThis.XNoiseFilter;
  if (!XF || typeof chrome === "undefined" || !chrome.storage) return;

  var STORAGE_KEYS = Object.keys(XF.DEFAULT_CONFIG);
  var BAR_CLASS = "xnf-bar";
  var HIDDEN_ATTR = "data-xnf-hidden";

  var config = XF.normalizeConfig({});
  var rules = [];
  var whitelist = {};
  // 折叠模式下用户点“显示”展开的推文：tweetId -> true
  var revealed = {};

  var scheduled = false;
  var lastPath = location.pathname;
  var lastForYou = null;

  // ---------- 界面文案（跟随浏览器语言） ----------
  var LANG = XF.detectLocale();
  var FALLBACK = {
    en: { barHidden: "Hidden by X Noise Filter (matched: $RULE$)", barShow: "Show" },
    zh: { barHidden: "已隐藏：命中「$RULE$」", barShow: "显示" },
    ja: { barHidden: "X ノイズフィルターで非表示（一致：$RULE$）", barShow: "表示" },
  };
  function t(key, subs) {
    var args = subs == null ? [] : [].concat(subs).map(String);
    try {
      if (chrome.i18n && chrome.i18n.getMessage) {
        var s = chrome.i18n.getMessage(key, args);
        if (s) return s;
      }
    } catch (e) {}
    var msg = (FALLBACK[LANG] || FALLBACK.en)[key] || key;
    return msg.replace(/\$RULE\$/g, function (m) { return args[0] != null ? args[0] : m; });
  }
  function barText(label) {
    return t("barHidden", [label]);
  }

  function rebuildDerived() {
    rules = XF.parseRules(config.rulesText).rules;
    whitelist = XF.parseWhitelist(config.whitelistText);
  }

  // ---------- 作用范围 ----------
  function isHome() {
    var p = location.pathname;
    return p === "/home" || p === "/";
  }

  // 首页标签栏当前选中的是否是「为你推荐」。找不到标签栏时返回 null（按生效处理）。
  function forYouState() {
    var lists = document.querySelectorAll('[data-testid="primaryColumn"] [role="tablist"]');
    if (!lists.length) lists = document.querySelectorAll('[role="tablist"]');
    for (var i = 0; i < lists.length; i++) {
      var tabs = lists[i].querySelectorAll('[role="tab"]');
      if (tabs.length < 2) continue;
      var selected = lists[i].querySelector('[role="tab"][aria-selected="true"]');
      if (!selected) continue;
      var t = (selected.textContent || "").trim().toLowerCase();
      var kind = XF.classifyHomeTab(t);
      if (kind === "forYou") return true;
      if (kind === "following") return false;
      if (!kind) {
        // 文字无法识别（界面语言不在已知范围）时，按位置判断：首页第一个标签是「为你推荐」
        var idx = Array.prototype.indexOf.call(tabs, selected);
        if (idx === 0) return true;
        if (idx === 1) return false;
      }
      // 选中的是列表等其他标签：不按「正在关注」处理，仍然过滤
      return true;
    }
    return null;
  }

  function scopeActive() {
    if (!config.enabled) return false;
    if (config.homeOnly) {
      if (!isHome()) return false;
      if (config.onlyForYou && forYouState() === false) return false;
    }
    return true;
  }

  // ---------- 推文信息 ----------
  function ownHandle() {
    var a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (!a) return "";
    var href = a.getAttribute("href") || "";
    return href.replace(/^\//, "").split(/[/?#]/)[0].toLowerCase();
  }

  function statusIdFromHref(href) {
    var m = (href || "").match(/^\/([^\/?#]+)\/status\/(\d+)/);
    return m ? { handle: m[1].toLowerCase(), id: m[2] } : null;
  }

  function tweetInfo(article) {
    var info = { id: "", author: "" };
    var time = article.querySelector("time");
    var link = time && time.closest("a[href]");
    var s = link && statusIdFromHref(link.getAttribute("href"));
    if (s) {
      info.id = s.id;
      info.author = s.handle;
    }
    if (!info.author) {
      var nameLinks = article.querySelectorAll('[data-testid="User-Name"] a[href^="/"]');
      for (var i = 0; i < nameLinks.length; i++) {
        var h = (nameLinks[i].getAttribute("href") || "").replace(/^\//, "").split(/[/?#]/)[0];
        // 用户名只含字母、数字、下划线；排除 /i/... 之类的非主页链接
        if (/^[A-Za-z0-9_]{1,15}$/.test(h) && !/\/status\//.test(nameLinks[i].getAttribute("href") || "")) {
          info.author = h.toLowerCase();
          break;
        }
      }
    }
    if (!info.id) {
      var any = article.querySelector('a[href*="/status/"]');
      var s2 = any && statusIdFromHref(any.getAttribute("href"));
      if (s2) info.id = s2.id;
    }
    return info;
  }

  var TEXT_SELECTORS = [
    '[data-testid="tweetText"]',
    '[data-testid="card.wrapper"]',
    '[data-testid="article-cover-title"]',
    '[data-testid="twitter-article-title"]',
  ].join(",");

  function tweetText(article) {
    var parts = [];
    var nodes = article.querySelectorAll(TEXT_SELECTORS);
    for (var i = 0; i < nodes.length; i++) {
      var t = nodes[i].innerText || nodes[i].textContent || "";
      if (t) parts.push(t);
    }
    // 图片描述（alt）有时会带上营销文案
    var imgs = article.querySelectorAll('[data-testid="tweetPhoto"] img[alt]');
    for (var j = 0; j < imgs.length; j++) {
      var alt = imgs[j].getAttribute("alt") || "";
      if (alt && alt !== "Image" && alt !== "图像" && alt !== "图片") parts.push(alt);
    }
    return parts.join("\n");
  }

  // ---------- 隐藏 / 恢复 ----------
  function findBar(article) {
    var prev = article.previousElementSibling;
    if (prev && prev.classList && prev.classList.contains(BAR_CLASS)) return prev;
    var parent = article.parentElement;
    if (parent) {
      var b = parent.querySelector(":scope > ." + BAR_CLASS);
      if (b && b.__xnfArticle === article) return b;
    }
    return null;
  }

  function restore(article) {
    if (article.hasAttribute(HIDDEN_ATTR)) {
      article.style.removeProperty("display");
      article.removeAttribute(HIDDEN_ATTR);
    }
    var bar = findBar(article);
    if (bar) bar.remove();
  }

  function makeBar(article, label, id) {
    var bar = document.createElement("div");
    bar.className = BAR_CLASS;
    bar.__xnfArticle = article;

    var text = document.createElement("span");
    text.className = "xnf-bar-text";
    text.textContent = barText(label);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "xnf-bar-btn";
    btn.textContent = t("barShow");
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (id) revealed[id] = true;
      article.style.removeProperty("display");
      article.removeAttribute(HIDDEN_ATTR);
      bar.remove();
      schedule();
    });

    bar.appendChild(text);
    bar.appendChild(document.createTextNode(" · "));
    bar.appendChild(btn);
    return bar;
  }

  function applyHide(article, label, id) {
    // 只隐藏 article 本身，不动外层 cellInnerDiv（X 用 transform 定位它）
    if (article.getAttribute(HIDDEN_ATTR) !== "1" || article.style.display !== "none") {
      article.style.setProperty("display", "none", "important");
      article.setAttribute(HIDDEN_ATTR, "1");
    }
    var bar = findBar(article);
    if (config.hideMode === "collapse") {
      if (!bar) {
        bar = makeBar(article, label, id);
        article.parentElement && article.parentElement.insertBefore(bar, article);
      } else {
        var t = bar.querySelector(".xnf-bar-text");
        var want = barText(label);
        if (t && t.textContent !== want) t.textContent = want;
      }
    } else if (bar) {
      bar.remove();
    }
  }

  // ---------- 主流程 ----------
  function evaluateAll() {
    scheduled = false;
    lastPath = location.pathname;
    lastForYou = forYouState();

    var active = scopeActive();
    var me = ownHandle();
    var articles = document.querySelectorAll('article[data-testid="tweet"]');

    for (var i = 0; i < articles.length; i++) {
      var article = articles[i];
      if (!active) {
        restore(article);
        continue;
      }
      var info = tweetInfo(article);
      if (info.author && (whitelist[info.author] || (me && info.author === me))) {
        restore(article);
        continue;
      }
      var hit = XF.matchText(tweetText(article), rules);
      if (!hit) {
        restore(article);
        continue;
      }
      if (config.hideMode === "collapse" && info.id && revealed[info.id]) {
        restore(article);
        continue;
      }
      applyHide(article, hit.raw, info.id);
    }
    cleanOrphanBars(articles);
  }

  // 虚拟列表回收节点后，可能留下没有对应 article 的提示条
  function cleanOrphanBars(articles) {
    var set = [];
    for (var i = 0; i < articles.length; i++) set.push(articles[i]);
    var bars = document.querySelectorAll("." + BAR_CLASS);
    for (var j = 0; j < bars.length; j++) {
      var a = bars[j].__xnfArticle;
      if (!a || set.indexOf(a) === -1 || a.previousElementSibling !== bars[j]) {
        // 若 article 仍在且被隐藏，重新评估会补回提示条
        bars[j].remove();
      }
    }
  }

  function countFiltered() {
    return document.querySelectorAll('article[data-testid="tweet"][' + HIDDEN_ATTR + '="1"]').length;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(evaluateAll, 80);
  }


  // ---------- 右下角提示 ----------
  var toastEl = null;
  var toastTimer = null;
  function showToast(text) {
    if (!text) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement("div");
      toastEl.className = "xnf-toast";
      toastEl.setAttribute("role", "status");
      (document.body || document.documentElement).appendChild(toastEl);
    }
    toastEl.textContent = text;
    // 触发重绘后再显示，保证连续提示时动画正常
    void toastEl.offsetWidth;
    toastEl.classList.add("xnf-toast-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove("xnf-toast-show");
    }, 2500);
  }

  // ---------- 监听 ----------
  var observer = new MutationObserver(function () {
    schedule();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-selected", "href"],
  });

  // SPA 路由变化
  ["pushState", "replaceState"].forEach(function (name) {
    var orig = history[name];
    if (typeof orig !== "function") return;
    history[name] = function () {
      var ret = orig.apply(this, arguments);
      schedule();
      return ret;
    };
  });
  window.addEventListener("popstate", schedule);
  // 兜底：路径或「为你推荐/正在关注」状态变化时重新评估
  setInterval(function () {
    if (location.pathname !== lastPath || forYouState() !== lastForYou) schedule();
  }, 500);

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "local") return;
    var touched = STORAGE_KEYS.some(function (k) {
      return Object.prototype.hasOwnProperty.call(changes, k);
    });
    if (!touched) return;
    chrome.storage.local.get(STORAGE_KEYS, function (stored) {
      config = XF.normalizeConfig(stored);
      rebuildDerived();
      revealed = {};
      evaluateAll();
    });
  });

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (msg && msg.type === "XNF_TOAST") {
      showToast(String(msg.text || ""));
      return false;
    }
    if (msg && msg.type === "GET_STATS") {
      sendResponse({
        count: countFiltered(),
        scopeActive: scopeActive(),
        enabled: config.enabled,
        path: location.pathname,
        forYou: forYouState(),
      });
    }
    return false;
  });

  chrome.storage.local.get(STORAGE_KEYS, function (stored) {
    config = XF.normalizeConfig(stored);
    rebuildDerived();
    evaluateAll();
  });
})();
