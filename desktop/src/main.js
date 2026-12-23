const connection = document.querySelector("#connection");
const connectionLabel = document.querySelector("#connection-label");
const toast = document.querySelector("#toast");
const settingsButton = document.querySelector("#open-settings");
const buttons = [...document.querySelectorAll("[data-section]")];

let currentSettings = null;

const invoke =
  window.__TAURI__?.core?.invoke ??
  window.__TAURI_INTERNALS__?.invoke;

const i18n = window.PVZGE_I18N;
const t = (key) => (i18n ? i18n.t(key) : key);

let toastTimer;

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");

  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 4200);
}

function updateConnection() {
  const online = navigator.onLine;
  connection.classList.toggle("is-online", online);
  connection.classList.toggle("is-offline", !online);
  connectionLabel.textContent = online
    ? t("connection_online")
    : t("connection_offline");
}

async function openSection(section) {
  const source =
    section === "game"
      ? currentSettings?.gameSource
      : currentSettings?.siteSource;
  const isLocal = source === "local";
  if (!navigator.onLine && !isLocal) {
    showToast(t("toast_offline"), true);
    return;
  }

  if (typeof invoke !== "function") {
    showToast(t("toast_no_tauri"), true);
    return;
  }

  const button = buttons.find(
    (item) => item.dataset.section === section,
  );
  const label = button?.querySelector("span");
  const originalLabel = label?.textContent;

  if (button) {
    button.disabled = true;
  }
  if (label) {
    label.textContent = section === "game" ? t("opening_game") : t("opening_site");
  }

  try {
    await invoke("open_section", { section });
  } catch (error) {
    console.error(error);
    showToast(t("toast_open_failed"), true);
  } finally {
    if (button) {
      button.disabled = false;
    }
    if (label && originalLabel) {
      label.textContent = originalLabel;
    }
  }
}

for (const button of buttons) {
  button.addEventListener("click", () => {
    openSection(button.dataset.section).catch((error) => {
      console.error(error);
      showToast(t("toast_unexpected"), true);
    });
  });
}

settingsButton?.addEventListener("click", async () => {
  if (typeof invoke !== "function") {
    showToast(t("toast_no_tauri"), true);
    return;
  }

  try {
    await invoke("open_settings");
  } catch (error) {
    console.error(error);
    showToast(t("toast_settings_failed"), true);
  }
});

async function initLanguage() {
  try {
    await i18n?.ready;
    if (typeof invoke === "function") {
      const settings = await invoke("get_settings");
      currentSettings = settings;
      if (i18n) {
        await i18n.apply(settings?.language);
      }
    } else if (i18n) {
      await i18n.apply(i18n.defaultLang);
    }
  } catch (error) {
    console.error(error);
    if (i18n) {
      await i18n.apply(i18n.defaultLang);
    }
  } finally {
    updateConnection();
  }
}

window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);

const tauriEvent = window.__TAURI__?.event;
tauriEvent?.listen?.("language-changed", async (event) => {
  if (typeof invoke === "function") {
    try {
      currentSettings = await invoke("get_settings");
    } catch (error) {
      console.error(error);
    }
  }
  i18n?.apply(event.payload).then(updateConnection).catch(console.error);
});

initLanguage();
