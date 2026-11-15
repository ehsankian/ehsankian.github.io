/**
 * Language switch (EN / FA) without reload.
 * Loads /static/i18n/<lang>/common.json and /static/i18n/<lang>/<page>.json
 * - <tag data-i18n="key">                       → textContent
 * - <tag data-i18n-attr="attr:key, attr2:key2"> → attributes
 * - window.i18n.t(key, vars), window.i18n.fmt(number)
 * - Dispatches "langchange" on window after each applied language.
 */
(() => {
  const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  const BASE = "/static/i18n";
  const root = document.documentElement;
  const PAGE = root.dataset.page || "";

  let lang = root.lang === "fa" ? "fa" : "en";
  let dict = {};
  let fallback = {};
  const cache = {};

  const lookup = (key) => dict[key] ?? fallback[key];

  const t = (key, vars = {}) =>
    (lookup(key) ?? key).replace(/\{(\w+)\}/g, (m, k) =>
      k in vars ? vars[k] : m,
    );

  const fmt = (n) => {
    const s = String(n);
    return lang === "fa" ? s.replace(/\d/g, (d) => FA_DIGITS[d]) : s;
  };

  /** Returns {} on failure, so the page still shows its HTML text. */
  async function fetchJson(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      return await res.json();
    } catch (err) {
      console.warn(`i18n: could not load ${url}`, err);
      return {};
    }
  }

  async function loadLang(l) {
    if (!cache[l]) {
      const files = ["common", PAGE].filter(Boolean);
      const parts = await Promise.all(
        files.map((f) => fetchJson(`${BASE}/${l}/${f}.json`)),
      );
      cache[l] = Object.assign({}, ...parts);
    }
    return cache[l];
  }

  function applyDom() {
    root.lang = lang;
    root.dir = lang === "fa" ? "rtl" : "ltr";

    const bs = document.getElementById("bsCss");
    if (bs) {
      const target = lang === "fa" ? bs.dataset.rtlHref : bs.dataset.ltrHref;
      if (target && bs.getAttribute("href") !== target) bs.href = target;
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const text = lookup(el.dataset.i18n);
      if (text !== undefined) el.textContent = text;
    });

    document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
      el.dataset.i18nAttr.split(",").forEach((pair) => {
        const [attr, key] = pair.split(":").map((s) => s.trim());
        const text = lookup(key);
        if (text !== undefined) el.setAttribute(attr, text);
      });
    });

    const toggle = document.getElementById("langToggle");
    if (toggle) toggle.textContent = lang === "fa" ? "EN" : "فا";

    localStorage.setItem("lang", lang);
    root.classList.remove("i18n-pending");
    window.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
  }

  async function setLang(newLang) {
    lang = newLang;
    dict = await loadLang(lang);
    fallback = lang === "en" ? dict : await loadLang("en");
    applyDom();
  }

  document.getElementById("langToggle")?.addEventListener("click", () => {
    setLang(lang === "fa" ? "en" : "fa");
  });

  window.i18n = {
    t,
    fmt,
    get lang() {
      return lang;
    },
  };
  setLang(lang);
})();
