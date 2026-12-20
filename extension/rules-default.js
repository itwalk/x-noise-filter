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

  function normalizeConfig(stored) {
    var cfg = {};
    stored = stored || {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) {
      cfg[k] = stored[k] === undefined || stored[k] === null ? DEFAULT_CONFIG[k] : stored[k];
    });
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
    var base = rulesText == null ? DEFAULT_RULES_TEXT : String(rulesText);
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

  var api = {
    DEFAULT_RULES_TEXT: DEFAULT_RULES_TEXT,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    parseRules: parseRules,
    matchText: matchText,
    parseWhitelist: parseWhitelist,
    normalizeConfig: normalizeConfig,
    normalizeKeyword: normalizeKeyword,
    appendKeyword: appendKeyword,
    MAX_KEYWORD_LENGTH: MAX_KEYWORD_LENGTH,
  };

  root.XNoiseFilter = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
