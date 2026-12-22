//! App settings, persisted as JSON in the app config dir (`settings.json`), and the recent
//! activity feed (`feed.json`, app data dir). The device token is NOT stored here (see
//! `credentials.rs`).

use std::path::{Path, PathBuf};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

use crate::models::{Label, MailEvent};

pub const FALLBACK_DEFAULT_LABELS: [&str; 2] = ["schedule", "availability"];
pub const FEED_LIMIT: usize = 100;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Pause {
    /// Paused until this time (Unix ms).
    Until {
        until: i64,
    },
    Indefinite,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    // Account (set when paired)
    pub origin: Option<String>,
    pub server_name: Option<String>,
    pub device_id: Option<String>,
    pub device_name: Option<String>,
    pub user_name: Option<String>,
    /// The last server used, to pre-fill the Connect screen after signing out.
    pub last_origin: Option<String>,

    /// Labels to notify for; `None` = the server's defaults.
    pub labels: Option<Vec<String>>,
    /// Cached from `GET /me` so Settings works offline.
    pub known_labels: Vec<Label>,
    pub default_labels: Vec<String>,

    pub sound: bool,
    pub close_to_tray: bool,
    pub auto_install_updates: bool,
    pub paused: Option<Pause>,

    /// Cursor of the last mail event processed; used as `since` on reconnect.
    pub last_cursor: Option<String>,

    pub autostart_initialized: bool,
    pub tray_hint_shown: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            origin: None,
            server_name: None,
            device_id: None,
            device_name: None,
            user_name: None,
            last_origin: None,
            labels: None,
            known_labels: Vec::new(),
            default_labels: Vec::new(),
            sound: true,
            close_to_tray: true,
            auto_install_updates: false,
            paused: None,
            last_cursor: None,
            autostart_initialized: false,
            tray_hint_shown: false,
        }
    }
}

impl Settings {
    pub fn default_labels(&self) -> Vec<String> {
        if self.default_labels.is_empty() {
            FALLBACK_DEFAULT_LABELS.iter().map(|s| s.to_string()).collect()
        } else {
            self.default_labels.clone()
        }
    }

    /// The labels the user wants notifications for.
    pub fn effective_labels(&self) -> Vec<String> {
        self.labels.clone().unwrap_or_else(|| self.default_labels())
    }

    /// `Some(until)` while paused (`None` inside = indefinitely). Expired pauses count as not paused.
    pub fn active_pause(&self, now_ms: i64) -> Option<Option<i64>> {
        match &self.paused {
            Some(Pause::Indefinite) => Some(None),
            Some(Pause::Until { until }) if *until > now_ms => Some(Some(*until)),
            _ => None,
        }
    }

    /// Forget the account but keep app preferences.
    pub fn clear_account(&mut self) {
        if self.origin.is_some() {
            self.last_origin = self.origin.take();
        }
        self.server_name = None;
        self.device_id = None;
        self.device_name = None;
        self.user_name = None;
        self.last_cursor = None;
    }
}

/// What the Settings / About pages show.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UiSettings {
    pub labels: Vec<String>,
    pub known_labels: Vec<Label>,
    pub default_labels: Vec<String>,
    pub sound: bool,
    pub close_to_tray: bool,
    pub auto_install_updates: bool,
    pub start_with_windows: bool,
    pub paused: bool,
    /// Unix ms; `None` with `paused` = until resumed.
    pub paused_until: Option<i64>,
}

/// Partial update from the UI; omitted fields are unchanged.
#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SettingsPatch {
    pub labels: Option<Vec<String>>,
    pub reset_labels: Option<bool>,
    pub sound: Option<bool>,
    pub close_to_tray: Option<bool>,
    pub auto_install_updates: Option<bool>,
    pub start_with_windows: Option<bool>,
}

pub fn settings_path(config_dir: &Path) -> PathBuf {
    config_dir.join("settings.json")
}

pub fn feed_path(data_dir: &Path) -> PathBuf {
    data_dir.join("feed.json")
}

pub fn load_json<T: DeserializeOwned + Default>(path: &Path) -> T {
    match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|e| {
            log::warn!("ignoring unreadable {}: {e}", path.display());
            T::default()
        }),
        Err(_) => T::default(),
    }
}

/// Writes via a temp file + rename so a crash never leaves half a file behind.
pub fn save_json<T: Serialize>(path: &Path, value: &T) {
    let result = (|| -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, serde_json::to_vec_pretty(value)?)?;
        std::fs::rename(&tmp, path)
    })();
    if let Err(e) = result {
        log::error!("could not save {}: {e}", path.display());
    }
}

pub fn trim_feed(feed: &mut Vec<MailEvent>) {
    feed.truncate(FEED_LIMIT);
}
