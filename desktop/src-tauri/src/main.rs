use std::{
    fs,
    io::Write,
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};

use pvzge_i18n::{t as tr, Lang};
use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewWindowBuilder},
    AppHandle, Emitter, Manager, Webview, WebviewUrl, WebviewWindow, Wry,
};
use url::{Host, Url};

const HUB_LABEL: &str = "main";
const SITE_LABEL: &str = "site";
const GAME_LABEL: &str = "game";
const SETTINGS_LABEL: &str = "settings";
const SITE_URL: &str = "https://pvzge.com/";
const GAME_URL: &str = "https://play.pvzge.com/";
const GAME_HOST: &str = "play.pvzge.com";
const DEFAULT_LOCAL_URL: &str = "http://localhost:8080";
const DOCKER_CONTAINER: &str = "pvzge";
const DEFAULT_LANGUAGE: &str = "en";

/// Serializes settings persistence so `save_settings` and `set_language`
/// never interleave and overwrite each other's snapshot.
static SETTINGS_WRITE_LOCK: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Settings {
    startup: String,
    site_source: String,
    game_source: String,
    local_url: String,
    language: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            startup: "hub".to_owned(),
            site_source: "online".to_owned(),
            game_source: "online".to_owned(),
            local_url: DEFAULT_LOCAL_URL.to_owned(),
            language: DEFAULT_LANGUAGE.to_owned(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalInstallation {
    found: bool,
    running: bool,
    url: Option<String>,
    container: Option<String>,
    message: String,
}

fn loopback_key(host: Host<&str>) -> Option<&'static str> {
    match host {
        Host::Domain(host) if host.eq_ignore_ascii_case("localhost") => Some("loopback"),
        Host::Ipv4(address) if address.is_loopback() => Some("loopback"),
        Host::Ipv6(address) if address.is_loopback() => Some("loopback"),
        _ => None,
    }
}

fn is_loopback_url(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https") && url.host().and_then(loopback_key).is_some()
}

fn port_or_default(url: &Url) -> u16 {
    url.port_or_known_default().unwrap_or(0)
}

/// Two loopback URLs match when scheme, port and the loopback host family match.
/// "localhost", "127.0.0.1" and "[::1]" are treated as the same host.
fn same_loopback_origin(a: &Url, b: &Url) -> bool {
    if !matches!(a.scheme(), "http" | "https") || a.scheme() != b.scheme() {
        return false;
    }
    match (
        a.host().and_then(loopback_key),
        b.host().and_then(loopback_key),
    ) {
        (Some(a_key), Some(b_key)) => a_key == b_key && port_or_default(a) == port_or_default(b),
        _ => false,
    }
}

/// Compare two URLs ignoring only the fragment; identical navigations are skipped.
fn same_navigation_target(a: &Url, b: &Url) -> bool {
    a.scheme() == b.scheme()
        && a.host_str().map(|h| h.to_ascii_lowercase())
            == b.host_str().map(|h| h.to_ascii_lowercase())
        && port_or_default(a) == port_or_default(b)
        && a.path() == b.path()
        && a.query() == b.query()
}

fn normalize_language(value: &str) -> &'static str {
    Lang::from_code(value).code()
}

fn normalize_settings(mut settings: Settings) -> Result<Settings, String> {
    let lang = Lang::from_code(&settings.language);
    settings.language = normalize_language(&settings.language).to_owned();

    if !matches!(settings.startup.as_str(), "hub" | "site" | "game") {
        settings.startup = "hub".to_owned();
    }

    for source in [&mut settings.site_source, &mut settings.game_source] {
        if !matches!(source.as_str(), "online" | "local") {
            *source = "online".to_owned();
        }
    }

    let local_url = settings.local_url.trim();
    if local_url.is_empty() {
        settings.local_url = DEFAULT_LOCAL_URL.to_owned();
    } else {
        let url = Url::parse(local_url).map_err(|_| tr(lang, "err_local_invalid"))?;

        if !matches!(url.scheme(), "http" | "https") {
            return Err(tr(lang, "err_local_scheme"));
        }

        if !is_loopback_url(&url) {
            return Err(tr(lang, "err_local_loopback"));
        }

        if !url.username().is_empty() || url.password().is_some() {
            return Err(tr(lang, "err_local_credentials"));
        }

        settings.local_url = url.to_string();
    }

    Ok(settings)
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|directory| directory.join("settings.json"))
}

fn read_settings(app: &AppHandle) -> Settings {
    let Some(path) = settings_path(app) else {
        return Settings::default();
    };
    let Ok(contents) = fs::read_to_string(path) else {
        return Settings::default();
    };

    serde_json::from_str::<Settings>(&contents)
        .ok()
        .and_then(|settings| normalize_settings(settings).ok())
        .unwrap_or_default()
}

fn current_settings(app: &AppHandle) -> Settings {
    app.state::<Mutex<Settings>>()
        .lock()
        .map(|settings| settings.clone())
        .unwrap_or_default()
}

fn current_lang(app: &AppHandle) -> Lang {
    app.state::<Mutex<Settings>>()
        .lock()
        .map(|settings| Lang::from_code(&settings.language))
        .unwrap_or(Lang::En)
}

