//! Windows toast notifications.

use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::models::MailEvent;
use crate::state::{lock, AppState};

/// At most this many toasts per window; the rest are summarized in one toast.
const BURST_MAX: usize = 3;
const BURST_WINDOW: Duration = Duration::from_secs(10);

/// "Ann Lee <ann@x.com>" -> "Ann Lee"; "ann@x.com" -> "ann@x.com".
pub fn display_name(from: &str) -> String {
    let from = from.trim();
    if let Some(lt) = from.find('<') {
        let name = from[..lt].trim().trim_matches('"').trim();
        if !name.is_empty() {
            return name.to_string();
        }
        return from[lt + 1..].trim_end_matches('>').trim().to_string();
    }
    from.trim_matches('"').to_string()
}

fn shorten(s: &str, max: usize) -> String {
    let s = s.trim();
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max - 1).collect();
    out = out.trim_end().to_string();
    out.push('…');
    out
}

fn show(app: &AppHandle, title: &str, body: &str) {
    let sound = app.state::<AppState>().settings().sound;
    let mut builder = app.notification().builder().title(title).body(body);
    if sound {
        builder = builder.sound("Default");
    }
    if let Err(e) = builder.show() {
        log::warn!("could not show notification: {e}");
    }
}

/// Toast for a labelled mail, with burst limiting (a reconnect can deliver up to 50 at once).
pub fn mail_toast(app: &AppHandle, ev: &MailEvent) {
    let state = app.state::<AppState>();
    let now = Instant::now();
    let allowed = {
        let mut times = lock(&state.toast_times);
        while times.front().is_some_and(|t| now.duration_since(*t) > BURST_WINDOW) {
            times.pop_front();
        }
        if times.len() < BURST_MAX {
            times.push_back(now);
            true
        } else {
            false
        }
    };

    if allowed {
        let label = if ev.label_name.is_empty() {
            &ev.label
        } else {
            &ev.label_name
        };
        let mut sender = display_name(&ev.from);
        if sender.is_empty() {
            sender = ev.mailbox_email.clone();
        }
        let title = shorten(&format!("{label} · {sender}"), 60);
        let subject = if ev.subject.trim().is_empty() {
            "(no subject)"
        } else {
            &ev.subject
        };
        show(app, &title, &shorten(subject, 120));
        return;
    }

    // Over the limit: count it and show one summary when the burst is over.
    let first = {
        let mut n = lock(&state.suppressed_toasts);
        *n += 1;
        *n == 1
    };
    if first {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(BURST_WINDOW).await;
            let state = app.state::<AppState>();
            let n = std::mem::take(&mut *lock(&state.suppressed_toasts));
            if n > 0 {
                let title = if n == 1 {
                    "1 more labelled mail".to_string()
                } else {
                    format!("{n} more labelled mails")
                };
                show(&app, &title, "Open Flexis to see them in Activity.");
            }
        });
    }
}

pub fn test_toast(app: &AppHandle) {
    show(app, "Schedule · Flexis", "This is a test notification. You're all set.");
}

pub fn info_toast(app: &AppHandle, title: &str, body: &str) {
    show(app, title, body);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(display_name("Ann Lee <ann@x.com>"), "Ann Lee");
        assert_eq!(display_name("\"Lee, Ann\" <ann@x.com>"), "Lee, Ann");
        assert_eq!(display_name("<ann@x.com>"), "ann@x.com");
        assert_eq!(display_name("ann@x.com"), "ann@x.com");
        assert_eq!(shorten("abcdef", 4), "abc…");
    }
}
