// X 降噪过滤 —— 弹窗
(function () {
  "use strict";
  var XF = globalThis.XNoiseFilter;
  var KEYS = Object.keys(XF.DEFAULT_CONFIG);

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
    var msg = "共 " + p.rules.length + " 条有效规则";
    if (p.errors.length) {
      msg += "；" + p.errors.length + " 条正则有误已忽略（第 " + p.errors.map(function (e) { return e.line; }).join("、") + " 行）";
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
      toast(msg || "已保存");
      setTimeout(refreshStats, 300);
    });
  }

  function refreshStats() {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || tab.id == null) {
        setStatus("未在 X 页面", true);
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: "GET_STATS" }, function (res) {
        if (chrome.runtime.lastError || !res) {
          setStatus("未在 X 页面", true);
          return;
        }
        if (!res.enabled) setStatus("已关闭过滤", true);
        else if (!res.scopeActive) setStatus("当前页不在过滤范围", true);
        else setStatus("当前页已过滤 " + res.count + " 条", false);
      });
    });
  }

  function setStatus(text, off) {
    els.status.textContent = text;
    els.status.classList.toggle("off", !!off);
  }

  els.save.addEventListener("click", function () { save("已保存"); });
  els.reset.addEventListener("click", function () {
    els.rulesText.value = XF.DEFAULT_RULES_TEXT;
    updateRulesHint();
    save("已恢复默认词单");
  });
  els.homeOnly.addEventListener("change", syncSubOption);
  els.rulesText.addEventListener("input", updateRulesHint);

  chrome.storage.local.get(KEYS, function (stored) {
    fill(XF.normalizeConfig(stored));
  });
  refreshStats();
  setInterval(refreshStats, 1000);
})();
