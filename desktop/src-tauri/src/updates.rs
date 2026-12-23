//! Self-update from the Flexis server. The endpoint is the paired (or last used) Flexis server,
//! so it is built at runtime. Packages are verified against the minisign public key in
//! tauri.conf.json (`plugins.updater.pubkey`) before they are installed; the server cannot push an
//! unsigned build.
//!
//! This follows tauri-plugin-updater 2.x exactly (endpoint, JSON, minisign verification, NSIS
//! arguments), but does its network I/O with the blocking client in `net.rs`: the plugin uses
//! reqwest on tokio sockets, which crash on PCs with some Winsock LSPs installed (see `net.rs`).

use std::io::Read;
use std::time::Duration;

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use url::Url;

use crate::error::{AppError, AppResult};
use crate::net;
use crate::state::{lock, now_ms, AppState};

const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UpdateUi {
    /// idle | checking | upToDate | available | downloading | installing | error
    pub status: String,
    pub version: Option<String>,
    pub notes: Option<String>,
    pub date: Option<String>,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub message: Option<String>,
    /// Unix ms of the last completed check.
    pub last_checked: Option<i64>,
    /// major | minor | patch | prerelease: how big the offered update is (semantic versioning).
    pub kind: Option<String>,
    /// The server marked it critical (security fix, or this version is below the supported minimum):
    /// installed right away even when automatic updates are off.
    pub critical: bool,
}

/// Which part of `major.minor.patch[-pre]` changed between the running and the offered version.
fn update_kind(current: &str, next: &str) -> &'static str {
    fn parts(v: &str) -> (Vec<u64>, bool) {
        let v = v.trim().trim_start_matches(['v', 'V']);
        let (core, pre) = v.split_once('-').map_or((v, false), |(c, _)| (c, true));
        let core = core.split_once('+').map_or(core, |(c, _)| c);
        (core.split('.').map(|n| n.parse().unwrap_or(0)).collect(), pre)
    }
    let (a, _) = parts(current);
    let (b, pre) = parts(next);
    let at = |v: &Vec<u64>, i: usize| v.get(i).copied().unwrap_or(0);
    if at(&b, 0) != at(&a, 0) {
        "major"
    } else if at(&b, 1) != at(&a, 1) {
        "minor"
    } else if at(&b, 2) != at(&a, 2) {
        "patch"
    } else if pre {
        "prerelease"
    } else {
        "patch"
    }
}

fn set(app: &AppHandle, f: impl FnOnce(&mut UpdateUi)) -> UpdateUi {
    let state = app.state::<AppState>();
    let ui = {
        let mut ui = lock(&state.update_ui);
        f(&mut ui);
        if ui.status.is_empty() {
            ui.status = "idle".into();
        }
        ui.clone()
    };
    let _ = app.emit("update-state", &ui);
    ui
}

pub fn current(app: &AppHandle) -> UpdateUi {
    let mut ui = lock(&app.state::<AppState>().update_ui).clone();
    if ui.status.is_empty() {
        ui.status = "idle".into();
    }
    ui
}

fn update_origin(app: &AppHandle) -> Option<String> {
    let s = app.state::<AppState>().settings();
    s.origin.or(s.last_origin)
}

// ---------------------------------------------------------------- update protocol (no AppHandle)

/// The `{{target}}` and `{{arch}}` of tauri-plugin-updater.
const TARGET: &str = if cfg!(target_os = "windows") {
    "windows"
} else if cfg!(target_os = "macos") {
    "darwin"
} else {
    "linux"
};
const ARCH: &str = if cfg!(target_arch = "x86_64") {
    "x86_64"
} else if cfg!(target_arch = "aarch64") {
    "aarch64"
} else if cfg!(target_arch = "x86") {
    "i686"
} else {
    "unknown"
};

const CHECK_TIMEOUT: Duration = Duration::from_secs(60);
/// Download: a read that gets nothing for this long fails (there is no overall limit, the
/// installer may take a while on a slow connection).
const DOWNLOAD_IDLE_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_DOWNLOAD: u64 = 512 * 1024 * 1024;

/// An update the server offered: the plugin's "dynamic" server format, plus Flexis' `critical`.
#[derive(Debug, Clone, PartialEq)]
pub struct Release {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
    pub date: Option<String>,
    pub url: Url,
    /// base64 of the minisign signature file, as produced by `tauri signer`.
    pub signature: String,
    pub critical: bool,
}

#[derive(Deserialize)]
struct PlatformEntry {
    url: Url,
    signature: String,
}

