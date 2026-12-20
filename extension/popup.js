// X 降噪过滤 —— 弹窗（界面按浏览器语言自动切换：英文 / 简体中文 / 日文）
(function () {
  "use strict";
  var XF = globalThis.XNoiseFilter;
  var KEYS = Object.keys(XF.DEFAULT_CONFIG);

  // 截图 / 测试用：popup.html?lang=en|zh|ja 可强制指定界面语言和默认词单语言
  var forcedLang = null;
  try {
    var q = new URLSearchParams(location.search).get("lang");
    if (q) forcedLang = XF.normalizeLocale(q);
  } catch (e) {}
  var LANG = forcedLang || XF.detectLocale();

  function t(key, subs) {
    var args = subs == null ? undefined : [].concat(subs).map(String);
    if (!forcedLang) {
      try {
        if (typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getMessage) {
          var s = chrome.i18n.getMessage(key, args);
          if (s) return s;
        }
      } catch (e) {}
    }
    var dict = FALLBACK[LANG] || FALLBACK.en;
    var msg = dict[key] != null ? dict[key] : FALLBACK.en[key] || key;
    return msg.replace(/\$(COUNT|LINES|RULE|WORD)\$/g, function (m, name) {
      var i = { COUNT: 0, LINES: 1, RULE: 0, WORD: 0 }[name];
      return args && args[i] != null ? args[i] : m;
    });
  }

  // chrome.i18n 不可用（或强制指定语言）时的兜底文案，与 _locales/*/messages.json 保持一致
  var FALLBACK = {
    en: {
      extName: "X Noise Filter",
      statusNotOnX: "Not on X",
      statusDisabled: "Filtering off",
      statusOutOfScope: "Not filtering this page",
      statusFiltered: "Filtered $COUNT$",
      enableFiltering: "Enable filtering",
      homeOnly: "Home timeline only",
      onlyForYou: "Only filter \"For you\" (keep Following)",
      hideMode: "Hide mode",
      hideCompletely: "Hide completely",
      collapseNotice: "Collapse to a one-line notice (expandable)",
      rulesLabel: "Muted keywords / regex (one per line, # for comments)",
      activeRules: "$COUNT$ active rules",
      activeRulesOne: "1 active rule",
      invalidRegex: "$COUNT$ invalid regex ignored (line $LINES$)",
      invalidRegexPlural: "$COUNT$ invalid regexes ignored (lines $LINES$)",
      listSeparator: ", ",
      whitelistLabel: "Whitelisted accounts (one @username per line, optional)",
      saveApply: "Save & apply",
      resetDefaults: "Reset defaults",
      saved: "Saved",
      resetDone: "Defaults restored",
    },
    zh: {
      extName: "X 降噪过滤",
      statusNotOnX: "未在 X 页面",
      statusDisabled: "已关闭过滤",
      statusOutOfScope: "当前页不在过滤范围",
      statusFiltered: "当前页已过滤 $COUNT$ 条",
      enableFiltering: "启用过滤",
      homeOnly: "仅在首页生效",
      onlyForYou: "仅过滤「为你推荐」（不影响正在关注）",
      hideMode: "隐藏方式",
      hideCompletely: "彻底隐藏",
      collapseNotice: "折叠为一行提示（可点开）",
      rulesLabel: "屏蔽词 / 正则（每行一条，# 开头为注释）",
      activeRules: "共 $COUNT$ 条有效规则",
      activeRulesOne: "共 1 条有效规则",
      invalidRegex: "$COUNT$ 条正则有误已忽略（第 $LINES$ 行）",
      invalidRegexPlural: "$COUNT$ 条正则有误已忽略（第 $LINES$ 行）",
      listSeparator: "、",
      whitelistLabel: "白名单账号（每行一个 @用户名，可选）",
      saveApply: "保存并立即生效",
      resetDefaults: "恢复默认词单",
      saved: "已保存",
      resetDone: "已恢复默认词单",
    },
    ja: {
      extName: "X ノイズフィルター",
      statusNotOnX: "X のページではありません",
      statusDisabled: "フィルタリングはオフです",
      statusOutOfScope: "このページは対象外です",
      statusFiltered: "$COUNT$件を非表示",
      enableFiltering: "フィルタリングを有効にする",
      homeOnly: "ホームタイムラインのみ",
      onlyForYou: "「おすすめ」のみ対象（「フォロー中」はそのまま）",
      hideMode: "非表示の方法",
      hideCompletely: "完全に非表示",
      collapseNotice: "1 行の通知に折りたたむ（展開できます）",
      rulesLabel: "ミュートキーワード / 正規表現（1 行に 1 つ、# で始まる行はコメント）",
      activeRules: "有効なルール $COUNT$ 件",
      activeRulesOne: "有効なルール 1 件",
      invalidRegex: "正規表現の誤り $COUNT$ 件を無視しました（$LINES$ 行目）",
      invalidRegexPlural: "正規表現の誤り $COUNT$ 件を無視しました（$LINES$ 行目）",
      listSeparator: "、",
      whitelistLabel: "ホワイトリストのアカウント（1 行に 1 つ @ユーザー名、任意）",
      saveApply: "保存して反映",
      resetDefaults: "初期ルールに戻す",
      saved: "保存しました",
      resetDone: "初期ルールに戻しました",
    },
  };

  function applyI18n() {
    document.documentElement.lang = LANG === "zh" ? "zh-CN" : LANG;
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    document.title = t("extName");
  }

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    status: $("status"),
    enabled: $("enabled"),
    homeOnly: $("homeOnly"),
    onlyForYou: $("onlyForYou"),
    onlyForYouRow: $("onlyForYouRow"),
    rulesText: $("rulesText"),
    whitelistText: $("whitelistText"),
    rulesHint: $("rulesHint"),
    save: $("save"),
    reset: $("reset"),
    toast: $("toast"),
  };
  var toastTimer = null;

  function hideModeValue() {
    var r = document.querySelector('input[name="hideMode"]:checked');
    return r ? r.value : "hide";
  }

  function fill(cfg) {
    els.enabled.checked = cfg.enabled;
    els.homeOnly.checked = cfg.homeOnly;
    els.onlyForYou.checked = cfg.onlyForYou;
    var r = document.querySelector('input[name="hideMode"][value="' + cfg.hideMode + '"]');
    if (r) r.checked = true;
    els.rulesText.value = cfg.rulesText;
    els.whitelistText.value = cfg.whitelistText;
    syncSubOption();
    updateRulesHint();
  }

  function read() {
    return {
      enabled: els.enabled.checked,
      homeOnly: els.homeOnly.checked,
      onlyForYou: els.onlyForYou.checked,
      hideMode: hideModeValue(),
      rulesText: els.rulesText.value,
      whitelistText: els.whitelistText.value,
    };
  }

  function syncSubOption() {
    var on = els.homeOnly.checked;
    els.onlyForYou.disabled = !on;
    els.onlyForYouRow.classList.toggle("disabled", !on);
  }

  function updateRulesHint() {
    var p = XF.parseRules(els.rulesText.value);
    var n = p.rules.length;
    var msg = n === 1 ? t("activeRulesOne") : t("activeRules", [n]);
    if (p.errors.length) {
      var lines = p.errors.map(function (e) { return e.line; }).join(t("listSeparator"));
      var key = p.errors.length === 1 ? "invalidRegex" : "invalidRegexPlural";
      msg += (LANG === "en" ? "; " : "；") + t(key, [p.errors.length, lines]);
    }
    els.rulesHint.textContent = msg;
    els.rulesHint.classList.toggle("warn", p.errors.length > 0);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove("show"); }, 1800);
  }

  function save(msg) {
    chrome.storage.local.set(read(), function () {
      toast(msg || t("saved"));
      setTimeout(refreshStats, 300);
    });
  }

  function refreshStats() {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || tab.id == null) {
        setStatus(t("statusNotOnX"), true);
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: "GET_STATS" }, function (res) {
        if (chrome.runtime.lastError || !res) {
          setStatus(t("statusNotOnX"), true);
          return;
        }
        if (!res.enabled) setStatus(t("statusDisabled"), true);
        else if (!res.scopeActive) setStatus(t("statusOutOfScope"), true);
        else setStatus(t("statusFiltered", [res.count]), false);
      });
    });
  }

  function setStatus(text, off) {
    els.status.textContent = text;
    els.status.classList.toggle("off", !!off);
  }

  els.save.addEventListener("click", function () { save(t("saved")); });
  els.reset.addEventListener("click", function () {
    els.rulesText.value = XF.getDefaultRulesForLocale(LANG);
    updateRulesHint();
    save(t("resetDone"));
  });
  els.homeOnly.addEventListener("change", syncSubOption);
  els.rulesText.addEventListener("input", updateRulesHint);

  applyI18n();
  chrome.storage.local.get(KEYS, function (stored) {
    fill(XF.normalizeConfig(stored, LANG));
  });
  refreshStats();
  setInterval(refreshStats, 1000);
})();