fn window_title(lang: Lang, key: &str) -> String {
    match key {
        "settings" => tr(lang, "window_title_settings"),
        "site" => tr(lang, "window_title_site"),
        "game" => tr(lang, "window_title_game"),
        _ => "PvZ2 Gardendless".to_owned(),
    }
}

fn write_settings(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let lang = Lang::from_code(&settings.language);

    let path = settings_path(app).ok_or_else(|| tr(lang, "err_config_dir"))?;

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| {
            tr(lang, "err_config_create").replace("{error}", &error.to_string())
        })?;
    }

    let mut contents = serde_json::to_string_pretty(settings)
        .map_err(|error| tr(lang, "err_serialize").replace("{error}", &error.to_string()))?;
    contents.push('\n');

    // Write to a temp file first, then atomically rename over the target so
    // an interrupted write never leaves a truncated settings file behind.
    let temporary = path.with_file_name("settings.json.tmp");
    fs::write(&temporary, &contents)
        .map_err(|error| tr(lang, "err_write").replace("{error}", &error.to_string()))?;
    if let Ok(file) = fs::File::open(&temporary) {
        let _ = file.sync_all();
    }
    fs::rename(&temporary, &path)
        .map_err(|error| tr(lang, "err_write").replace("{error}", &error.to_string()))?;
    Ok(())
}

fn apply_language(app: &AppHandle) -> tauri::Result<()> {
    let lang = current_lang(app);
    let menu = build_menu(app, lang)?;
    app.set_menu(menu.clone())?;

    for (label, window) in app.webview_windows() {
        let _ = window.set_title(&window_title(lang, &label));
        if label == SETTINGS_LABEL {
            let _ = window.hide_menu();
        } else {
            let _ = window.set_menu(menu.clone());
        }
    }

    // Let open webviews refresh their localized strings.
    let _ = app.emit("language-changed", lang.code());

    Ok(())
}

fn build_menu(app: &AppHandle, lang: Lang) -> tauri::Result<Menu<Wry>> {
    let home = MenuItemBuilder::with_id("home", tr(lang, "menu_home")).build(app)?;
    let site = MenuItemBuilder::with_id("site", tr(lang, "menu_site"))
        .accelerator("Ctrl+1")
        .build(app)?;
    let game = MenuItemBuilder::with_id("game", tr(lang, "menu_game"))
        .accelerator("Ctrl+2")
        .build(app)?;
    let settings = MenuItemBuilder::with_id("settings", tr(lang, "menu_settings"))
        .accelerator("Ctrl+Comma")
        .build(app)?;
    let quit = MenuItemBuilder::with_id("quit", tr(lang, "menu_quit"))
        .accelerator("Ctrl+Q")
        .build(app)?;

    let back = MenuItemBuilder::with_id("back", tr(lang, "menu_back"))
        .accelerator("Alt+Left")
        .build(app)?;
    let forward = MenuItemBuilder::with_id("forward", tr(lang, "menu_forward"))
        .accelerator("Alt+Right")
        .build(app)?;
    let reload = MenuItemBuilder::with_id("reload", tr(lang, "menu_reload"))
        .accelerator("F5")
        .build(app)?;
    let fullscreen = MenuItemBuilder::with_id("fullscreen", tr(lang, "menu_fullscreen"))
        .accelerator("F11")
        .build(app)?;
    let browser = MenuItemBuilder::with_id("browser", tr(lang, "menu_browser"))
        .accelerator("Ctrl+Shift+O")
        .build(app)?;
    let close_ads = MenuItemBuilder::with_id("close_ads", tr(lang, "menu_close_ads"))
        .accelerator("Ctrl+Shift+A")
        .build(app)?;

    let app_menu = SubmenuBuilder::new(app, "PvZ2 Gardendless")
        .item(&home)
        .item(&site)
        .item(&game)
        .separator()
        .item(&settings)
        .separator()
        .item(&quit)
        .build()?;

    let navigation_menu = SubmenuBuilder::new(app, tr(lang, "menu_navigation"))
        .item(&back)
        .item(&forward)
        .item(&reload)
        .separator()
        .item(&fullscreen)
        .item(&browser)
        .item(&close_ads)
        .build()?;

    Ok(MenuBuilder::new(app)
        .item(&app_menu)
        .item(&navigation_menu)
        .build()?)
}

fn resolve_url(settings: &Settings, kind: &str) -> Url {
    let (source, official) = if kind == GAME_LABEL {
        (&settings.game_source, GAME_URL)
    } else {
        (&settings.site_source, SITE_URL)
    };

    if source == "local" {
        if let Ok(url) = Url::parse(&settings.local_url) {
            return url;
        }
    }

    Url::parse(official).expect("URL oficial válida")
}

fn is_allowed_target(url: &Url, settings: &Settings) -> bool {
    if is_allowed_url(url) || is_allowed_embed(url) {
        return true;
    }

    if settings.site_source != "local" && settings.game_source != "local" {
        return false;
    }

    let Ok(local) = Url::parse(&settings.local_url) else {
        return false;
    };

    same_loopback_origin(url, &local)
}