#[derive(Deserialize)]
struct RawRelease {
    #[serde(alias = "name")]
    version: String,
    notes: Option<String>,
    pub_date: Option<String>,
    url: Option<Url>,
    signature: Option<String>,
    /// Static format: `{os}-{arch}[-installer]` → entry.
    platforms: Option<std::collections::HashMap<String, PlatformEntry>>,
    #[serde(default)]
    critical: Option<bool>,
}

fn parse_version(v: &str) -> AppResult<semver::Version> {
    semver::Version::parse(v.trim().trim_start_matches('v'))
        .map_err(|e| AppError::BadResponse(format!("invalid version \"{v}\": {e}")))
}

/// The update endpoint, as tauri-plugin-updater builds it from
/// `{origin}/api/desktop/updates/{{target}}/{{arch}}/{{current_version}}`.
pub fn endpoint(origin: &str, current_version: &str) -> String {
    endpoint_for(origin, TARGET, ARCH, current_version)
}

fn endpoint_for(origin: &str, target: &str, arch: &str, current_version: &str) -> String {
    use percent_encoding::{utf8_percent_encode, AsciiSet, CONTROLS};
    const CONTROLS_ADD: &AsciiSet = &CONTROLS.add(b'+');
    let version = utf8_percent_encode(current_version, CONTROLS_ADD);
    format!("{origin}/api/desktop/updates/{target}/{arch}/{version}")
}

/// Parses the endpoint's JSON. `None` when the release is not newer than `current_version`.
pub fn parse_release(json: &str, current_version: &str) -> AppResult<Option<Release>> {
    let raw: RawRelease =
        serde_json::from_str(json).map_err(|e| AppError::BadResponse(format!("update information: {e}")))?;
    let version = parse_version(&raw.version)?;
    let current = parse_version(current_version)?;
    // Never a downgrade, never the same version.
    if version <= current {
        return Ok(None);
    }
    let (url, signature) = match raw.platforms {
        Some(platforms) => {
            let keys = [format!("{TARGET}-{ARCH}-nsis"), format!("{TARGET}-{ARCH}")];
            let entry = keys
                .iter()
                .find_map(|k| platforms.get(k))
                .ok_or_else(|| AppError::BadResponse(format!("no update for {TARGET}-{ARCH}")))?;
            (entry.url.clone(), entry.signature.clone())
        }
        None => (
            raw.url
                .ok_or_else(|| AppError::BadResponse("the update has no download address".into()))?,
            raw.signature
                .ok_or_else(|| AppError::BadResponse("the update has no signature".into()))?,
        ),
    };
    let date = match raw.pub_date {
        Some(d) => {
            time::OffsetDateTime::parse(&d, &time::format_description::well_known::Rfc3339)
                .map_err(|e| AppError::BadResponse(format!("invalid value for `pub_date`: {e}")))?;
            Some(d)
        }
        None => None,
    };
    Ok(Some(Release {
        current_version: current_version.to_string(),
        version: version.to_string(),
        notes: raw.notes.filter(|n| !n.trim().is_empty()),
        date,
        url,
        signature,
        critical: raw.critical.unwrap_or(false),
    }))
}

/// Asks the server for an update (blocking).
pub fn fetch_release(agent: &ureq::Agent, origin: &str, current_version: &str) -> AppResult<Option<Release>> {
    // As the plugin: plain-http endpoints only in debug builds.
    if !origin.starts_with("https://") && !cfg!(debug_assertions) {
        return Err(AppError::Other(
            "Updates are only downloaded from an https:// server.".into(),
        ));
    }
    fetch_release_from(agent, &endpoint(origin, current_version), current_version)
}

fn fetch_release_from(agent: &ureq::Agent, url: &str, current_version: &str) -> AppResult<Option<Release>> {
    let url = url.to_string();
    let what = format!("update check {}", net::describe(&url));
    net::phase("request", &what);
    let result = (|| {
        let request = ureq::http::Request::get(&url)
            .header("Accept", "application/json")
            .body(())
            .map_err(|e| AppError::Other(e.to_string()))?;
        let request = agent
            .configure_request(request)
            .timeout_global(Some(CHECK_TIMEOUT))
            .build();
        let mut resp = agent.run(request).map_err(net::map_err)?;
        let status = resp.status();
        net::phase("response", status);
        if status == net::StatusCode::NO_CONTENT {
            return Ok(None);
        }
        if !status.is_success() {
            return Err(AppError::Server {
                status: status.as_u16(),
                message: Some("the update server did not answer the update check".into()),
            });
        }
        let text = resp.body_mut().read_to_string().map_err(net::map_err)?;
        parse_release(&text, current_version)
    })();
    match &result {
        Ok(_) => net::succeeded(),
        Err(e) => net::failed(&what, e),
    }
    result
}

