// X 降噪过滤 —— 默认规则与规则解析/匹配工具
// 同时用于内容脚本、弹窗和 Node.js 测试，不依赖任何浏览器 API。
(function (root) {
  "use strict";

  var DEFAULT_RULES_TEXT = [
    "# 「喂给 AI」套路",
    "/(丢给|喂给|复制给|发给)\\s*AI/i",
    "开袋即食",
    "直接抄作业",
    "保姆级",
    "神级提示词",
    "万能提示词",
    "",
    "# 流量噱头",
    "马斯克转发",
    "马斯克都",
    "外网疯传",
    "全网疯传",
    "硅谷疯传",
    "全网刷屏",
    "阅读破千万",
    "浏览破百万",
    "收藏破万",
    "",
    "# 情绪诱导",
    "震惊",
    "炸裂",
    "史诗级",
    "核弹级",
    "彻底颠覆",
    "后悔没早看",
    "建议收藏",
    "赶紧收藏",
    "先马后看",
    "手慢无",
    "",
    "# 变现焦虑",
    "普通人翻身",
    "月入过万",
    "月入十万",
    "副业刚需",
    "印钞机",
    "躺赚",
    "暴利",
  ].join("\n");

  // 英文默认规则
  var DEFAULT_RULES_EN = [
    "# Engagement bait",
    "/(comment|reply|drop)\\s+[\"']?(ai|link|guide|send|pdf)[\"']?/i",
    "/bookmark\\s+this/i",
    "save this before it gets deleted",
    "like and retweet",
    "repost if you agree",
    "rt if you agree",
    "like if you agree",
    "",
    "# AI hype & clickbait",
    "/i\\s+spent\\s+\\d+\\+?\\s+hours/i",
    "/stop\\s+using\\s+chatgpt/i",
    "this changes everything",
    "game changer",
    "nobody is talking about this",
    "you're not ready for this",
    "steal these prompts",
    "",
    "# Self-promo / DM funnels",
    "100% free",
    "link in bio",
    "check my pinned",
    "dm me for",
    "follow for more ai",
    "join my free",
    "dm me \"guide\""
  ].join("\n");

  // 日文默认规则
  var DEFAULT_RULES_JA = [
    "# インプレ稼ぎ・保存誘導",
    "保存推奨",
    "今すぐ保存",
    "保存しておきたい",
    "あとで見返す",
    "いいねとRT",
    "リプで配布",
    "これ知らないと損",
    "知らないと損する",
    "",
    "# 情報商材・LINE誘導",
    "プロフのリンク",
    "プロフィールのリンク",
    "公式LINE",
    "LINE登録",
    "完全無料",
    "副業で月",
    "月収100万",
    "誰でも稼げる",
    "",
    "# AI煽りテンプレ",
    "/AIに(丸投げ|食わせる|コピペ)/",
    "神プロンプト",
    "最強プロンプト",
    "AIで自動化"
  ].join("\n");

  var DEFAULT_RULES_BY_LOCALE = {
    zh: DEFAULT_RULES_TEXT,
    en: DEFAULT_RULES_EN,
    ja: DEFAULT_RULES_JA,
  };

  // 把浏览器语言映射到 zh / ja / en（其他语言一律用英文）
  function normalizeLocale(lang) {
    var s = String(lang == null ? "" : lang).trim().toLowerCase();
    if (s.indexOf("zh") === 0) return "zh";
    if (s.indexOf("ja") === 0) return "ja";
    return "en";
  }

  // 当前浏览器界面语言：优先 chrome.i18n.getUILanguage()，否则 navigator.language
  function detectLocale() {
    var lang = "";
    try {
      if (typeof chrome !== "undefined" && chrome.i18n) {
        // 以扩展文案实际显示的语言为准：个别环境下 getUILanguage() 与 _locales 实际选用的语言不一致
        if (typeof chrome.i18n.getMessage === "function") {
          var name = chrome.i18n.getMessage("extName") || "";
          if (name === "X 降噪过滤") return "zh";
          if (name === "X ノイズフィルター") return "ja";
          if (name === "X Noise Filter") return "en";
          lang = chrome.i18n.getMessage("@@ui_locale") || "";
        }
        if (!lang && typeof chrome.i18n.getUILanguage === "function") lang = chrome.i18n.getUILanguage() || "";
      }
    } catch (e) {}
    if (!lang) {
      try {
        if (typeof navigator !== "undefined") lang = navigator.language || (navigator.languages && navigator.languages[0]) || "";
      } catch (e) {}
    }
    return normalizeLocale(lang);
  }

  function getDefaultRulesForLocale(lang) {
    var loc = lang == null ? detectLocale() : normalizeLocale(lang);
    return DEFAULT_RULES_BY_LOCALE[loc] || DEFAULT_RULES_BY_LOCALE.en;
  }

  var DEFAULT_CONFIG = {
    enabled: true,
    homeOnly: true,
    onlyForYou: false,
    hideMode: "hide",
    rulesText: DEFAULT_RULES_TEXT,
    whitelistText: "",
  };

  var REGEX_LINE = /^\/(.+)\/([gimsuy]*)$/;

  // 解析规则文本，返回 { rules: [...], errors: [{ line, text, error }] }
  function parseRules(text) {
    var rules = [];
    var errors = [];
    var lines = String(text == null ? "" : text).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].trim();
      if (!raw || raw.charAt(0) === "#") continue;
      var m = raw.match(REGEX_LINE);
      if (m) {
        // 去掉 g / y，避免 lastIndex 带来的状态问题
        var flags = m[2].replace(/[gy]/g, "");
        try {
          rules.push({ raw: raw, type: "regex", re: new RegExp(m[1], flags) });
        } catch (e) {
          errors.push({ line: i + 1, text: raw, error: String(e && e.message ? e.message : e) });
        }
      } else {
        rules.push({ raw: raw, type: "text", needle: raw.toLowerCase() });
      }
    }
    return { rules: rules, errors: errors };
  }

  // 命中则返回对应规则，否则返回 null
  function matchText(text, rules) {
    if (!text || !rules || !rules.length) return null;
    var lower = null;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      try {
        if (r.type === "regex") {
          if (r.re.test(text)) return r;
        } else {
          if (lower === null) lower = text.toLowerCase();
          if (lower.indexOf(r.needle) !== -1) return r;
        }
      } catch (e) {
        // 单条规则异常不影响其余规则
      }
    }
    return null;
  }

  // 解析白名单：每行一个 @用户名，返回小写 Set
  function parseWhitelist(text) {
    var set = {};
    String(text == null ? "" : text)
      .split(/[\r\n,，\s]+/)
      .forEach(function (s) {
        var h = s.trim().replace(/^@+/, "").toLowerCase();
        if (h && h.charAt(0) !== "#") set[h] = true;
      });
    return set;
  }

  // locale 可选：未保存过 rulesText 时，按该语言（默认当前浏览器语言）选用默认词单。
  // 已保存的 rulesText（包括用户清空成空字符串）原样保留。
  function normalizeConfig(stored, locale) {
    var cfg = {};
    stored = stored || {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) {
      cfg[k] = stored[k] === undefined || stored[k] === null ? DEFAULT_CONFIG[k] : stored[k];
    });
    if (stored.rulesText === undefined || stored.rulesText === null) {
      cfg.rulesText = getDefaultRulesForLocale(locale == null ? detectLocale() : locale);
    }
    cfg.enabled = !!cfg.enabled;
    cfg.homeOnly = !!cfg.homeOnly;
    cfg.onlyForYou = !!cfg.onlyForYou;
    cfg.hideMode = cfg.hideMode === "collapse" ? "collapse" : "hide";
    cfg.rulesText = String(cfg.rulesText);
    cfg.whitelistText = String(cfg.whitelistText);
    return cfg;
  }


  var MAX_KEYWORD_LENGTH = 100;

  // 清理选中的文字：去掉首尾空白，把内部换行/制表符/连续空白合并成一个空格
  function normalizeKeyword(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  }

  // 把一个关键词追加到规则文本末尾，返回 { status, keyword, rulesText }
  // status: "added" | "duplicate" | "empty" | "too_long"
  function appendKeyword(rulesText, selection) {
    var base = rulesText == null ? getDefaultRulesForLocale() : String(rulesText);
    var keyword = normalizeKeyword(selection);
    if (!keyword) return { status: "empty", keyword: "", rulesText: base };
    if (keyword.length > MAX_KEYWORD_LENGTH) return { status: "too_long", keyword: keyword, rulesText: base };
    var lower = keyword.toLowerCase();
    var lines = base.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) === "#") continue;
      if (line.toLowerCase() === lower) return { status: "duplicate", keyword: keyword, rulesText: base };
    }
    var next = base.replace(/\s+$/, "");
    next = next ? next + "\n" + keyword : keyword;
    return { status: "added", keyword: keyword, rulesText: next };
  }

  // 首页标签文字属于哪个标签："forYou" | "following" | null（列表等其他标签或无法识别）
  // 英文 For you / Following，简体 为你推荐 / 正在关注，繁体 為你推薦 / 跟隨中，日文 おすすめ / フォロー中
  function classifyHomeTab(text) {
    var t = String(text == null ? "" : text).trim().toLowerCase();
    if (!t) return null;
    if (/为你推荐|為你推薦|for you|おすすめ/.test(t)) return "forYou";
    if (/正在关注|跟隨中|following|フォロー中/.test(t)) return "following";
    return null;
  }

  // 合并导入：把 importedText 里尚未出现的规则追加到 existingText 末尾。
  // 规则按去掉首尾空白后的整行比较，不区分大小写（正则行同样处理）；空行和 # 注释不导入。
  // 返回 { rulesText, addedCount, skippedCount }，skippedCount 为因重复（已有或导入文件内重复）而跳过的规则数。
  function mergeRulesText(existingText, importedText) {
    var existing = existingText == null ? "" : String(existingText);
    var imported = importedText == null ? "" : String(importedText);
    if (imported.charCodeAt(0) === 0xfeff) imported = imported.slice(1);
    if (existing.charCodeAt(0) === 0xfeff) existing = existing.slice(1);

    var seen = {};
    existing.split(/\r?\n/).forEach(function (line) {
      var t = line.trim();
      if (!t || t.charAt(0) === "#") return;
      seen[t.toLowerCase()] = true;
    });

    var added = [];
    var skipped = 0;
    imported.split(/\r?\n/).forEach(function (line) {
      var t = line.trim();
      if (!t || t.charAt(0) === "#") return;
      var key = t.toLowerCase();
      if (seen[key]) {
        skipped++;
        return;
      }
      seen[key] = true;
      added.push(t);
    });

    if (!added.length) return { rulesText: existing, addedCount: 0, skippedCount: skipped };
    var base = existing.replace(/\s+$/, "");
    var next = base ? base + "\n\n" + added.join("\n") : added.join("\n");
    return { rulesText: next, addedCount: added.length, skippedCount: skipped };
  }

  var api = {
    DEFAULT_RULES_TEXT: DEFAULT_RULES_TEXT,
    DEFAULT_RULES_BY_LOCALE: DEFAULT_RULES_BY_LOCALE,
    normalizeLocale: normalizeLocale,
    detectLocale: detectLocale,
    classifyHomeTab: classifyHomeTab,
    getDefaultRulesForLocale: getDefaultRulesForLocale,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    parseRules: parseRules,
    matchText: matchText,
    parseWhitelist: parseWhitelist,
    normalizeConfig: normalizeConfig,
    normalizeKeyword: normalizeKeyword,
    appendKeyword: appendKeyword,
    mergeRulesText: mergeRulesText,
    MAX_KEYWORD_LENGTH: MAX_KEYWORD_LENGTH,
  };

  root.XNoiseFilter = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