/// Third-party services the site legitimately embeds (YouTube guides).
fn is_allowed_embed(url: &Url) -> bool {
    if url.scheme() != "https" {
        return false;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    let host = host.to_ascii_lowercase();
    ["youtube.com", "youtube-nocookie.com", "googlevideo.com"]
        .iter()
        .any(|domain| host == *domain || host.ends_with(&format!(".{domain}")))
}

/// Ad / analytics hosts we silently block instead of opening in the browser.
fn is_ad_host(url: &Url) -> bool {
    const AD_HOSTS: &[&str] = &[
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "google-analytics.com",
        "analytics.google.com",
        "googletagmanager.com",
        "fundingchoicesmessages.google.com",
        "adservice.google.com",
    ];
    url.host_str()
        .map(|host| {
            let host = host.to_ascii_lowercase();
            AD_HOSTS
                .iter()
                .any(|domain| host == *domain || host.ends_with(&format!(".{domain}")))
        })
        .unwrap_or(false)
}

// Sanitizes an untrusted download filename suggested by the page: keeps only
// safe characters, strips path components and control characters.
fn sanitize_download_name(name: &str) -> String {
    let file_name = name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(name)
        .trim_matches(['.', ' ']);

    let cleaned: String = file_name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .take(120)
        .collect();
    let cleaned = cleaned.trim_matches(['.', ' ']).to_owned();

    if cleaned.is_empty() || cleaned.chars().all(|c| c == '.') {
        "download".to_owned()
    } else {
        cleaned
    }
}

/// Reserve a unique destination atomically so concurrent downloads of the
/// same suggested name never clobber each other. The returned path is
/// created empty; the webview truncates/overwrites it with the content.
fn unique_download_path(directory: &Path, file_name: &str) -> Option<PathBuf> {
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("download")
        .to_owned();
    let extension = Path::new(file_name)
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| format!(".{extension}"))
        .unwrap_or_default();

    for counter in 0..1000u32 {
        let name = if counter == 0 {
            file_name.to_owned()
        } else {
            format!("{stem} ({counter}){extension}")
        };
        let candidate = directory.join(name);
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&candidate)
        {
            Ok(_) => return Some(candidate),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return None,
        }
    }

    None
}

fn toast_script(message: &str) -> String {
    let payload = serde_json::to_string(message).unwrap_or_else(|_| "\"download\"".to_string());
    format!(
        r#"(() => {{ const existing = document.getElementById('pvzge-download-toast'); if (existing) existing.remove(); const box = document.createElement('div'); box.id = 'pvzge-download-toast'; box.textContent = {payload}; box.style.cssText = 'position:fixed;bottom:28px;right:28px;z-index:2147483647;max-width:min(420px,80vw);padding:10px 14px;border-radius:10px;background:rgba(9,24,15,0.94);color:#dff5cb;font:13px/1.45 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,0.35);pointer-events:none;white-space:pre-wrap;word-break:break-word'; document.body.appendChild(box); setTimeout(() => box.remove(), 6000); }})();"#
    )
}

fn show_download_toast(webview: &Webview<Wry>, lang: Lang, success: bool, path: Option<PathBuf>) {
    let message = match (success, path) {
        (true, Some(path)) => {
            tr(lang, "download_saved").replace("{path}", &path.display().to_string())
        }
        (true, None) => tr(lang, "download_done"),
        (false, _) => tr(lang, "download_failed"),
    };
    let _ = webview.eval(&toast_script(&message));
}

fn handle_download(webview: Webview<Wry>, event: DownloadEvent<'_>) -> bool {
    match event {
        DownloadEvent::Requested { url, destination } => {
            if !matches!(url.scheme(), "http" | "https" | "blob" | "data") {
                return false;
            }

            let name = destination
                .file_name()
                .and_then(|name| name.to_str())
                .map(sanitize_download_name)
                .unwrap_or_else(|| "download".to_owned());

            let mut directory = webview.app_handle().path().download_dir().ok();
            if let Some(dir) = directory.as_ref() {
                if fs::create_dir_all(dir).is_err() {
                    directory = None;
                }
            }
            let directory = directory.unwrap_or_else(std::env::temp_dir);
            match unique_download_path(&directory, &name) {
                Some(path) => {
                    *destination = path;
                }
                None => {
                    *destination = directory.join(&name);
                }
            }
            true
        }
        DownloadEvent::Finished { path, success, .. } => {
            let lang = current_lang(webview.app_handle());
            show_download_toast(&webview, lang, success, path);
            true
        }
        _ => true,
    }
}

