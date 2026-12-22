//! App settings, persisted as JSON in the app config dir (`settings.json`), and the recent
//! activity feed (`feed.json`, app data dir). The device token is NOT stored here (see
//! `credentials.rs`).

use std::path::{Path, PathBuf};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

use crate::models::{Label, MailEvent};

pub const FALLBACK_DEFAULT_LABELS: [&str; 2] = ["schedule", "availability"];
pub const FEED_LIMIT: usize = 100;

/// `notification_style`: the app's own branded popups (default) or plain Windows notifications.
pub const STYLE_FLEXIS: &str = "flexis";
pub const STYLE_WINDOWS: &str = "windows";
/// `theme`: follow Windows, or force light / dark.
pub const THEMES: [&str; 3] = ["system", "light", "dark"];
/// How long a Flexis popup stays (seconds); 0 = until dismissed.
pub const POPUP_SECONDS: [u32; 5] = [5, 8, 15, 30, 0];
pub const DEFAULT_POPUP_SECONDS: u32 = 8;

/// A daily time range (minutes after local midnight) without notifications; may wrap past midnight.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct QuietHours {
    pub enabled: bool,
    pub start: u16,
    pub end: u16,
}

impl Default for QuietHours {
    fn default() -> Self {
        Self {
            enabled: false,
            start: 22 * 60,
            end: 7 * 60,
        }
    }
}

impl QuietHours {
    /// Whether `minute` (0..1440, local time) falls inside the quiet range.
    pub fn contains(&self, minute: u16) -> bool {
        if !self.enabled || self.start == self.end {
            return false;
        }
        if self.start < self.end {
            minute >= self.start && minute < self.end
        } else {
            minute >= self.start || minute < self.end
        }
    }

    fn sanitized(mut self) -> Self {
        self.start = self.start.min(1439);
        self.end = self.end.min(1439);
        self
    }
}

/// Minutes after local midnight (Windows local time; UTC if the offset is unknown).
pub fn local_minute_of_day() -> u16 {
    let now = time::OffsetDateTime::now_local().unwrap_or_else(|_| time::OffsetDateTime::now_utc());
    now.hour() as u16 * 60 + now.minute() as u16
}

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
    /// The user's current Flexis group, when the server reports one.
    pub group_name: Option<String>,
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
    /// `flexis` (branded popups) or `windows` (system notifications).
    pub notification_style: String,
    /// Seconds a popup stays on screen; 0 = until dismissed.
    pub popup_seconds: u32,
    /// `system`, `light` or `dark`.
    pub theme: String,
    pub quiet_hours: QuietHours,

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
            group_name: None,
            last_origin: None,
            labels: None,
            known_labels: Vec::new(),
            default_labels: Vec::new(),
            sound: true,
            close_to_tray: true,
            auto_install_updates: false,
            paused: None,
            notification_style: STYLE_FLEXIS.to_string(),
            popup_seconds: DEFAULT_POPUP_SECONDS,
            theme: "system".to_string(),
            quiet_hours: QuietHours::default(),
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

    /// Whether notifications are muted right now by the daily quiet hours.
    pub fn in_quiet_hours(&self) -> bool {
        self.quiet_hours.contains(local_minute_of_day())
    }

    /// Branded popups unless the user chose Windows notifications.
    pub fn uses_popups(&self) -> bool {
        self.notification_style != STYLE_WINDOWS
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
        self.group_name = None;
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
    pub notification_style: String,
    pub popup_seconds: u32,
    pub theme: String,
    pub quiet_hours: QuietHours,
    /// Quiet hours are in effect at the moment the settings were sent.
    pub quiet_now: bool,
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
    pub notification_style: Option<String>,
    pub popup_seconds: Option<u32>,
    pub theme: Option<String>,
    pub quiet_hours: Option<QuietHours>,
}

impl SettingsPatch {
    /// Applies the app-preference fields (not labels / autostart) after validating them.
    pub fn apply_preferences(&self, s: &mut Settings) {
        if let Some(v) = self.sound {
            s.sound = v;
        }
        if let Some(v) = self.close_to_tray {
            s.close_to_tray = v;
        }
        if let Some(v) = self.auto_install_updates {
            s.auto_install_updates = v;
        }
        if let Some(v) = self.notification_style.as_deref() {
            if v == STYLE_FLEXIS || v == STYLE_WINDOWS {
                s.notification_style = v.to_string();
            }
        }
        if let Some(v) = self.popup_seconds {
            if POPUP_SECONDS.contains(&v) {
                s.popup_seconds = v;
            }
        }
        if let Some(v) = self.theme.as_deref() {
            if THEMES.contains(&v) {
                s.theme = v.to_string();
            }
        }
        if let Some(q) = self.quiet_hours.clone() {
            s.quiet_hours = q.sanitized();
        }
    }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quiet_hours_ranges() {
        let night = QuietHours { enabled: true, start: 22 * 60, end: 7 * 60 };
        assert!(night.contains(23 * 60));
        assert!(night.contains(0));
        assert!(night.contains(6 * 60 + 59));
        assert!(!night.contains(7 * 60));
        assert!(!night.contains(12 * 60));
        let day = QuietHours { enabled: true, start: 12 * 60, end: 13 * 60 };
        assert!(day.contains(12 * 60 + 30));
        assert!(!day.contains(13 * 60));
        assert!(!QuietHours { enabled: false, ..night.clone() }.contains(23 * 60));
        assert!(!QuietHours { enabled: true, start: 60, end: 60 }.contains(60));
    }

    #[test]
    fn patch_validates_preferences() {
        let mut s = Settings::default();
        assert!(s.uses_popups());
        SettingsPatch {
            notification_style: Some("windows".into()),
            popup_seconds: Some(15),
            theme: Some("dark".into()),
            ..Default::default()
        }
        .apply_preferences(&mut s);
        assert!(!s.uses_popups());
        assert_eq!(s.popup_seconds, 15);
        assert_eq!(s.theme, "dark");
        SettingsPatch {
            notification_style: Some("fancy".into()),
            popup_seconds: Some(9999),
            theme: Some("blue".into()),
            ..Default::default()
        }
        .apply_preferences(&mut s);
        assert_eq!(s.notification_style, "windows");
        assert_eq!(s.popup_seconds, 15);
        assert_eq!(s.theme, "dark");
    }

    #[test]
    fn old_settings_files_still_load() {
        let s: Settings = serde_json::from_str(r#"{"origin":"https://a.b","sound":false}"#).unwrap();
        assert!(!s.sound);
        assert!(s.uses_popups());
        assert_eq!(s.popup_seconds, DEFAULT_POPUP_SECONDS);
        assert_eq!(s.theme, "system");
    }
}
