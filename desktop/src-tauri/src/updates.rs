//! Self-update via tauri-plugin-updater. The endpoint is the paired (or last used) Flexis
//! server, so it is built at runtime. Packages are verified against the minisign public key in
//! tauri.conf.json before they are installed; the server cannot push an unsigned build.

use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::error::{AppError, AppResult};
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

#[cfg(desktop)]
fn updater(app: &AppHandle, origin: &str) -> AppResult<tauri_plugin_updater::Updater> {
    use tauri_plugin_updater::UpdaterExt;
    // The plugin refuses plain-http endpoints in release builds; say so clearly.
    if !origin.starts_with("https://") && !cfg!(debug_assertions) {
        return Err(AppError::Other(
            "Updates are only downloaded from an https:// server.".into(),
        ));
    }
    // `{{target}}` etc. are filled in by the plugin (it also handles the URL-encoded form).
    let endpoint = format!("{origin}/api/desktop/updates/{{{{target}}}}/{{{{arch}}}}/{{{{current_version}}}}");
    let url = url::Url::parse(&endpoint).map_err(|e| AppError::Other(e.to_string()))?;
    app.updater_builder()
        .endpoints(vec![url])
        .map_err(|e| AppError::Other(e.to_string()))?
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| AppError::Other(e.to_string()))
}

/// Checks for an update. `automatic`: background check (may auto-install, stays quiet on errors).
#[cfg(desktop)]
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
    let result = async {
        updater(app, &origin)?
            .check()
            .await
            .map_err(|e| AppError::Other(e.to_string()))
    }
    .await;
    match result {
        Ok(Some(update)) => {
            let ui = set(app, |u| {
                u.status = "available".into();
                u.version = Some(update.version.clone());
                u.notes = update.body.clone().filter(|b| !b.trim().is_empty());
                u.date = update.date.map(|d| d.to_string());
                u.last_checked = Some(now_ms());
            });
            *lock(&state.pending_update) = Some(update);
            if automatic && state.settings().auto_install_updates {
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

/// Downloads, verifies and installs the pending update, then restarts.
/// On Windows the NSIS installer runs in passive mode (progress only, no questions).
#[cfg(desktop)]
pub async fn install(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<AppState>();
    let Some(update) = lock(&state.pending_update).clone() else {
        return Err(AppError::Other(
            "No update is ready to install. Check for updates first.".into(),
        ));
    };
    set(app, |u| {
        u.status = "downloading".into();
        u.downloaded = 0;
        u.total = None;
        u.message = None;
    });
    let progress_app = app.clone();
    let mut downloaded: u64 = 0;
    let mut last_emit = std::time::Instant::now();
    let result = update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                // Throttle UI events to ~10 per second.
                if last_emit.elapsed() > Duration::from_millis(100) || Some(downloaded) == total {
                    last_emit = std::time::Instant::now();
                    set(&progress_app, |u| {
                        u.downloaded = downloaded;
                        u.total = total;
                    });
                }
            },
            {
                let app = app.clone();
                move || {
                    set(&app, |u| u.status = "installing".into());
                }
            },
        )
        .await;
    match result {
        Ok(()) => {
            // On Windows the installer has already taken over; elsewhere restart into the new version.
            app.restart();
        }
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

/// Checks shortly after startup, then every 6 hours, whenever a server is configured.
#[cfg(desktop)]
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

#[cfg(not(desktop))]
pub async fn check(_app: &AppHandle, _automatic: bool) -> AppResult<UpdateUi> {
    Err(AppError::Other("Updates are not supported on this platform.".into()))
}

#[cfg(not(desktop))]
pub async fn install(_app: &AppHandle) -> AppResult<()> {
    Err(AppError::Other("Updates are not supported on this platform.".into()))
}

#[cfg(not(desktop))]
pub fn spawn_background_checks(_app: &AppHandle) {}