// Keep embedded content (YouTube, ads and other third-party iframes) working.
// Top-level navigation is constrained in the click handler and checked again
// after each page load. The configured local origin is injected so only that
// origin (and equivalent loopback spellings) is treated as internal.
fn external_link_guard(local_url: &Url) -> String {
    let local_origin = serde_json::to_string(local_url.as_str())
        .unwrap_or_else(|_| "\"http://localhost:8080/\"".to_owned());
    r#"
const LOCAL_ORIGIN = PLACEHOLDER;

(() => {
  const isPvzge = (hostname) =>
    hostname === "pvzge.com" || hostname.endsWith(".pvzge.com");

  const isLoopback = (hostname) =>
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]";

  const localUrl = new URL(LOCAL_ORIGIN);
  const loopbackKey = (hostname) =>
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
      ? "loopback"
      : null;
  const sameLocalOrigin = (url) =>
    (url.protocol === "http:" || url.protocol === "https:") &&
    loopbackKey(url.hostname) !== null &&
    loopbackKey(localUrl.hostname) !== null &&
    url.protocol === localUrl.protocol &&
    url.port === localUrl.port;

  const isInternal = (url) => {
    if (url.protocol === "https:" && isPvzge(url.hostname)) {
      return (
        (url.hostname === "play.pvzge.com") ===
        (window.location.hostname === "play.pvzge.com")
      );
    }

    return sameLocalOrigin(url);
  };

  const routeLink = (event) => {
    if (event.defaultPrevented) return;

    const target = event.target;
    if (!target || typeof target.closest !== "function") return;

    const anchor = target.closest("a[href]");
    if (!anchor || anchor.hasAttribute("download")) return;

    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:" &&
      url.protocol !== "mailto:"
    ) {
      return;
    }

    if (isInternal(url)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    window.open(url.href, "_blank", "noopener,noreferrer");
  };

  document.addEventListener("click", routeLink, true);
  document.addEventListener("auxclick", routeLink, true);
})();
"#
    .replace("PLACEHOLDER", &local_origin)
}

// Cloudflare Rocket Loader executes the game's inline bootstrap in a context
// where relative import() specifiers do not resolve on WebKitGTK, so the game
// stays on a blank canvas. Run the same bootstrap with absolute URLs once the
// page is ready.
const GAME_BOOTSTRAP: &str = r##"
(() => {
  let scheduled = false;

  const boot = () => {
    if (window.cc || window.audioEngine || window.__pvzgeDesktopBoot) return;

    const base = document.baseURI;
    if (!base || !/\/releases\/[^/]+\/$/.test(base)) return;
    if (typeof System === "undefined" || !System.import) return;

    window.__pvzgeDesktopBoot = true;

    import(base + "game-audio.js")
      .then((audio) => audio.initializeGameAudio())
      .then(() => import(base + "resource-codec-avif-support.js"))
      .then((runtime) =>
        System.import("cc").then((engine) => {
          runtime.registerAvifSupport(engine);
          return System.import(base + "index.js");
        }),
      )
      .catch((error) =>
        console.error("[pvzge-desktop] falha ao iniciar o jogo:", error),
      );
  };

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(boot, 3000);
  };

  if (document.readyState === "complete") schedule();
  else addEventListener("load", schedule, { once: true });
})();
"##;

// Removes the AdSense frames the game page injects. Exposed through the
// "Fechar anúncio" menu item so the user decides when to clear the banner.
// The sweep runs again on DOM changes because AdSense re-inserts the vignette.
const CLOSE_ADS: &str = r#"
(() => {
  const adHosts = [
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "adservice.google.com",
    "fundingchoicesmessages.google.com",
    "googletagservices.com",
  ];

  const isAdUrl = (value) => {
    try {
      const url = new URL(value, location.href);
      return adHosts.some(
        (host) => url.hostname === host || url.hostname.endsWith("." + host),
      );
    } catch {
      return false;
    }
  };

  const remove = (element) => {
    if (!element || !element.isConnected) return;
    let target = element;
    const parent = target.parentElement;
    if (parent && parent !== document.body && parent.children.length === 1) {
      target = parent;
    }
    target.remove();
  };

  const sweep = () => {
    const selectors = [
      "ins.adsbygoogle",
      ".adsbygoogle",
      '[id^="google_ads"]',
      '[id^="aswift"]',
      '[id^="googlefc"]',
      '[id*="vignette" i]',
      '[class*="vignette" i]',
      "[data-google-query-id]",
      "[data-ad-client]",
      "[data-ad-slot]",
      ".google-auto-placed",
    ];
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        remove(element);
      }
    }

    const viewport = window.innerWidth * window.innerHeight;
    for (const frame of document.querySelectorAll("iframe")) {
      const src = frame.src || "";
      if (src && isAdUrl(src)) {
        remove(frame);
        continue;
      }
      if (!src || src.startsWith("about:") || !/^https?:/i.test(src)) continue;

      let host = "";
      try {
        host = new URL(src).hostname;
      } catch {
        continue;
      }
      if (host === location.hostname || host.endsWith(".pvzge.com")) continue;

      const rect = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      const coversScreen = rect.width * rect.height > viewport * 0.4;
      if (coversScreen && (style.position === "fixed" || style.position === "absolute")) {
        remove(frame);
      }
    }

    for (const element of document.querySelectorAll("body > div, body > ins")) {
      const id = element.id || "";
      const className = String(element.className || "");
      if (/^(google|aswift)/i.test(id) || /adsbygoogle|vignette/i.test(className)) {
        remove(element);
      }
    }
  };

  sweep();

  if (!window.__pvzgeAdsClosed) {
    window.__pvzgeAdsClosed = true;
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        sweep();
      }, 400);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  const styleId = "pvzge-desktop-ad-cleanup";
  if (!document.getElementById(styleId)) {
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent =
      "ins.adsbygoogle,.adsbygoogle,[id^=\"google_ads\"],[id^=\"aswift\"],"
      + "[id*=\"vignette\" i],[class*=\"vignette\" i],.google-auto-placed"
      + "{display:none !important;visibility:hidden !important;}";
    document.head.appendChild(style);
  }
})();
"#;

