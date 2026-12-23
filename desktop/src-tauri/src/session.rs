//! Signed-in session: pairing, the live event stream, the activity feed and signing out.

use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::credentials;
use crate::error::{AppError, AppResult};
use crate::models::*;
use crate::notify;
use crate::settings::trim_feed;
use crate::sse::{Chunk, SseItem, SseParser};
use crate::state::{lock, now_ms, AppState, Pairing};

/// The server pings every 20 s; this long without a byte means the connection is dead.
const IDLE_TIMEOUT: Duration = Duration::from_secs(60);
const BACKOFF_MIN_S: f64 = 1.0;
const BACKOFF_MAX_S: f64 = 60.0;
const RECENT_TAKE: u32 = 30;

// ---------------------------------------------------------------- startup / sign-out

/// Loads the token for the saved origin and starts the live connection, if signed in.
pub fn resume(app: &AppHandle) {
    let state = app.state::<AppState>();
    let Some(origin) = state.settings().origin else {
        state.set_status(app, ConnectionStatus::SignedOut);
        return;
    };
    match credentials::load_token(&origin) {
        Ok(Some(token)) => {
            *lock(&state.token) = Some(token);
            start_live(app);
        }
        Ok(None) => {
            log::warn!("no device token stored for {origin}; signing out");
            sign_out_local(
                app,
                Some("This computer's sign-in was not found. Please connect again."),
            );
        }
        Err(e) => {
            // The credential store may be temporarily unavailable; don't throw the account away.
            log::error!("could not read device token: {e}");
            state.set_status(
                app,
                ConnectionStatus::Offline {
                    retry_at: now_ms() + 60_000,
                    message: e.to_string(),
                },
            );
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_secs(60)).await;
                resume(&app);
            });
        }
    }
}

pub fn account(state: &AppState) -> Option<Account> {
    let s = state.settings();
    let origin = s.origin.clone()?;
    lock(&state.token).as_ref()?;
    let host = crate::api::display_host(&origin);
    Some(Account {
        server_name: s.server_name.clone().unwrap_or_else(|| host.clone()),
        host,
        origin,
        user_name: s.user_name.clone().unwrap_or_default(),
        device_name: s.device_name.clone().unwrap_or_default(),
        device_id: s.device_id.clone().unwrap_or_default(),
        group_name: s.group_name.clone(),
    })
}

fn stop_live(state: &AppState) {
    if let Some(task) = lock(&state.live_task).take() {
        task.abort();
    }
}

/// Forgets the account on this computer (token, account settings, feed) and tells the UI.
/// `reason` is shown on the Connect screen when the app signed out on its own.
pub fn sign_out_local(app: &AppHandle, reason: Option<&str>) {
    let state = app.state::<AppState>();
    stop_live(&state);
    if let Some(origin) = state.settings().origin {
        if let Err(e) = credentials::delete_token(&origin) {
            log::error!("could not delete device token: {e}");
        }
    }
    *lock(&state.token) = None;
    let origin = state.update_settings(|s| {
        s.clear_account();
        s.last_origin.clone()
    });
    lock(&state.feed).clear();
    state.save_feed();
    state.set_status(app, ConnectionStatus::SignedOut);
    let _ = app.emit(
        "session-ended",
        SessionEnded {
            reason: reason.unwrap_or_default().to_string(),
            origin,
        },
    );
    if reason.is_some() {
        crate::show_main_window(app);
    }
}

// ---------------------------------------------------------------- pairing

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingUpdate {
    /// pending | approved | denied | expired | error
    pub status: String,
    pub message: Option<String>,
    pub account: Option<Account>,
}

fn emit_pairing(app: &AppHandle, status: &str, message: Option<String>, account: Option<Account>) {
    let _ = app.emit(
        "pairing",
        PairingUpdate {
            status: status.into(),
            message,
            account,
        },
    );
}

pub fn cancel_pairing(state: &AppState) {
    if let Some(mut p) = lock(&state.pairing).take() {
        if let Some(t) = p.task.take() {
            t.abort();
        }
    }
}

