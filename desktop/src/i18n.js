// Minimal i18n helper for the PvZ2 Gardendless desktop shell.
// All strings live in `i18n.json`, which is shared with the Rust side
// (see the `pvzge-i18n` crate in `desktop/i18n`).
// English is the default language.

const HTML_LANG = {
  en: "en",
  pt: "pt-BR",
  es: "es",
  zh: "zh-CN",
  hi: "hi",
  ar: "ar",
};

const RTL_LANGS = new Set(["ar"]);

const DEFAULT_LANG = "en";
let currentLang = DEFAULT_LANG;
let table = null;

async function loadStrings() {
  if (table) {
    return table;
  }
  const response = await fetch("i18n.json");
  if (!response.ok) {
    throw new Error(`Failed to load i18n.json: ${response.status}`);
  }
  table = await response.json();
  return table;
}

function normalizeLang(lang) {
  if (typeof lang === "string") {
    const normalized = lang.trim().toLowerCase().replace(/_/g, "-");
    const primary = normalized.split("-")[0];
    if (primary === "pt") return "pt";
    if (primary === "es") return "es";
    if (primary === "zh") return "zh";
    if (primary === "hi") return "hi";
    if (primary === "ar") return "ar";
  }
  return DEFAULT_LANG;
}

function translate(lang, key) {
  return table?.[lang]?.[key] ?? table?.[DEFAULT_LANG]?.[key] ?? key;
}

const ALLOWED_HTML_TAGS = new Set(["br", "strong", "code", "span"]);

function sanitizeNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return document.createTextNode(node.nodeValue);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const tag = node.tagName.toLowerCase();
  if (!ALLOWED_HTML_TAGS.has(tag)) {
    const fragment = document.createDocumentFragment();
    for (const child of [...node.childNodes]) {
      const sanitized = sanitizeNode(child);
      if (sanitized) fragment.appendChild(sanitized);
    }
    return fragment;
  }

  const element = document.createElement(tag);
  for (const child of [...node.childNodes]) {
    const sanitized = sanitizeNode(child);
    if (sanitized) element.appendChild(sanitized);
  }
  return element;
}

function applyTranslations(lang) {
  currentLang = normalizeLang(lang);
  document.documentElement.lang = HTML_LANG[currentLang] ?? DEFAULT_LANG;
  document.documentElement.dir = RTL_LANGS.has(currentLang) ? "rtl" : "ltr";

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = translate(currentLang, element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-i18n-html]")) {
    const parsed = new DOMParser().parseFromString(
      translate(currentLang, element.dataset.i18nHtml),
      "text/html",
    );
    element.replaceChildren();
    for (const child of [...parsed.body.childNodes]) {
      const sanitized = sanitizeNode(child);
      if (sanitized) element.appendChild(sanitized);
    }
  }
  for (const element of document.querySelectorAll("[data-i18n-title]")) {
    element.setAttribute("title", translate(currentLang, element.dataset.i18nTitle));
  }
  for (const element of document.querySelectorAll("[data-i18n-aria-label]")) {
    element.setAttribute("aria-label", translate(currentLang, element.dataset.i18nAriaLabel));
  }
  for (const element of document.querySelectorAll("[data-i18n-placeholder]")) {
    element.setAttribute("placeholder", translate(currentLang, element.dataset.i18nPlaceholder));
  }
}

window.PVZGE_I18N = {
  ready: loadStrings().catch((error) => {
    console.error(error);
    table = {};
    return table;
  }),
  t(key) {
    return translate(currentLang, key);
  },
  async apply(lang) {
    await loadStrings();
    applyTranslations(lang);
    return currentLang;
  },
  current() {
    return currentLang;
  },
  normalizeLang,
  defaultLang: DEFAULT_LANG,
};