fn is_pvzge_host(host: &str) -> bool {
    let host = host.to_ascii_lowercase();
    host == "pvzge.com" || host.ends_with(".pvzge.com")
}

fn is_allowed_url(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().map(is_pvzge_host).unwrap_or(false)
}

fn try_spawn(command: &str, url: &str) -> bool {
    Command::new(command)
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

fn open_external(url: &Url) -> bool {
    if !matches!(url.scheme(), "http" | "https" | "mailto") {
        return false;
    }

    try_spawn("xdg-open", url.as_str()) || try_spawn("gio", url.as_str())
}

fn docker_output(args: &[&str]) -> Option<String> {
    let mut child = Command::new("docker")
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;

    let deadline = Instant::now() + Duration::from_secs(3);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if !status.success() {
                    return None;
                }
                let mut output = String::new();
                use std::io::Read as _;
                child.stdout.take()?.read_to_string(&mut output).ok()?;
                return Some(output);
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(_) => return None,
        }
    }
}

/// Pick the pvzge container from a `docker ps -a` listing, if any.
fn select_container(listing: &str) -> Option<String> {
    let mut fallback = None;
    for line in listing.lines() {
        let mut columns = line.split('\t');
        let name = columns.next().unwrap_or_default().trim();
        let image = columns.next().unwrap_or_default().trim();
        if name == DOCKER_CONTAINER {
            return Some(name.to_owned());
        }
        if fallback.is_none() && (image.contains("pvzge") || name.contains("pvzge")) {
            fallback = Some(name.to_owned());
        }
    }
    fallback
}

fn http_probe(port: u16) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(600)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(600)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(600)));

    if stream
        .write_all(b"GET / HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n\r\n")
        .is_err()
    {
        return false;
    }

    use std::io::Read as _;
    let mut body = Vec::new();
    let mut chunk = [0u8; 2048];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                body.extend_from_slice(&chunk[..n]);
                if body.len() >= 16 * 1024 {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    let text = String::from_utf8_lossy(&body).to_lowercase();
    text.contains("gardendless") || text.contains("pvzge")
}

fn probe_local_ports(ports: &[u16]) -> Option<u16> {
    ports.iter().copied().find(|&port| http_probe(port))
}

fn detect_local_installation_impl(lang: Lang) -> LocalInstallation {
    let listing = docker_output(&["ps", "-a", "--format", "{{.Names}}\t{{.Image}}"]);
    let container = listing.as_deref().and_then(select_container);

    if let Some(name) = container {
        let Some(inspect) = docker_output(&["inspect", &name]) else {
            return LocalInstallation {
                found: true,
                running: false,
                url: None,
                container: Some(name),
                message: tr(lang, "docker_no_details"),
            };
        };

        let Ok(data) = serde_json::from_str::<serde_json::Value>(&inspect) else {
            return LocalInstallation {
                found: true,
                running: false,
                url: None,
                container: Some(name),
                message: tr(lang, "docker_parse"),
            };
        };

        let info = data.get(0);
        let running = info
            .and_then(|value| value.pointer("/State/Status"))
            .and_then(|value| value.as_str())
            .map(|status| status == "running")
            .unwrap_or(false);
        let network_mode = info
            .and_then(|value| value.pointer("/HostConfig/NetworkMode"))
            .and_then(|value| value.as_str())
            .unwrap_or_default();
        let published_port = info
            .and_then(|value| value.pointer("/HostConfig/PortBindings/80~1tcp/0/HostPort"))
            .and_then(|value| value.as_str())
            .and_then(|value| value.parse::<u16>().ok());
        let port = published_port.or(if network_mode == "host" {
            Some(80)
        } else {
            None
        });

        if let Some(port) = port {
            let url = format!("http://localhost:{port}/");
            let reachable = TcpStream::connect_timeout(
                &SocketAddr::from(([127, 0, 0, 1], port)),
                Duration::from_millis(350),
            )
            .is_ok();
            let message = if !running {
                tr(lang, "docker_stopped").replace("{name}", &name)
            } else if reachable {
                tr(lang, "docker_running").replace("{url}", &url)
            } else {
                tr(lang, "docker_not_running")
                    .replace("{name}", &name)
                    .replace("{port}", &port.to_string())
            };

            return LocalInstallation {
                found: true,
                running,
                url: Some(url),
                container: Some(name),
                message,
            };
        }

        let message = tr(lang, "docker_no_port").replace("{name}", &name);
        return LocalInstallation {
            found: true,
            running,
            url: None,
            container: Some(name),
            message,
        };
    }

    if let Some(port) = probe_local_ports(&[8080, 80]) {
        let url = format!("http://localhost:{port}/");
        return LocalInstallation {
            found: true,
            running: true,
            url: Some(url.clone()),
            container: None,
            message: tr(lang, "local_found").replace("{url}", &url),
        };
    }

    LocalInstallation {
        found: false,
        running: false,
        url: None,
        container: None,
        message: tr(lang, "local_none"),
    }
}

