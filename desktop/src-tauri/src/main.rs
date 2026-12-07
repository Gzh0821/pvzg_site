use std::{
    fs,
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::Duration,
};

use pvzge_i18n::{t as tr, Lang};
use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewWindowBuilder},
    AppHandle, Manager, Webview, WebviewUrl, WebviewWindow, Wry,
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

fn is_loopback_url(url: &Url) -> bool {
    if !matches!(url.scheme(), "http" | "https") {
        return false;
    }

    match url.host() {
        Some(Host::Domain(host)) => host.eq_ignore_ascii_case("localhost"),
        Some(Host::Ipv4(address)) => address.is_loopback(),
        Some(Host::Ipv6(address)) => address.is_loopback(),
        _ => false,
    }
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
    fs::write(&path, &contents)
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
    if is_allowed_url(url) {
        return true;
    }

    if settings.site_source != "local" && settings.game_source != "local" {
        return false;
    }

    let Ok(local) = Url::parse(&settings.local_url) else {
        return false;
    };

    matches!(url.scheme(), "http" | "https") && url.origin() == local.origin()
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

fn unique_download_path(directory: &Path, file_name: &str) -> PathBuf {
    let candidate = directory.join(file_name);
    if !candidate.exists() {
        return candidate;
    }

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

    for counter in 1..1000 {
        let candidate = directory.join(format!("{stem} ({counter}){extension}"));
        if !candidate.exists() {
            return candidate;
        }
    }

    directory.join(format!("{stem}-{}{extension}", std::process::id()))
}

fn show_download_toast(webview: &Webview<Wry>, lang: Lang, success: bool, path: Option<PathBuf>) {
    let message = match (success, path) {
        (true, Some(path)) => {
            tr(lang, "download_saved").replace("{path}", &path.display().to_string())
        }
        (true, None) => tr(lang, "download_done"),
        (false, _) => tr(lang, "download_failed"),
    };
    let payload = serde_json::to_string(&message).unwrap_or_else(|_| "\"download\"".to_string());
    let js = format!(
        r#"(() => {{ const existing = document.getElementById('pvzge-download-toast'); if (existing) existing.remove(); const box = document.createElement('div'); box.id = 'pvzge-download-toast'; box.textContent = {payload}; box.style.cssText = 'position:fixed;bottom:28px;right:28px;z-index:2147483647;max-width:min(420px,80vw);padding:10px 14px;border-radius:10px;background:rgba(9,24,15,0.94);color:#dff5cb;font:13px/1.45 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,0.35);pointer-events:none;white-space:pre-wrap;word-break:break-word'; document.body.appendChild(box); setTimeout(() => box.remove(), 6000); }})();"#
    );
    let _ = webview.eval(&js);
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

            if let Ok(directory) = webview.app_handle().path().download_dir() {
                *destination = unique_download_path(&directory, &name);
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
// after each page load.
const EXTERNAL_LINK_GUARD: &str = r#"
(() => {
  const isPvzge = (hostname) =>
    hostname === "pvzge.com" || hostname.endsWith(".pvzge.com");

  const isLoopback = (hostname) =>
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]";

  const onLoopback = isLoopback(window.location.hostname);

  const isInternal = (url) => {
    if (url.protocol === "https:" && isPvzge(url.hostname)) {
      return (
        (url.hostname === "play.pvzge.com") ===
        (window.location.hostname === "play.pvzge.com")
      );
    }

    if (
      onLoopback &&
      (url.protocol === "http:" || url.protocol === "https:") &&
      isLoopback(url.hostname)
    ) {
      return true;
    }

    return false;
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
"#;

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

fn open_external(url: &Url) {
    if !matches!(url.scheme(), "http" | "https" | "mailto") {
        return;
    }

    if Command::new("xdg-open").arg(url.as_str()).spawn().is_err() {
        let _ = Command::new("gio").args(["open", url.as_str()]).spawn();
    }
}

fn docker_output(args: &[&str]) -> Option<String> {
    let output = Command::new("docker").args(args).output().ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8(output.stdout).ok()
}

fn probe_local_ports(ports: &[u16]) -> Option<u16> {
    for &port in ports {
        let address = SocketAddr::from(([127, 0, 0, 1], port));
        if TcpStream::connect_timeout(&address, Duration::from_millis(350)).is_ok() {
            return Some(port);
        }
    }
    None
}

fn detect_local_installation_impl(lang: Lang) -> LocalInstallation {
    let listing = docker_output(&["ps", "-a", "--format", "{{.Names}}\t{{.Image}}"]);
    let mut container = None;

    if let Some(listing) = listing {
        let mut fallback = None;
        for line in listing.lines() {
            let mut columns = line.split('\t');
            let name = columns.next().unwrap_or_default().trim();
            let image = columns.next().unwrap_or_default().trim();
            if name == DOCKER_CONTAINER {
                container = Some(name.to_owned());
                break;
            }
            if fallback.is_none() && (image.contains("pvzge") || name.contains("pvzge")) {
                fallback = Some(name.to_owned());
            }
        }
        if container.is_none() {
            container = fallback;
        }
    }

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

fn open_remote(app: &AppHandle, kind: &str) -> tauri::Result<()> {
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
    let url = resolve_url(&settings, label);

    if let Some(window) = app.get_webview_window(label) {
        if window
            .url()
            .map(|current| current.origin() != url.origin())
            .unwrap_or(true)
        {
            let _ = window.navigate(url);
        }
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }

    let new_window_app = app.clone();
    let load_app = app.clone();
    let load_label = label.to_string();

    // The bootstrap is harmless on regular pages: it only runs when the
    // document base points at a game release directory.
    let mut init_script = String::from(EXTERNAL_LINK_GUARD);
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
                let _ = new_window_app.run_on_main_thread(move || {
                    let _ = open_remote(&handle, kind);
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
            .map(|current| current.origin() != target.origin())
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
            let _ = open_remote(app, SITE_LABEL);
        }
        "game" => {
            let _ = open_remote(app, GAME_LABEL);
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
                    open_external(&url);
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
        SITE_LABEL => open_remote(&app, SITE_LABEL).map_err(|error| error.to_string()),
        GAME_LABEL => open_remote(&app, GAME_LABEL).map_err(|error| error.to_string()),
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
    let settings = normalize_settings(settings)?;
    write_settings(&app, &settings)?;

    if let Ok(mut guard) = state.lock() {
        *guard = settings.clone();
    }
    sync_remote_windows(&app);
    apply_language(&app).map_err(|error| error.to_string())?;

    Ok(settings)
}

#[tauri::command]
fn set_language(
    app: AppHandle,
    state: tauri::State<'_, Mutex<Settings>>,
    language: String,
) -> Result<(), String> {
    let language = normalize_language(&language).to_owned();
    let settings = {
        let mut guard = state.lock().map_err(|error| error.to_string())?;
        guard.language = language;
        guard.clone()
    };
    write_settings(&app, &settings)?;
    apply_language(&app).map_err(|error| error.to_string())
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
                    open_remote(app.handle(), section)?;
                }
                None => match startup_settings.startup.as_str() {
                    SITE_LABEL => {
                        open_remote(app.handle(), SITE_LABEL)?;
                    }
                    GAME_LABEL => {
                        open_remote(app.handle(), GAME_LABEL)?;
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