pub async fn start_pairing(
    app: &AppHandle,
    origin: String,
    server_name: String,
    device_name: String,
) -> AppResult<PairingTicket> {
    let state = app.state::<AppState>();
    cancel_pairing(&state);
    let start = state.api.pair_start(&origin, &device_name, &state.app_version).await?;
    let verification_raw = start
        .verification_uri_complete
        .clone()
        .or_else(|| start.verification_uri.clone())
        .unwrap_or_else(|| format!("/devices/pair?code={}", start.user_code));
    let verification_url = crate::api::safe_external_url(&verification_raw, Some(&origin))?;
    let interval = start.interval.unwrap_or(5).clamp(1, 60);
    let expires_at = now_ms() + (start.expires_in as i64) * 1000;

    let ticket = PairingTicket {
        user_code: start.user_code.clone(),
        verification_uri: verification_url.clone(),
        expires_at,
        interval,
        host: crate::api::display_host(&origin),
        device_name: device_name.clone(),
    };

    *lock(&state.pairing) = Some(Pairing {
        origin: origin.clone(),
        server_name,
        device_name,
        device_code: start.device_code,
        verification_url,
        task: None,
    });
    let task = tauri::async_runtime::spawn(poll_pairing(app.clone(), interval, expires_at));
    if let Some(p) = lock(&state.pairing).as_mut() {
        p.task = Some(task);
    }
    Ok(ticket)
}

async fn poll_pairing(app: AppHandle, mut interval: u64, expires_at: i64) {
    let state = app.state::<AppState>();
    let mut network_failures = 0u32;
    loop {
        tokio::time::sleep(Duration::from_secs(interval)).await;
        let Some((origin, device_code)) = lock(&state.pairing)
            .as_ref()
            .map(|p| (p.origin.clone(), p.device_code.clone()))
        else {
            return;
        };
        if now_ms() > expires_at + 5_000 {
            emit_pairing(&app, "expired", None, None);
            lock(&state.pairing).take();
            return;
        }
        let result = state.api.pair_poll(&origin, &device_code).await;
        match result {
            Ok(r) => {
                network_failures = 0;
                match r.status.as_str() {
                    "pending" | "authorization_pending" => {}
                    "slow_down" => interval += 5, // RFC 8628 §3.5
                    "approved" => {
                        let Some(token) = r.token.filter(|t| !t.is_empty()) else {
                            emit_pairing(
                                &app,
                                "error",
                                Some("The server approved the pairing but sent no device token.".into()),
                                None,
                            );
                            lock(&state.pairing).take();
                            return;
                        };
                        let pairing = lock(&state.pairing).take();
                        let Some(p) = pairing else { return };
                        match finish_pairing(&app, p, token, r.device_id, r.user_name) {
                            Ok(account) => emit_pairing(&app, "approved", None, Some(account)),
                            Err(e) => emit_pairing(&app, "error", Some(e.to_string()), None),
                        }
                        return;
                    }
                    "denied" | "access_denied" => {
                        emit_pairing(&app, "denied", None, None);
                        lock(&state.pairing).take();
                        return;
                    }
                    "expired" | "expired_token" => {
                        emit_pairing(&app, "expired", None, None);
                        lock(&state.pairing).take();
                        return;
                    }
                    other => log::warn!("unknown pairing status {other:?}"),
                }
            }
            Err(e) => {
                // Keep polling through short outages; give up after about a minute of failures.
                network_failures += 1;
                log::warn!("pairing poll failed: {e}");
                if network_failures >= 12 || !matches!(e, AppError::Network(_)) {
                    emit_pairing(&app, "error", Some(e.to_string()), None);
                    lock(&state.pairing).take();
                    return;
                }
            }
        }
    }
}

fn finish_pairing(
    app: &AppHandle,
    p: Pairing,
    token: String,
    device_id: Option<String>,
    user_name: Option<String>,
) -> AppResult<Account> {
    let state = app.state::<AppState>();
    // Replace any previous account first (normally there is none while pairing).
    stop_live(&state);
    if let Some(old) = state.settings().origin {
        if old != p.origin {
            let _ = credentials::delete_token(&old);
        }
    }
    credentials::store_token(&p.origin, &token)?;
    *lock(&state.token) = Some(token);
    state.update_settings(|s| {
        s.origin = Some(p.origin.clone());
        s.last_origin = Some(p.origin.clone());
        s.server_name = Some(p.server_name.clone());
        s.device_name = Some(p.device_name.clone());
        s.device_id = device_id;
        s.user_name = user_name;
        s.last_cursor = None;
    });
    lock(&state.feed).clear();
    state.save_feed();
    start_live(app);
    account(&state).ok_or(AppError::NotSignedIn)
}

// ---------------------------------------------------------------- live connection

pub fn start_live(app: &AppHandle) {
    let state = app.state::<AppState>();
    stop_live(&state);
    let task = tauri::async_runtime::spawn(live_loop(app.clone()));
    *lock(&state.live_task) = Some(task);
}