fn focused_webview(app: &AppHandle) -> Option<WebviewWindow> {
    app.webview_windows()
        .into_values()
        .find(|window| window.is_focused().unwrap_or(false))
}

fn active_remote_window(app: &AppHandle) -> Option<WebviewWindow> {
    focused_webview(app).filter(|window| matches!(window.label(), SITE_LABEL | GAME_LABEL))
}

fn open_hub(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(HUB_LABEL) {
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(app, HUB_LABEL, WebviewUrl::App("index.html".into()))
        .title("PvZ2 Gardendless")
        .inner_size(1000.0, 780.0)
        .min_inner_size(760.0, 620.0)
        .center()
        .build()?;

    if let Some(menu) = app.menu() {
        let _ = window.set_menu(menu);
    }

    Ok(())
}

fn show_settings(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }

    let window =
        WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("settings.html".into()))
            .title(window_title(current_lang(app), "settings"))
            .inner_size(820.0, 900.0)
            .min_inner_size(640.0, 600.0)
            .center()
            .build()?;

    let _ = window.hide_menu();
    let _ = window.set_focus();
    Ok(())
}

fn open_remote(app: &AppHandle, kind: &str, navigate_to: Option<Url>) -> tauri::Result<()> {
    let label = match kind {
        SITE_LABEL => SITE_LABEL,
        GAME_LABEL => GAME_LABEL,
        _ => return Err(tauri::Error::InvalidWebviewUrl("unknown section")),
    };
    let title = window_title(
        current_lang(app),
        if label == SITE_LABEL { "site" } else { "game" },
    );

    let settings = current_settings(app);
    let url = navigate_to
        .filter(|candidate| is_allowed_target(candidate, &settings))
        .unwrap_or_else(|| resolve_url(&settings, label));

    if let Some(window) = app.get_webview_window(label) {
        if window
            .url()
            .map(|current| !same_navigation_target(&current, &url))
            .unwrap_or(true)
        {
            let _ = window.navigate(url);
        }
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }

    let nav_app = app.clone();
    let new_window_app = app.clone();
    let load_app = app.clone();
    let load_label = label.to_string();

    // The bootstrap is harmless on regular pages: it only runs when the
    // document base points at a game release directory.
    let local_origin = Url::parse(&settings.local_url)
        .unwrap_or_else(|_| Url::parse(DEFAULT_LOCAL_URL).expect("default local URL is valid"));
    let mut init_script = external_link_guard(&local_origin);
    init_script.push_str(GAME_BOOTSTRAP);

    let window = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title(title)
        .inner_size(1280.0, 800.0)
        .min_inner_size(900.0, 600.0)
        .center()
        .initialization_script(&init_script)
        .on_page_load(move |_webview, payload| {
            if payload.event() != PageLoadEvent::Finished {
                return;
            }

            let settings = current_settings(&load_app);
            if is_allowed_target(payload.url(), &settings) {
                return;
            }

            open_external(payload.url());
            if let Some(window) = load_app.get_webview_window(&load_label) {
                let _ = window.navigate(resolve_url(&settings, &load_label));
            }
        })
        .on_download(handle_download)
        .on_navigation(move |url| {
            let settings = current_settings(&nav_app);
            if is_allowed_target(url, &settings) {
                true
            } else {
                if !is_ad_host(url) {
                    open_external(url);
                }
                false
            }
        })
        .on_new_window(move |url, _features| {
            let settings = current_settings(&new_window_app);
            if is_allowed_target(&url, &settings) {
                let kind = if url.host_str() == Some(GAME_HOST) {
                    GAME_LABEL
                } else if is_loopback_url(&url) {
                    if resolve_url(&settings, SITE_LABEL).origin() == url.origin() {
                        SITE_LABEL
                    } else {
                        GAME_LABEL
                    }
                } else {
                    SITE_LABEL
                };
                let handle = new_window_app.clone();
                let requested = url.clone();
                let _ = new_window_app.run_on_main_thread(move || {
                    let _ = open_remote(&handle, kind, Some(requested));
                });
            } else {
                open_external(&url);
            }

            NewWindowResponse::Deny
        })
        .build()?;

    if let Some(menu) = app.menu() {
        let _ = window.set_menu(menu);
    }

    Ok(())
}

fn sync_remote_windows(app: &AppHandle) {
    let settings = current_settings(app);
    for kind in [SITE_LABEL, GAME_LABEL] {
        let Some(window) = app.get_webview_window(kind) else {
            continue;
        };
        let target = resolve_url(&settings, kind);
        if window
            .url()
            .map(|current| !same_navigation_target(&current, &target))
            .unwrap_or(false)
        {
            let _ = window.navigate(target);
        }
    }
}

