//! Shared application state, managed by Tauri (`app.state::<AppState>()`).
//! Locks are std mutexes and are never held across an `.await`.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::Instant;

use tauri::async_runtime::JoinHandle;
use tauri::menu::MenuItem;
use tauri::{AppHandle, Emitter, Manager, Wry};

use crate::api::Api;
use crate::models::{ConnectionStatus, MailEvent};
use crate::settings::{self, Settings, UiSettings};
use crate::updates::UpdateUi;

/// A pairing in progress. `device_code` is the secret the app polls with; it never reaches the UI.
pub struct Pairing {
    pub origin: String,
    pub server_name: String,
    pub device_name: String,
    pub device_code: String,
    pub verification_url: String,
    pub task: Option<JoinHandle<()>>,
}

pub struct TrayHandles {
    pub status: MenuItem<Wry>,
    pub pause: MenuItem<Wry>,
}

pub struct AppState {
    pub api: Api,
    pub app_version: String,
    config_dir: PathBuf,
    data_dir: PathBuf,
    pub settings: Mutex<Settings>,
    /// Device token for `settings.origin`, loaded from the credential store. Never sent to the UI.
    pub token: Mutex<Option<String>>,
    pub feed: Mutex<Vec<MailEvent>>,
    pub status: Mutex<ConnectionStatus>,
    pub live_task: Mutex<Option<JoinHandle<()>>>,
    pub pairing: Mutex<Option<Pairing>>,
    pub update_ui: Mutex<UpdateUi>,
    /// The update found by the last check, installed by `updates::install`.
    pub pending_update: Mutex<Option<crate::updates::Release>>,
    /// Times of recent toasts, for burst limiting.
    pub toast_times: Mutex<VecDeque<Instant>>,
    pub suppressed_toasts: Mutex<u32>,
    pub tray: Mutex<Option<TrayHandles>>,
    /// The Flexis popup window: toasts waiting for its page to load, and whether it has.
    pub popup: Mutex<crate::popup::PopupState>,
    pub last_popup_sound: Mutex<Option<Instant>>,
}

/// Poison-tolerant lock: a panic in one task must not take the whole app down.
pub fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|p| p.into_inner())
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

impl AppState {
    pub fn new(app: &AppHandle) -> Self {
        let config_dir = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
        let data_dir = app.path().app_local_data_dir().unwrap_or_else(|_| config_dir.clone());
        let settings: Settings = settings::load_json(&settings::settings_path(&config_dir));
        let feed: Vec<MailEvent> = if settings.origin.is_some() {
            settings::load_json(&settings::feed_path(&data_dir))
        } else {
            Vec::new()
        };
        let app_version = app.package_info().version.to_string();
        Self {
            api: Api::new(&app_version),
            app_version,
            config_dir,
            data_dir,
            settings: Mutex::new(settings),
            token: Mutex::new(None),
            feed: Mutex::new(feed),
            status: Mutex::new(ConnectionStatus::SignedOut),
            live_task: Mutex::new(None),
            pairing: Mutex::new(None),
            update_ui: Mutex::new(UpdateUi::default()),
            #[cfg(desktop)]
            pending_update: Mutex::new(None),
            toast_times: Mutex::new(VecDeque::new()),
            suppressed_toasts: Mutex::new(0),
            tray: Mutex::new(None),
            popup: Mutex::new(Default::default()),
            last_popup_sound: Mutex::new(None),
        }
    }

    pub fn settings(&self) -> Settings {
        lock(&self.settings).clone()
    }

    /// Mutates and persists settings.
    pub fn update_settings<R>(&self, f: impl FnOnce(&mut Settings) -> R) -> R {
        let mut s = lock(&self.settings);
        let r = f(&mut s);
        settings::save_json(&settings::settings_path(&self.config_dir), &*s);
        r
    }

    pub fn save_feed(&self) {
        let feed = lock(&self.feed).clone();
        settings::save_json(&settings::feed_path(&self.data_dir), &feed);
    }

    /// `(origin, token)` when signed in.
    pub fn credentials(&self) -> Option<(String, String)> {
        let origin = lock(&self.settings).origin.clone()?;
        let token = lock(&self.token).clone()?;
        Some((origin, token))
    }

    pub fn ui_settings(&self, app: &AppHandle) -> UiSettings {
        let s = self.settings();
        let pause = s.active_pause(now_ms());
        UiSettings {
            labels: s.effective_labels(),
            known_labels: s.known_labels.clone(),
            default_labels: s.default_labels(),
            sound: s.sound,
            close_to_tray: s.close_to_tray,
            auto_install_updates: s.auto_install_updates,
            start_with_windows: autostart_enabled(app),
            paused: pause.is_some(),
            paused_until: pause.flatten(),
            quiet_now: s.in_quiet_hours(),
            notification_style: s.notification_style.clone(),
            popup_seconds: s.popup_seconds,
            theme: s.theme.clone(),
            quiet_hours: s.quiet_hours.clone(),
        }
    }

    pub fn set_status(&self, app: &AppHandle, status: ConnectionStatus) {
        {
            let mut cur = lock(&self.status);
            if *cur == status {
                return;
            }
            *cur = status.clone();
        }
        let _ = app.emit("connection-status", &status);
        crate::tray::refresh(app);
    }

    pub fn emit_settings(&self, app: &AppHandle) {
        let _ = app.emit("settings-changed", self.ui_settings(app));
        crate::tray::refresh(app);
    }
}

#[cfg(desktop)]
pub fn autostart_enabled(app: &AppHandle) -> bool {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[cfg(not(desktop))]
pub fn autostart_enabled(_app: &AppHandle) -> bool {
    false
}