/// Restart the stream now (e.g. "Retry now" in the UI, or the network came back).
pub fn reconnect_now(app: &AppHandle) {
    if app.state::<AppState>().credentials().is_some() {
        start_live(app);
    }
}

enum StreamEnd {
    Revoked,
    Closed,
}

async fn live_loop(app: AppHandle) {
    let state = app.state::<AppState>();
    let mut attempt: u32 = 0;
    let mut bootstrapped = false;
    loop {
        let Some((origin, token)) = state.credentials() else {
            state.set_status(&app, ConnectionStatus::SignedOut);
            return;
        };
        state.set_status(&app, ConnectionStatus::Connecting);

        let result = async {
            if !bootstrapped {
                bootstrap(&app, &origin, &token).await?;
                bootstrapped = true;
            }
            run_stream(&app, &origin, &token, &mut attempt).await
        }
        .await;

        match result {
            Ok(StreamEnd::Revoked) => {
                sign_out_local(
                    &app,
                    Some("This computer was removed from your Flexis account (device access was revoked)."),
                );
                return;
            }
            Err(AppError::Unauthorized) => {
                sign_out_local(
                    &app,
                    Some("Your Flexis server no longer accepts this computer's sign-in. Please connect again."),
                );
                return;
            }
            Ok(StreamEnd::Closed) => log::info!("event stream closed by the server"),
            Err(e) => log::warn!("event stream error: {e}"),
        }

        let delay = backoff_delay(attempt);
        attempt = attempt.saturating_add(1);
        let message = if attempt <= 1 {
            "Connection lost".to_string()
        } else {
            "Can't reach the server".to_string()
        };
        state.set_status(
            &app,
            ConnectionStatus::Offline {
                retry_at: now_ms() + delay.as_millis() as i64,
                message,
            },
        );
        tokio::time::sleep(delay).await;
    }
}

/// 1 s, 2 s, 4 s … capped at 60 s, with ±20 % jitter so many clients don't reconnect in lockstep.
fn backoff_delay(attempt: u32) -> Duration {
    let base = (BACKOFF_MIN_S * 2f64.powi(attempt.min(10) as i32)).min(BACKOFF_MAX_S);
    // Cheap jitter source; cryptographic randomness is not needed here.
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    let jitter = (nanos % 1000) as f64 / 1000.0 * 0.4 - 0.2;
    Duration::from_secs_f64((base * (1.0 + jitter)).max(0.5))
}

/// Refreshes account details and labels, and fills the feed from `recent` (no toasts).
async fn bootstrap(app: &AppHandle, origin: &str, token: &str) -> AppResult<()> {
    let state = app.state::<AppState>();
    let me = state.api.me(origin, token).await?;
    state.update_settings(|s| {
        if me.device_id.is_some() {
            s.device_id = me.device_id.clone();
        }
        if me.device_name.is_some() {
            s.device_name = me.device_name.clone();
        }
        if me.user_name.is_some() {
            s.user_name = me.user_name.clone();
        }
        s.group_name = me.group_name.clone();
        if !me.labels.is_empty() {
            s.known_labels = me.labels.clone();
        }
        if !me.default_labels.is_empty() {
            s.default_labels = me.default_labels.clone();
        }
    });
    let _ = app.emit("account-changed", account(&state));
    state.emit_settings(app);

    let recent = state.api.recent(origin, token, RECENT_TAKE).await?;
    let wanted = state.settings().effective_labels();
    {
        let mut feed = lock(&state.feed);
        // Right after pairing the history is old news: show it as read. Later, items missed while
        // offline stay unread.
        let first_fill = feed.is_empty();
        // Merge: keep what we had (it may include older items), add the server's, newest first.
        for mut item in recent.items.into_iter().filter(|e| wanted.contains(&e.label)) {
            if !feed.iter().any(|f| f.id == item.id) {
                item.read = first_fill;
                feed.push(item);
            }
        }
        feed.sort_by_key(|e| std::cmp::Reverse(sort_key(e)));
        trim_feed(&mut feed);
    }
    state.save_feed();
    let _ = app.emit("feed-reset", lock(&state.feed).clone());
    if state.settings().last_cursor.is_none() {
        if let Some(c) = recent.cursor {
            state.update_settings(|s| s.last_cursor = Some(c));
        }
    }
    Ok(())
}

