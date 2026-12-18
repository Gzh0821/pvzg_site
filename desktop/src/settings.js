const invoke =
  window.__TAURI__?.core?.invoke ??
  window.__TAURI_INTERNALS__?.invoke;

const i18n = window.PVZGE_I18N;
const t = (key) => (i18n ? i18n.t(key) : key);

const form = document.querySelector("#settings-form");
form.inert = true;
const localUrl = document.querySelector("#local-url");
const detectButton = document.querySelector("#detect");
const detectStatus = document.querySelector("#detect-status");
const saveButton = document.querySelector("#save");
const saveStatus = document.querySelector("#save-status");
const cancelButton = document.querySelector("#cancel");
const languageSelect = document.querySelector("#language");

function describeError(error) {
  if (typeof error === "string") return error;
  if (error && typeof error.message === "string") return error.message;
  return t("settings_save_failed");
}

function setStatus(element, message, kind = "") {
  element.textContent = message;
  element.classList.toggle("is-ok", kind === "ok");
  element.classList.toggle("is-warn", kind === "warn");
  element.classList.toggle("is-error", kind === "error");
}

function setRadio(name, value) {
  const input = form.querySelector(
    `input[name="${name}"][value="${value}"]`,
  );
  if (input) input.checked = true;
}

function radioValue(name) {
  const input = form.querySelector(`input[name="${name}"]:checked`);
  return input ? input.value : "";
}

function readForm() {
  return {
    startup: radioValue("startup") || "hub",
    siteSource: radioValue("siteSource") || "online",
    gameSource: radioValue("gameSource") || "online",
    localUrl: localUrl.value.trim(),
    language: languageSelect ? languageSelect.value : "en",
  };
}

async function applyLanguage(lang) {
  if (!i18n) return;
  await i18n.apply(lang);
  document.title = t("settings_window_title");
}

async function loadSettings() {
  try {
    await i18n?.ready;
  } catch {
    // Keep the static (English) markup if the catalog cannot be loaded.
  }

  if (typeof invoke !== "function") {
    setStatus(saveStatus, t("tauri_missing"), "error");
    return;
  }

  try {
    const settings = await invoke("get_settings");
    await applyLanguage(settings?.language);
    if (languageSelect) {
      languageSelect.value = i18n ? i18n.normalizeLang(settings.language) : "en";
    }
    setRadio("startup", settings.startup);
    setRadio("siteSource", settings.siteSource);
    setRadio("gameSource", settings.gameSource);
    localUrl.value = settings.localUrl;
    form.inert = false;
  } catch (error) {
    setStatus(saveStatus, describeError(error), "error");
    form.inert = false;
  }
}

async function persistLanguage(lang) {
  if (typeof invoke !== "function") return false;
  try {
    await invoke("set_language", { language: lang });
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (typeof invoke !== "function") {
    setStatus(saveStatus, t("tauri_missing"), "error");
    return;
  }

  saveButton.disabled = true;
  setStatus(saveStatus, t("settings_saving"));

  try {
    const saved = await invoke("save_settings", {
      settings: readForm(),
    });
    localUrl.value = saved.localUrl;
    if (languageSelect) languageSelect.value = saved.language;
    await applyLanguage(saved.language);
    setStatus(saveStatus, t("settings_saved"), "ok");
    window.setTimeout(() => {
      invoke("close_settings").catch(() => {});
    }, 650);
  } catch (error) {
    setStatus(saveStatus, describeError(error), "error");
  } finally {
    saveButton.disabled = false;
  }
});

detectButton.addEventListener("click", async () => {
  if (typeof invoke !== "function") {
    setStatus(detectStatus, t("tauri_missing"), "error");
    return;
  }

  detectButton.disabled = true;
  setStatus(detectStatus, t("detect_running"));

  try {
    const result = await invoke("detect_local_installation");
    if (result.url) {
      localUrl.value = result.url;
    }

    const kind = result.found
      ? result.running && result.url
        ? "ok"
        : "warn"
      : "error";
    setStatus(detectStatus, result.message, kind);
  } catch (error) {
    setStatus(
      detectStatus,
      `${t("detect_failed")}${describeError(error)}`,
      "error",
    );
  } finally {
    detectButton.disabled = false;
  }
});

cancelButton.addEventListener("click", () => {
  if (typeof invoke === "function") {
    invoke("close_settings").catch(() => {});
  }
});

languageSelect?.addEventListener("change", async () => {
  const previous = i18n ? i18n.current() : "en";
  const lang = languageSelect.value;
  const ok = await persistLanguage(lang);
  if (ok) {
    await applyLanguage(lang);
  } else {
    languageSelect.value = previous;
    await applyLanguage(previous);
    setStatus(saveStatus, t("settings_save_failed"), "error");
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && typeof invoke === "function") {
    event.preventDefault();
    invoke("close_settings").catch(() => {});
  }
});

const tauriEvent = window.__TAURI__?.event;
tauriEvent?.listen?.("language-changed", (event) => {
  const lang = i18n ? i18n.normalizeLang(event.payload) : "en";
  if (languageSelect) languageSelect.value = lang;
  applyLanguage(lang).catch(console.error);
});

loadSettings();
