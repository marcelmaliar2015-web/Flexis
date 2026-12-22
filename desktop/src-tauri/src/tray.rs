//! Notification-area (tray) icon and menu.

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

use crate::models::ConnectionStatus;
use crate::settings::Pause;
use crate::state::{lock, now_ms, AppState, TrayHandles};

const TRAY_ID: &str = "main";

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let status = MenuItem::with_id(app, "status", "Flexis", false, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open Flexis", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pause notifications for 1 hour", true, None::<&str>)?;
    let updates = MenuItem::with_id(app, "updates", "Check for updates", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Flexis", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &status,
            &PredefinedMenuItem::separator(app)?,
            &open,
            &pause,
            &updates,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Flexis")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => crate::show_main_window(app),
            "pause" => toggle_pause(app),
            "updates" => {
                crate::show_main_window(app);
                let _ = app.emit("navigate", "about");
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = crate::updates::check(&app, false).await;
                });
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;

    *lock(&app.state::<AppState>().tray) = Some(TrayHandles { status, pause });
    refresh(app);
    Ok(())
}

fn toggle_pause(app: &AppHandle) {
    let state = app.state::<AppState>();
    let paused = state.settings().active_pause(now_ms()).is_some();
    state.update_settings(|s| {
        s.paused = if paused {
            None
        } else {
            Some(Pause::Until {
                until: now_ms() + 60 * 60 * 1000,
            })
        };
    });
    state.emit_settings(app);
}

/// Updates tooltip and menu texts from the current state.
pub fn refresh(app: &AppHandle) {
    let state = app.state::<AppState>();
    let status = lock(&state.status).clone();
    let settings = state.settings();
    let paused = settings.active_pause(now_ms()).is_some();
    let host = settings.origin.as_deref().map(crate::api::display_host);

    let status_text = match (&status, host) {
        (ConnectionStatus::Connected, Some(h)) => format!("Connected to {h}"),
        (ConnectionStatus::Connected, None) => "Connected".to_string(),
        (ConnectionStatus::Connecting, _) => "Connecting…".to_string(),
        (ConnectionStatus::Offline { .. }, _) => "Offline, retrying".to_string(),
        (ConnectionStatus::SignedOut, _) => "Not connected".to_string(),
    };
    let update_ready = lock(&state.update_ui).status == "available";
    let mut tooltip = format!("Flexis: {status_text}");
    if paused {
        tooltip.push_str(" (notifications paused)");
    }
    if update_ready {
        tooltip.push_str(" · update available");
    }

    // Clone the handles out of the lock: menu setters may wait for the main thread.
    let handles = lock(&state.tray).as_ref().map(|h| (h.status.clone(), h.pause.clone()));
    if let Some((status_item, pause_item)) = handles {
        let _ = status_item.set_text(&status_text);
        let _ = pause_item.set_text(if paused {
            "Resume notifications"
        } else {
            "Pause notifications for 1 hour"
        });
        let _ = pause_item.set_enabled(!matches!(status, ConnectionStatus::SignedOut));
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}