fn sort_key(e: &MailEvent) -> String {
    e.labeled_at
        .clone()
        .or_else(|| e.received_at.clone())
        .unwrap_or_default()
}

async fn run_stream(app: &AppHandle, origin: &str, token: &str, attempt: &mut u32) -> AppResult<StreamEnd> {
    let state = app.state::<AppState>();
    let since = state.settings().last_cursor;
    // Read on its own thread with blocking socket reads; dropping `stream` (this task being
    // aborted, or returning) cuts the connection.
    let mut stream = state.api.events(origin, token, since.as_deref(), IDLE_TIMEOUT).await?;
    let mut parser = SseParser::new();

    loop {
        // The socket read timeout normally fires first; this is a second guard.
        let chunk = match tokio::time::timeout(IDLE_TIMEOUT + Duration::from_secs(5), stream.next()).await {
            Err(_) => return Err(AppError::Network("no data from the server for 60 seconds".into())),
            Ok(Chunk::Error(AppError::Network(m))) if m.starts_with("no data from the server") => {
                return Err(AppError::Network("no data from the server for 60 seconds".into()))
            }
            Ok(Chunk::Error(e)) => return Err(e),
            Ok(Chunk::End) => return Ok(StreamEnd::Closed),
            Ok(Chunk::Data(bytes)) => bytes,
        };
        for item in parser.push(&chunk) {
            let SseItem::Event(ev) = item else { continue }; // comments (pings) just keep the timer alive
            match ev.event.as_str() {
                "ready" => {
                    *attempt = 0;
                    state.set_status(app, ConnectionStatus::Connected);
                    let data: ReadyData = serde_json::from_str(&ev.data).unwrap_or(ReadyData { cursor: None });
                    if state.settings().last_cursor.is_none() {
                        if let Some(c) = data.cursor {
                            state.update_settings(|s| s.last_cursor = Some(c));
                        }
                    }
                }
                "mail" => match serde_json::from_str::<MailEvent>(&ev.data) {
                    Ok(mail) => {
                        // A mail can arrive before `ready` (backlog); the stream is up either way.
                        *attempt = 0;
                        state.set_status(app, ConnectionStatus::Connected);
                        let cursor = ev
                            .id
                            .clone()
                            .or_else(|| Some(mail.cursor.clone()).filter(|c| !c.is_empty()));
                        handle_mail(app, mail, true);
                        if let Some(c) = cursor {
                            state.update_settings(|s| s.last_cursor = Some(c));
                        }
                    }
                    Err(e) => log::warn!("ignoring malformed mail event: {e}"),
                },
                "revoked" => return Ok(StreamEnd::Revoked),
                other => log::debug!("ignoring event {other:?}"),
            }
        }
    }
}

/// Marks feed items read (`ids`), or all when `None`, and sends the new feed to the UI.
pub fn mark_read(app: &AppHandle, ids: Option<&[String]>) {
    let state = app.state::<AppState>();
    let changed = {
        let mut feed = lock(&state.feed);
        let mut changed = false;
        for f in feed.iter_mut().filter(|f| !f.read) {
            let wanted = match ids {
                None => true,
                Some(ids) => ids.contains(&f.id),
            };
            if wanted {
                f.read = true;
                changed = true;
            }
        }
        changed
    };
    if changed {
        state.save_feed();
        let _ = app.emit("feed-reset", lock(&state.feed).clone());
    }
}

/// Adds a mail event to the feed and shows a toast, if its label is one the user chose.
pub fn handle_mail(app: &AppHandle, mut mail: MailEvent, toast: bool) {
    mail.read = false;
    let state = app.state::<AppState>();
    let settings = state.settings();
    if !settings.effective_labels().contains(&mail.label) {
        return;
    }
    {
        let mut feed = lock(&state.feed);
        if feed.iter().any(|f| f.id == mail.id) {
            return; // already seen (e.g. via `recent` or a replayed backlog)
        }
        feed.insert(0, mail.clone());
        trim_feed(&mut feed);
    }
    state.save_feed();
    let _ = app.emit("mail", &mail);
    if toast && settings.active_pause(now_ms()).is_none() && !settings.in_quiet_hours() {
        notify::mail_toast(app, &mail);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backoff_grows_and_caps() {
        assert!(backoff_delay(0) <= Duration::from_millis(1300));
        assert!(backoff_delay(3) >= Duration::from_millis(6000));
        assert!(backoff_delay(20) <= Duration::from_secs(73));
        assert!(backoff_delay(20) >= Duration::from_secs(47));
    }
}