/// Whether the download URL may be used: https, or the update server's own origin (http only
/// for localhost in development). No credentials in the URL.
fn download_allowed(url: &Url, origin: &str) -> bool {
    let same_origin = Url::parse(origin).map(|o| o.origin() == url.origin()).unwrap_or(false);
    url.username().is_empty() && url.password().is_none() && (url.scheme() == "https" || same_origin)
}

/// Downloads the installer (blocking). `progress(downloaded, total)` is called for each chunk.
pub fn download(
    agent: &ureq::Agent,
    release: &Release,
    origin: &str,
    mut progress: impl FnMut(u64, Option<u64>),
) -> AppResult<Vec<u8>> {
    if !download_allowed(&release.url, origin) {
        return Err(AppError::Other(
            "The update's download address is not allowed (https only).".into(),
        ));
    }
    let url = release.url.to_string();
    let what = format!("update download {}", net::describe(&url));
    net::phase("request", &what);
    let result = (|| {
        let request = ureq::http::Request::get(&url)
            .header("Accept", "application/octet-stream")
            .body(())
            .map_err(|e| AppError::Other(e.to_string()))?;
        let request = agent
            .configure_request(request)
            .timeout_recv_response(Some(Duration::from_secs(30)))
            .timeout_per_read(Some(DOWNLOAD_IDLE_TIMEOUT))
            .build();
        let resp = agent.run(request).map_err(net::map_err)?;
        let status = resp.status();
        net::phase("response", status);
        if !status.is_success() {
            return Err(AppError::Network(format!(
                "Download request failed with status: {status}"
            )));
        }
        let total: Option<u64> = resp
            .headers()
            .get("Content-Length")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse().ok());
        if total.is_some_and(|t| t > MAX_DOWNLOAD) {
            return Err(AppError::BadResponse("the update is too large".into()));
        }
        let mut reader = resp.into_body().into_with_config().limit(MAX_DOWNLOAD).reader();
        let mut bytes = Vec::with_capacity(total.unwrap_or(0) as usize);
        let mut buf = vec![0u8; 64 * 1024];
        loop {
            let n = match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => n,
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(e) => return Err(net::map_io(e)),
            };
            bytes.extend_from_slice(&buf[..n]);
            progress(bytes.len() as u64, total);
        }
        if total.is_some_and(|t| t != bytes.len() as u64) {
            return Err(AppError::Network("the download was incomplete".into()));
        }
        net::phase("downloaded", format_args!("{} bytes", bytes.len()));
        Ok(bytes)
    })();
    match &result {
        Ok(_) => net::succeeded(),
        Err(e) => net::failed(&what, e),
    }
    result
}

/// `plugins.updater` of tauri.conf.json (compiled in: the same file Tauri builds from).
#[derive(Deserialize)]
#[cfg_attr(not(windows), allow(dead_code))]
struct UpdaterConfig {
    pubkey: String,
    #[serde(default)]
    windows: Option<UpdaterWindowsConfig>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(windows), allow(dead_code))]
struct UpdaterWindowsConfig {
    #[serde(default)]
    install_mode: Option<String>,
}

fn updater_config() -> &'static UpdaterConfig {
    static CONFIG: std::sync::OnceLock<UpdaterConfig> = std::sync::OnceLock::new();
    CONFIG.get_or_init(|| {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri.conf.json is valid JSON");
        serde_json::from_value(conf["plugins"]["updater"].clone()).expect("tauri.conf.json has plugins.updater.pubkey")
    })
}

fn base64_to_string(b64: &str) -> AppResult<String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|e| AppError::Other(format!("The update signature is not valid base64: {e}")))?;
    String::from_utf8(bytes).map_err(|_| AppError::Other("The update signature is not valid text.".into()))
}