fn on_menu_event(app: &AppHandle, id: &str) {
    match id {
        "home" => {
            let _ = open_hub(app);
        }
        "site" => {
            let _ = open_remote(app, SITE_LABEL, None);
        }
        "game" => {
            let _ = open_remote(app, GAME_LABEL, None);
        }
        "settings" => {
            let _ = show_settings(app);
        }
        "back" => {
            if let Some(window) = active_remote_window(app) {
                let _ = window.eval("history.back()");
            }
        }
        "forward" => {
            if let Some(window) = active_remote_window(app) {
                let _ = window.eval("history.forward()");
            }
        }
        "reload" => {
            if let Some(window) = active_remote_window(app) {
                let _ = window.eval("location.reload()");
            }
        }
        "fullscreen" => {
            if let Some(window) = active_remote_window(app) {
                let fullscreen = window.is_fullscreen().unwrap_or(false);
                let _ = window.set_fullscreen(!fullscreen);
            }
        }
        "browser" => {
            if let Some(window) = active_remote_window(app) {
                if let Ok(url) = window.url() {
                    if !open_external(&url) {
                        let lang = current_lang(app);
                        let _ = window.eval(&toast_script(&tr(lang, "open_failed")));
                    }
                }
            }
        }
        "close_ads" => {
            let target = active_remote_window(app).or_else(|| app.get_webview_window(GAME_LABEL));
            if let Some(window) = target {
                let _ = window.eval(CLOSE_ADS);
            }
        }
        "quit" => {
            app.exit(0);
        }
        _ => {}
    }
}

#[tauri::command]
fn open_section(app: AppHandle, section: String) -> Result<(), String> {
    match section.as_str() {
        SITE_LABEL => open_remote(&app, SITE_LABEL, None).map_err(|error| error.to_string()),
        GAME_LABEL => open_remote(&app, GAME_LABEL, None).map_err(|error| error.to_string()),
        _ => Err(tr(current_lang(&app), "err_unknown_section").replace("{section}", &section)),
    }
}

#[tauri::command]
fn open_settings(app: AppHandle) -> Result<(), String> {
    show_settings(&app).map_err(|error| error.to_string())
}

#[tauri::command]
fn close_settings(app: AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.close();
    }
}

#[tauri::command]
fn get_settings(state: tauri::State<'_, Mutex<Settings>>) -> Settings {
    state
        .lock()
        .map(|settings| settings.clone())
        .unwrap_or_default()
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    state: tauri::State<'_, Mutex<Settings>>,
    settings: Settings,
) -> Result<Settings, String> {
    let _guard = SETTINGS_WRITE_LOCK
        .lock()
        .map_err(|error| error.to_string())?;
    let settings = normalize_settings(settings)?;
    write_settings(&app, &settings)?;

    if let Ok(mut guard) = state.lock() {
        *guard = settings.clone();
    }
    sync_remote_windows(&app);
    let _ = apply_language(&app);

    Ok(settings)
}

#[tauri::command]
fn set_language(
    app: AppHandle,
    state: tauri::State<'_, Mutex<Settings>>,
    language: String,
) -> Result<(), String> {
    let _guard = SETTINGS_WRITE_LOCK
        .lock()
        .map_err(|error| error.to_string())?;
    let mut settings = current_settings(&app);
    settings.language = normalize_language(&language).to_owned();

    // Persist first; only apply in-memory if the write succeeds so the UI
    // never shows a language that was not saved.
    write_settings(&app, &settings)?;
    if let Ok(mut guard) = state.lock() {
        *guard = settings.clone();
    }
    let _ = apply_language(&app);
    Ok(())
}

