//! Tauri commands: the only way the UI can ask the core to do something.
//! None of them accept or return the device token.

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::api::{normalize_origin, safe_external_url};
use crate::error::{AppError, AppResult};
use crate::models::*;
use crate::session;
use crate::settings::{Pause, SettingsPatch, UiSettings};
use crate::state::{lock, now_ms, AppState};
use crate::updates::{self, UpdateUi};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    app_version: String,
    platform: &'static str,
    account: Option<Account>,
    settings: UiSettings,
    connection: ConnectionStatus,
    update: UpdateUi,
    feed: Vec<MailEvent>,
    last_origin: Option<String>,
    default_device_name: String,
}

#[tauri::command]
pub fn get_bootstrap(app: AppHandle, state: State<'_, AppState>) -> Bootstrap {
    let s = state.settings();
    Bootstrap {
        app_version: state.app_version.clone(),
        platform: crate::api::platform(),
        account: session::account(&state),
        settings: state.ui_settings(&app),
        connection: lock(&state.status).clone(),
        update: updates::current(&app),
        feed: lock(&state.feed).clone(),
        last_origin: s.origin.or(s.last_origin),
        default_device_name: default_device_name(),
    }
}

/// The computer name (Windows: `COMPUTERNAME`), used as the default device name.
fn default_device_name() -> String {
    ["COMPUTERNAME", "HOSTNAME"]
        .iter()
        .find_map(|k| std::env::var(k).ok().filter(|v| !v.trim().is_empty()))
        .unwrap_or_else(|| "This computer".to_string())
}

/// Step 1 of connecting: normalize the address and check it is a Flexis server.
#[tauri::command]
pub async fn check_server(state: State<'_, AppState>, url: String) -> AppResult<ServerInfo> {
    let origin = normalize_origin(&url)?;
    log::info!("checking server {origin}");
    let result = state.api.info(&origin).await;
    match &result {
        Ok(info) => log::info!("server ok: {} (api {:?})", info.server_name, info.api_version),
        Err(e) => log::warn!("server check failed for {origin}: {e:?}"),
    }
    result
}

/// Step 2: start pairing. The server is checked again here so the UI cannot skip step 1.
#[tauri::command]
pub async fn start_pairing(
    app: AppHandle,
    state: State<'_, AppState>,
    origin: String,
    device_name: String,
) -> AppResult<PairingTicket> {
    let origin = normalize_origin(&origin)?;
    let info = state.api.info(&origin).await?;
    let device_name = {
        let n = device_name.trim();
        if n.is_empty() {
            default_device_name()
        } else {
            n.chars().take(64).collect()
        }
    };
    session::start_pairing(&app, origin, info.server_name, device_name).await
}

#[tauri::command]
pub fn cancel_pairing(state: State<'_, AppState>) {
    session::cancel_pairing(&state);
}

/// Opens the approval page of the current pairing in the browser.
#[tauri::command]
pub fn open_pairing_page(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let url = lock(&state.pairing)
        .as_ref()
        .map(|p| p.verification_url.clone())
        .ok_or(AppError::Other("No pairing in progress.".into()))?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| AppError::Other(e.to_string()))
}

/// Opens a link in the default browser (Open in Flexis, About links). See `safe_external_url`.
#[tauri::command]
pub fn open_url(app: AppHandle, state: State<'_, AppState>, url: String) -> AppResult<()> {
    let s = state.settings();
    let origin = s.origin.or(s.last_origin);
    let url = safe_external_url(&url, origin.as_deref())?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| AppError::Other(e.to_string()))
}

#[tauri::command]
pub fn update_settings(app: AppHandle, state: State<'_, AppState>, patch: SettingsPatch) -> AppResult<UiSettings> {
    if let Some(enable) = patch.start_with_windows {
        set_autostart(&app, enable)?;
    }
    state.update_settings(|s| {
        if patch.reset_labels == Some(true) {
            s.labels = None;
        } else if let Some(mut labels) = patch.labels.clone() {
            labels.sort();
            labels.dedup();
            s.labels = Some(labels);
        }
        patch.apply_preferences(s);
    });
    if patch.theme.is_some() {
        crate::apply_theme(&app);
    }
    if patch.notification_style.is_some() && !state.settings().uses_popups() {
        crate::popup::clear(&app);
    }
    state.emit_settings(&app);
    Ok(state.ui_settings(&app))
}