/// Verifies `data` against the release signature, exactly as tauri-plugin-updater does: the
/// public key and the signature are base64 of the minisign key / signature files; the signature
/// must verify (legacy, non-prehashed signatures allowed, as the plugin does) and, when its
/// trusted comment names a version, that version must be the one the server announced.
pub fn verify_signature(data: &[u8], release_signature: &str, pubkey: &str, announced_version: &str) -> AppResult<()> {
    let bad = |e: minisign_verify::Error| AppError::Other(format!("The update's signature is not valid: {e}"));
    let public_key = minisign_verify::PublicKey::decode(&base64_to_string(pubkey)?).map_err(bad)?;
    let signature = minisign_verify::Signature::decode(&base64_to_string(release_signature)?).map_err(bad)?;
    public_key.verify(data, &signature, true).map_err(bad)?;
    // Only now is the trusted comment usable (the global signature covers it).
    let signed = signature
        .trusted_comment()
        .split('\t')
        .find_map(|field| field.strip_prefix("version:"));
    if let Some(signed) = signed {
        let matches = match (parse_version(signed), parse_version(announced_version)) {
            (Ok(a), Ok(b)) => a == b,
            _ => signed == announced_version,
        };
        if !matches {
            return Err(AppError::Other(format!(
                "The update was signed for version {signed}, but the server announced {announced_version}."
            )));
        }
    }
    Ok(())
}

/// Installer arguments for the NSIS setup, as tauri-plugin-updater passes them:
/// `[/P | /S] /UPDATE [/R /ARGS <current args>]` (`/R` restarts the app; not in basicUi mode).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn nsis_args(install_mode: &str, current_args: &[String]) -> Vec<String> {
    let mut args: Vec<String> = Vec::new();
    match install_mode {
        "passive" => args.push("/P".into()),
        "quiet" => args.push("/S".into()),
        _ => {}
    }
    args.push("/UPDATE".into());
    if install_mode != "basicUi" {
        args.push("/R".into());
    }
    args.push("/ARGS".into());
    args.extend(current_args.iter().map(|a| escape_nsis_arg(a)));
    args
}

/// Quotes an argument like std does for Windows command lines, and also when it contains `/`
/// so NSIS does not take it for one of its own switches (the plugin's escape_nsis_current_exe_arg).
#[cfg_attr(not(windows), allow(dead_code))]
fn escape_nsis_arg(arg: &str) -> String {
    let quote = arg.is_empty() || arg.contains([' ', '\t', '/']);
    let mut out = String::new();
    if quote {
        out.push('"');
    }
    let mut backslashes = 0usize;
    for c in arg.chars() {
        if c == '\\' {
            backslashes += 1;
        } else {
            if c == '"' {
                // Escape the backslashes before a quote, and the quote itself.
                out.extend(std::iter::repeat_n('\\', backslashes + 1));
            }
            backslashes = 0;
        }
        out.push(c);
    }
    if quote {
        // Backslashes before the closing quote must be doubled.
        out.extend(std::iter::repeat_n('\\', backslashes));
        out.push('"');
    }
    out
}

// ---------------------------------------------------------------- app integration

/// Checks for an update. `automatic`: background check (may auto-install, stays quiet on errors).
pub async fn check(app: &AppHandle, automatic: bool) -> AppResult<UpdateUi> {
    let state = app.state::<AppState>();
    if matches!(current(app).status.as_str(), "downloading" | "installing") {
        return Ok(current(app));
    }
    let Some(origin) = update_origin(app) else {
        return Err(AppError::Other(
            "Connect to a Flexis server to check for updates.".into(),
        ));
    };
    set(app, |u| {
        u.status = "checking".into();
        u.message = None;
    });
    let agent = state.api.agent();
    let current_version = state.app_version.clone();
    let result = net::blocking(move || fetch_release(&agent, &origin, &current_version)).await;
    match result {
        Ok(Some(release)) => {
            let ui = set(app, |u| {
                u.status = "available".into();
                u.version = Some(release.version.clone());
                u.notes = release.notes.clone();
                u.date = release.date.clone();
                u.last_checked = Some(now_ms());
                u.kind = Some(update_kind(&release.current_version, &release.version).into());
                u.critical = release.critical;
            });
            *lock(&state.pending_update) = Some(release);
            // Critical updates install even when the user turned automatic updates off.
            if ui.critical || (automatic && state.settings().auto_install_updates) {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = install(&app).await {
                        log::error!("automatic update failed: {e}");
                    }
                });
            } else if automatic {
                crate::tray::refresh(app);
            }
            Ok(ui)
        }
        Ok(None) => Ok(set(app, |u| {
            u.status = "upToDate".into();
            u.version = None;
            u.notes = None;
            u.kind = None;
            u.critical = false;
            u.last_checked = Some(now_ms());
        })),
        Err(e) => {
            log::warn!("update check failed: {e}");
            let ui = set(app, |u| {
                u.status = if automatic { "idle".into() } else { "error".into() };
                u.message = Some(e.to_string());
            });
            if automatic {
                Ok(ui)
            } else {
                Err(e)
            }
        }
    }
}