#[tauri::command]
fn detect_local_installation(state: tauri::State<'_, Mutex<Settings>>) -> LocalInstallation {
    let lang = state
        .lock()
        .map(|settings| Lang::from_code(&settings.language))
        .unwrap_or(Lang::En);
    detect_local_installation_impl(lang)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_pvzge_https_urls() {
        for address in [
            "https://pvzge.com/",
            "https://www.pvzge.com/en/",
            "https://play.pvzge.com/",
            "https://cdn.pvzge.com/assets/app.js",
        ] {
            let url = Url::parse(address).expect("URL de teste válida");
            assert!(is_allowed_url(&url), "{address} deveria ser permitida");
        }
    }

    #[test]
    fn rejects_untrusted_or_insecure_urls() {
        for address in [
            "http://pvzge.com/",
            "https://pvzge.com.evil.example/",
            "https://notpvzge.com/",
            "https://evil-pvzge.com/",
            "javascript:alert(1)",
            "file:///etc/passwd",
        ] {
            let url = Url::parse(address).expect("URL de teste válida");
            assert!(!is_allowed_url(&url), "{address} deveria ser rejeitada");
        }
    }

    #[test]
    fn normalizes_local_settings() {
        let settings = Settings {
            startup: "site".to_owned(),
            site_source: "local".to_owned(),
            game_source: "online".to_owned(),
            local_url: " http://localhost:1607 ".to_owned(),
            language: "pt".to_owned(),
        };

        let normalized = normalize_settings(settings).expect("configuração válida");
        assert_eq!(normalized.local_url, "http://localhost:1607/");
    }

    #[test]
    fn rejects_non_loopback_local_url() {
        let settings = Settings {
            local_url: "http://192.168.1.10:8080/".to_owned(),
            ..Settings::default()
        };

        assert!(normalize_settings(settings).is_err());
    }

    #[test]
    fn resolves_local_game_and_online_site() {
        let settings = Settings {
            game_source: "local".to_owned(),
            local_url: "http://localhost:1607/".to_owned(),
            ..Settings::default()
        };

        assert_eq!(
            resolve_url(&settings, GAME_LABEL).as_str(),
            "http://localhost:1607/"
        );
        assert_eq!(resolve_url(&settings, SITE_LABEL).as_str(), SITE_URL);
    }

    #[test]
    fn selects_pzvge_container_from_listing() {
        let listing = "other\tlexx/other:latest\npvzge\tgaozih/pvzge:latest\n";
        assert_eq!(select_container(listing).as_deref(), Some("pvzge"));

        let fallback = "sidecar\tregistry/pvzge-sidecar:latest\nother\tnope:latest\n";
        assert_eq!(select_container(fallback).as_deref(), Some("sidecar"));

        assert_eq!(select_container("alpha\text/a:latest\n"), None);
    }

    #[test]
    fn sanitizes_download_names() {
        assert_eq!(sanitize_download_name("../../etc/passwd"), "passwd");
        assert_eq!(
            sanitize_download_name("C:\\Users\\me\\export.json"),
            "export.json"
        );
        assert_eq!(
            sanitize_download_name("profile (1).json"),
            "profile _1_.json"
        );
        assert_eq!(sanitize_download_name("..."), "download");
        assert_eq!(sanitize_download_name(""), "download");
        assert_eq!(
            sanitize_download_name("weird <>:|?.json"),
            "weird _____.json"
        );
    }

    #[test]
    fn loopback_origins_match_across_spellings() {
        let a = Url::parse("http://localhost:1607/").unwrap();
        let b = Url::parse("http://127.0.0.1:1607/x").unwrap();
        let c = Url::parse("http://localhost:9999/").unwrap();
        let d = Url::parse("http://example.com:1607/").unwrap();
        assert!(same_loopback_origin(&a, &b));
        assert!(!same_loopback_origin(&a, &c));
        assert!(!same_loopback_origin(&a, &d));
    }

    #[test]
    fn navigation_targets_ignore_fragment() {
        let a = Url::parse("https://pvzge.com/en/#section").unwrap();
        let b = Url::parse("https://pvzge.com/en/").unwrap();
        let c = Url::parse("https://pvzge.com/en/other").unwrap();
        assert!(same_navigation_target(&a, &b));
        assert!(!same_navigation_target(&a, &c));
    }

    #[test]
    fn allows_configured_local_origin_only_when_enabled() {
        let online = Settings::default();
        let local = Settings {
            game_source: "local".to_owned(),
            local_url: "http://localhost:1607/".to_owned(),
            ..Settings::default()
        };
        let url = Url::parse("http://localhost:1607/play/").expect("URL válida");

        assert!(!is_allowed_target(&url, &online));
        assert!(is_allowed_target(&url, &local));
        assert!(!is_allowed_target(
            &Url::parse("http://localhost:9999/").expect("URL válida"),
            &local
        ));
    }

    #[test]
    #[ignore = "requer Docker com o container pvzge instalado"]
    fn detects_docker_container() {
        let installation = detect_local_installation_impl(Lang::En);
        println!("{installation:?}");
        assert!(installation.found);
    }
}

fn main() {
    // WebKitGTK 2.x on GTK3 cannot create a GL context on some Wayland setups,
    // which disables WebGL and stops the game from rendering. XWayland pro-
    // vides the required GL support. Set GDK_BACKEND=wayland to opt out.
    if std::env::var_os("GDK_BACKEND").is_none() && std::env::var_os("WAYLAND_DISPLAY").is_some() {
        std::env::set_var("GDK_BACKEND", "x11");
    }

    let initial_section = std::env::args()
        .skip(1)
        .find_map(|argument| match argument.as_str() {
            "--site" => Some(SITE_LABEL),
            "--game" => Some(GAME_LABEL),
            _ => None,
        });

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_section,
            open_settings,
            close_settings,
            get_settings,
            save_settings,
            set_language,
            detect_local_installation
        ])
        .setup(move |app| {
            let startup_settings = read_settings(app.handle());
            app.manage(Mutex::new(startup_settings.clone()));

            apply_language(app.handle())?;

            app.on_menu_event(|app, event| {
                on_menu_event(app, event.id().as_ref());
            });

            match initial_section {
                Some(section) => {
                    open_remote(app.handle(), section, None)?;
                }
                None => match startup_settings.startup.as_str() {
                    SITE_LABEL => {
                        open_remote(app.handle(), SITE_LABEL, None)?;
                    }
                    GAME_LABEL => {
                        open_remote(app.handle(), GAME_LABEL, None)?;
                    }
                    _ => {
                        open_hub(app.handle())?;
                    }
                },
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o PvZ2 Gardendless Desktop");
}