#[cfg(desktop)]
pub fn set_autostart(app: &AppHandle, enable: bool) -> AppResult<()> {
    use tauri_plugin_autostart::ManagerExt;
    let al = app.autolaunch();
    let r = if enable { al.enable() } else { al.disable() };
    r.map_err(|e| AppError::Other(format!("Could not change the startup setting: {e}")))
}

#[cfg(not(desktop))]
pub fn set_autostart(_app: &AppHandle, _enable: bool) -> AppResult<()> {
    Ok(())
}

/// Pause notifications until a time (Unix ms), indefinitely, or resume (neither).
#[tauri::command]
pub fn set_pause(
    app: AppHandle,
    state: State<'_, AppState>,
    until: Option<i64>,
    indefinite: Option<bool>,
) -> UiSettings {
    state.update_settings(|s| {
        s.paused = if indefinite == Some(true) {
            Some(Pause::Indefinite)
        } else {
            until.filter(|u| *u > now_ms()).map(|until| Pause::Until { until })
        };
    });
    state.emit_settings(&app);
    state.ui_settings(&app)
}

/// Refreshes the account and label list from `GET /me`.
#[tauri::command]
pub async fn refresh_account(app: AppHandle, state: State<'_, AppState>) -> AppResult<Option<Account>> {
    let (origin, token) = state.credentials().ok_or(AppError::NotSignedIn)?;
    let me = match state.api.me(&origin, &token).await {
        Err(AppError::Unauthorized) => {
            session::sign_out_local(
                &app,
                Some("Your Flexis server no longer accepts this computer's sign-in. Please connect again."),
            );
            return Err(AppError::Unauthorized);
        }
        r => r?,
    };
    state.update_settings(|s| {
        if me.user_name.is_some() {
            s.user_name = me.user_name.clone();
        }
        s.group_name = me.group_name.clone();
        if me.device_name.is_some() {
            s.device_name = me.device_name.clone();
        }
        if !me.labels.is_empty() {
            s.known_labels = me.labels.clone();
        }
        if !me.default_labels.is_empty() {
            s.default_labels = me.default_labels.clone();
        }
    });
    state.emit_settings(&app);
    Ok(session::account(&state))
}

#[tauri::command]
pub fn send_test_notification(app: AppHandle) {
    crate::notify::test_toast(&app);
}

/// Opens the folder with Flexis.log and crash.log (for troubleshooting).
#[tauri::command]
pub fn open_logs_folder(app: AppHandle) -> AppResult<()> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_log_dir()
        .ok()
        .or_else(crate::crash::log_dir)
        .ok_or(AppError::Other("The logs folder could not be found.".into()))?;
    let _ = std::fs::create_dir_all(&dir);
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| AppError::Other(e.to_string()))
}

/// Marks feed items as read (`ids`), or all of them when `ids` is omitted.
#[tauri::command]
pub fn mark_read(app: AppHandle, ids: Option<Vec<String>>) {
    session::mark_read(&app, ids.as_deref());
}

#[tauri::command]
pub fn reconnect_now(app: AppHandle) {
    session::reconnect_now(&app);
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SignOutResult {
    /// False when the server could not be told (the device stays listed there until removed).
    server_confirmed: bool,
}

/// Unpairs on the server (`DELETE /me`), then forgets the token locally either way.
#[tauri::command]
pub async fn sign_out(app: AppHandle, state: State<'_, AppState>) -> AppResult<SignOutResult> {
    let server_confirmed = match state.credentials() {
        Some((origin, token)) => match state.api.delete_me(&origin, &token).await {
            Ok(()) | Err(AppError::Unauthorized) => true,
            Err(e) => {
                log::warn!("could not unpair on the server: {e}");
                false
            }
        },
        None => true,
    };
    session::sign_out_local(&app, None);
    Ok(SignOutResult { server_confirmed })
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> AppResult<UpdateUi> {
    updates::check(&app, false).await
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> AppResult<()> {
    updates::install(&app).await
}