/// Downloads, verifies and installs the pending update, then exits (the installer restarts Flexis).
/// On Windows the NSIS installer runs in passive mode (progress only, no questions).
pub async fn install(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<AppState>();
    let Some(release) = lock(&state.pending_update).clone() else {
        return Err(AppError::Other(
            "No update is ready to install. Check for updates first.".into(),
        ));
    };
    let Some(origin) = update_origin(app) else {
        return Err(AppError::Other("Connect to a Flexis server to install updates.".into()));
    };
    set(app, |u| {
        u.status = "downloading".into();
        u.downloaded = 0;
        u.total = None;
        u.message = None;
    });
    let agent = state.api.agent();
    let worker_app = app.clone();
    let result = net::blocking(move || {
        let progress_app = worker_app.clone();
        let mut last_emit = std::time::Instant::now();
        let bytes = download(&agent, &release, &origin, move |downloaded, total| {
            // Throttle UI events to ~10 per second.
            if last_emit.elapsed() > Duration::from_millis(100) || Some(downloaded) == total {
                last_emit = std::time::Instant::now();
                set(&progress_app, |u| {
                    u.downloaded = downloaded;
                    u.total = total;
                });
            }
        })?;
        set(&worker_app, |u| u.status = "installing".into());
        verify_signature(&bytes, &release.signature, &updater_config().pubkey, &release.version)?;
        log::info!(
            "update {} downloaded and verified; starting the installer",
            release.version
        );
        run_installer(&worker_app, &bytes, &release.version)
    })
    .await;
    match result {
        // On Windows the installer has already taken over and the process has exited.
        Ok(()) => app.restart(),
        Err(e) => {
            let msg = e.to_string();
            set(app, |u| {
                u.status = "error".into();
                u.message = Some(msg.clone());
            });
            Err(AppError::Other(msg))
        }
    }
}

/// Writes the verified installer to a new temp folder and starts it the way tauri-plugin-updater
/// does (ShellExecuteW "open", so Windows can ask for elevation if ever needed), then exits.
#[cfg(windows)]
fn run_installer(app: &AppHandle, bytes: &[u8], version: &str) -> AppResult<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOW;

    if !(bytes.len() > 1 && bytes[0] == b'M' && bytes[1] == b'Z') {
        return Err(AppError::Other("The update is not a Windows installer.".into()));
    }
    let app_name = app.package_info().name.clone();
    let path = write_installer(&app_name, version, bytes)?;
    let install_mode = updater_config()
        .windows
        .as_ref()
        .and_then(|w| w.install_mode.clone())
        .unwrap_or_else(|| "passive".into());
    let current_args: Vec<String> = std::env::args_os()
        .skip(1)
        .map(|a| a.to_string_lossy().into_owned())
        .collect();
    let parameters = nsis_args(&install_mode, &current_args).join(" ");
    log::info!("running the installer {} with {parameters}", path.display());

    let wide = |s: &std::ffi::OsStr| s.encode_wide().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let file = wide(path.as_os_str());
    let params = wide(std::ffi::OsStr::new(&parameters));
    let verb = wide(std::ffi::OsStr::new("open"));
    app.cleanup_before_exit();
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            params.as_ptr(),
            std::ptr::null(),
            SW_SHOW,
        )
    };
    if result as isize <= 32 {
        return Err(AppError::Other(format!(
            "Could not start the installer (error {}).",
            result as isize
        )));
    }
    std::process::exit(0);
}

#[cfg(not(windows))]
fn run_installer(_app: &AppHandle, _bytes: &[u8], _version: &str) -> AppResult<()> {
    Err(AppError::Other(
        "Installing updates is only supported on Windows.".into(),
    ))
}

/// `%TEMP%\{app}-{version}-updater-{unique}\{app}-{version}-installer.exe` (kept: the installer
/// runs after this process exits).
#[cfg_attr(not(windows), allow(dead_code))]
fn write_installer(app_name: &str, version: &str, bytes: &[u8]) -> AppResult<std::path::PathBuf> {
    let unique = format!(
        "{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    );
    let dir = std::env::temp_dir().join(format!("{app_name}-{version}-updater-{unique}"));
    std::fs::create_dir(&dir)?;
    let path = dir.join(format!("{app_name}-{version}-installer.exe"));
    std::fs::write(&path, bytes)?;
    Ok(path)
}

/// Checks shortly after startup, then every 6 hours, whenever a server is configured.
pub fn spawn_background_checks(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(20)).await;
        loop {
            let due = {
                let ui = current(&app);
                let idle = !matches!(
                    ui.status.as_str(),
                    "checking" | "downloading" | "installing" | "available"
                );
                let stale = ui
                    .last_checked
                    .map(|t| now_ms() - t >= CHECK_EVERY.as_millis() as i64)
                    .unwrap_or(true);
                idle && stale && update_origin(&app).is_some()
            };
            if due {
                let _ = check(&app, true).await;
                // Remember failed background attempts too, so an unreachable server is not hammered.
                set(&app, |u| {
                    if u.last_checked.is_none() || u.status == "idle" {
                        u.last_checked = Some(now_ms());
                    }
                });
            }
            tokio::time::sleep(Duration::from_secs(60)).await;
        }
    });
}

#[cfg(test)]
mod kind_tests {
    use super::update_kind;

    #[test]
    fn classifies_semver_steps() {
        assert_eq!(update_kind("1.2.3", "2.0.0"), "major");
        assert_eq!(update_kind("1.2.3", "1.3.0"), "minor");
        assert_eq!(update_kind("1.2.3", "1.2.4"), "patch");
        assert_eq!(update_kind("1.3.0-beta.1", "1.3.0-beta.2"), "prerelease");
        assert_eq!(update_kind("1.3.0-beta.2", "1.3.0"), "patch");
    }
}

#[cfg(test)]
mod update_tests {
    use super::*;
    use std::io::{Cursor, Write};
    use std::net::TcpListener;

    /// A fresh minisign key pair, as `tauri signer generate` makes it: returns (pubkey for
    /// tauri.conf.json, a signer that returns the `.sig` content the server publishes).
    fn keypair() -> (String, impl Fn(&[u8], &str) -> String) {
        let kp = minisign::KeyPair::generate_unencrypted_keypair().unwrap();
        let b64 = |s: String| base64::engine::general_purpose::STANDARD.encode(s);
        let pubkey = b64(kp.pk.to_box().unwrap().into_string());
        let sign = move |data: &[u8], trusted: &str| {
            let sig = minisign::sign(
                Some(&kp.pk),
                &kp.sk,
                Cursor::new(data),
                Some(trusted),
                Some("signature from tauri secret key"),
            )
            .unwrap();
            b64(sig.into_string())
        };
        (pubkey, sign)
    }

    #[test]
    fn valid_signature_verifies() {
        let (pubkey, sign) = keypair();
        let data = b"MZ installer bytes";
        let sig = sign(data, "timestamp:1\tfile:Flexis_0.3.0_x64-setup.exe\tversion:0.3.0");
        verify_signature(data, &sig, &pubkey, "0.3.0").unwrap();
        // A trusted comment without a version is accepted (older Tauri CLIs), as in the plugin.
        let sig = sign(data, "timestamp:1\tfile:Flexis_0.3.0_x64-setup.exe");
        verify_signature(data, &sig, &pubkey, "0.3.0").unwrap();
    }

    #[test]
    fn tampered_data_wrong_key_or_version_are_rejected() {
        let (pubkey, sign) = keypair();
        let (other_pubkey, _) = keypair();
        let data = b"MZ installer bytes";
        let sig = sign(data, "timestamp:1\tversion:0.3.0");
        assert!(verify_signature(b"MZ installer bytez", &sig, &pubkey, "0.3.0").is_err());
        assert!(verify_signature(data, &sig, &other_pubkey, "0.3.0").is_err());
        // Signed for 0.3.0, announced as 0.4.0: an old package passed off as new.
        assert!(verify_signature(data, &sig, &pubkey, "0.4.0").is_err());
        assert!(verify_signature(data, "not base64!", &pubkey, "0.3.0").is_err());
        assert!(verify_signature(data, &sig, "", "0.3.0").is_err());
    }

    #[test]
    fn configured_pubkey_decodes() {
        let key = base64_to_string(&updater_config().pubkey).unwrap();
        minisign_verify::PublicKey::decode(&key).unwrap();
    }

    /// The real signature the server published for 0.2.0 parses with the configured key format.
    #[test]
    fn real_signature_format_decodes() {
        let sig = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVTK2w2WjVCYXIwZlBZYTFjN1pXcFFDei9LNTZSam0yM0MzVHhwLzFOTUpuQzhoMGlRZ0JaR0NmL1YrbldhL3VWbVNtRC9wazlpL2tveFpyQkpMQS8xaGxlU2t0aFAvVGdVPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk3OTgzODU5CWZpbGU6RmxleGlzXzAuMi4wX3g2NC1zZXR1cC5leGUJdmVyc2lvbjowLjIuMApxcWpLcTZjbFZoY1hKYUZLRGhka0xkU0tEbGswcFNGNVF2OXhyTjVBN0tLRXJMTmcwUmxhUWRhenJsaDNTc2puS2I1aDZTZW1jMnprOERycjVraTJCdz09Cg==";
        let s = minisign_verify::Signature::decode(&base64_to_string(sig).unwrap()).unwrap();
        assert!(s.trusted_comment().contains("version:0.2.0"));
        // Wrong bytes must not verify against the real key.
        assert!(verify_signature(b"MZ not the installer", sig, &updater_config().pubkey, "0.2.0").is_err());
    }

    #[test]
    fn endpoint_matches_the_plugin_template() {
        assert_eq!(
            endpoint("https://f.example.com", "0.2.0"),
            format!("https://f.example.com/api/desktop/updates/{TARGET}/{ARCH}/0.2.0")
        );
        assert!(endpoint("https://f.example.com", "1.0.0-beta.1+b7").ends_with("/1.0.0-beta.1%2Bb7"));
    }

    const RELEASE: &str = r##"{"version":"0.2.0","notes":"Added: x","pub_date":"2026-12-22T23:57:40Z",
        "url":"https://f.example.com/api/desktop/releases/0.2.0/Flexis_0.2.0_x64-setup.exe","signature":"c2ln",
        "critical":false,"channel":"stable","minimumVersion":null}"##;

    #[test]
    fn parses_the_server_format() {
        let r = parse_release(RELEASE, "0.1.1").unwrap().unwrap();
        assert_eq!(r.version, "0.2.0");
        assert_eq!(r.current_version, "0.1.1");
        assert_eq!(r.notes.as_deref(), Some("Added: x"));
        assert_eq!(r.date.as_deref(), Some("2026-12-22T23:57:40Z"));
        assert_eq!(
            r.url.as_str(),
            "https://f.example.com/api/desktop/releases/0.2.0/Flexis_0.2.0_x64-setup.exe"
        );
        assert_eq!(r.signature, "c2ln");
        assert!(!r.critical);
        let critical = RELEASE.replace("\"critical\":false", "\"critical\":true");
        assert!(parse_release(&critical, "0.1.1").unwrap().unwrap().critical);
    }

    #[test]
    fn same_or_older_versions_are_not_updates() {
        assert_eq!(parse_release(RELEASE, "0.2.0").unwrap(), None);
        assert_eq!(parse_release(RELEASE, "0.3.0").unwrap(), None);
        assert!(
            parse_release(&RELEASE.replace("0.2.0\",\"notes", "v0.2.1\",\"notes"), "0.2.0")
                .unwrap()
                .is_some()
        );
        assert!(parse_release(RELEASE, "0.2.0-beta.1").unwrap().is_some());
    }

    #[test]
    fn bad_release_json_is_an_error() {
        assert!(parse_release("<html>", "0.1.0").is_err());
        assert!(parse_release(r#"{"version":"0.2.0"}"#, "0.1.0").is_err()); // no url / signature
        assert!(parse_release(r#"{"version":"x","url":"https://a/b","signature":"s"}"#, "0.1.0").is_err());
        let bad_date = RELEASE.replace("2026-12-22T23:57:40Z", "yesterday");
        assert!(parse_release(&bad_date, "0.1.0").is_err());
    }

    #[test]
    fn static_format_picks_this_platform() {
        let json = format!(
            r#"{{"version":"1.0.0","platforms":{{"{TARGET}-{ARCH}":{{"url":"https://a.example/x.exe","signature":"s"}},
                "other-os":{{"url":"https://a.example/y","signature":"t"}}}}}}"#
        );
        let r = parse_release(&json, "0.2.0").unwrap().unwrap();
        assert_eq!(r.url.as_str(), "https://a.example/x.exe");
    }

    #[test]
    fn download_urls_must_be_https_or_the_server() {
        let u = |s: &str| Url::parse(s).unwrap();
        assert!(download_allowed(
            &u("https://cdn.example/x.exe"),
            "https://f.example.com"
        ));
        assert!(download_allowed(
            &u("http://localhost:5000/x.exe"),
            "http://localhost:5000"
        ));
        assert!(!download_allowed(
            &u("http://evil.example/x.exe"),
            "https://f.example.com"
        ));
        assert!(!download_allowed(
            &u("https://user:pw@cdn.example/x.exe"),
            "https://f.example.com"
        ));
    }

    #[test]
    fn nsis_arguments_match_the_plugin() {
        assert_eq!(nsis_args("passive", &[]), ["/P", "/UPDATE", "/R", "/ARGS"]);
        assert_eq!(
            nsis_args("quiet", &["--minimized".into()]),
            ["/S", "/UPDATE", "/R", "/ARGS", "--minimized"]
        );
        assert_eq!(nsis_args("basicUi", &[]), ["/UPDATE", "/ARGS"]);
        assert_eq!(escape_nsis_arg("a/b"), "\"a/b\"");
        assert_eq!(escape_nsis_arg("C:\\a b\\"), "\"C:\\a b\\\\\"");
        assert_eq!(escape_nsis_arg("say \"hi\""), "\"say \\\"hi\\\"\"");
        assert_eq!(escape_nsis_arg(""), "\"\"");
    }

    /// Serves `body` once over plain HTTP on loopback.
    fn serve(head: &'static str, body: Vec<u8>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for s in listener.incoming() {
                let mut s = s.unwrap();
                let mut buf = [0u8; 4096];
                let _ = std::io::Read::read(&mut s, &mut buf);
                let _ = write!(s, "{head}Content-Length: {}\r\n\r\n", body.len());
                let _ = s.write_all(&body);
            }
        });
        origin
    }

    #[test]
    fn check_download_and_verify_end_to_end() {
        let (pubkey, sign) = keypair();
        let installer: Vec<u8> = b"MZ".iter().copied().chain((0..300_000u32).map(|i| i as u8)).collect();
        let sig = sign(
            &installer,
            "timestamp:1\tfile:Flexis_9.0.0_x64-setup.exe\tversion:9.0.0",
        );
        let file = serve(
            "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\n",
            installer.clone(),
        );
        let json = format!(r#"{{"version":"9.0.0","url":"{file}/setup.exe","signature":"{sig}","critical":true}}"#);
        let api = serve(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n",
            json.into_bytes(),
        );

        let agent = net::agent("test");
        let release = fetch_release(&agent, &api, "0.2.0").unwrap().unwrap();
        assert!(release.critical);
        let mut calls = 0;
        let mut last = (0, None);
        let bytes = download(&agent, &release, &file, |d, t| {
            calls += 1;
            last = (d, t);
        })
        .unwrap();
        assert_eq!(bytes, installer);
        assert!(calls >= 1);
        assert_eq!(last, (installer.len() as u64, Some(installer.len() as u64)));
        verify_signature(&bytes, &release.signature, &pubkey, &release.version).unwrap();
    }

    #[test]
    fn no_content_means_up_to_date() {
        let api = serve("HTTP/1.1 204 No Content\r\n", Vec::new());
        assert_eq!(fetch_release(&net::agent("test"), &api, "0.2.0").unwrap(), None);
    }

    /// Against the real Flexis server (network needed): `cargo test --lib live_ -- --ignored`.
    /// Also run under Wine with the Windows test build, to exercise the Windows socket/TLS stack.
    #[test]
    #[ignore]
    fn live_update_check_download_and_verify() {
        let origin =
            std::env::var("FLEXIS_TEST_ORIGIN").unwrap_or_else(|_| "https://flexis.172-86-107-176.nip.io".into());
        let agent = net::agent(&net::user_agent("0.1.1"));
        // The Windows endpoint on every OS, so this also runs on a Linux host.
        let url = endpoint_for(&origin, "windows", "x86_64", "0.1.1");
        let release = fetch_release_from(&agent, &url, "0.1.1")
            .unwrap()
            .expect("an update from 0.1.1");
        eprintln!("offered {} from {}", release.version, release.url);
        let bytes = download(&agent, &release, &origin, |_, _| {}).unwrap();
        eprintln!("downloaded {} bytes", bytes.len());
        verify_signature(&bytes, &release.signature, &updater_config().pubkey, &release.version).unwrap();
        eprintln!("signature OK for {}", release.version);
        let path = write_installer("FlexisTest", &release.version, &bytes).unwrap();
        assert_eq!(std::fs::read(&path).unwrap().len(), bytes.len());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
