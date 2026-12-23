//! Flexis Desktop core.
//!
//! Security model (ADR 060): every request to the Flexis server, and the device token, live in
//! this Rust core. The webview only calls the commands in `commands.rs` and listens to events:
//!
//! | event               | payload                                   |
//! |---------------------|-------------------------------------------|
//! | `connection-status` | `ConnectionStatus`                        |
//! | `mail`              | `MailEvent` (new feed item)               |
//! | `feed-reset`        | `MailEvent[]` (feed reloaded)             |
//! | `pairing`           | `PairingUpdate`                           |
//! | `session-ended`     | `SessionEnded` (signed out)               |
//! | `account-changed`   | `Account \| null`                          |
//! | `settings-changed`  | `UiSettings`                              |
//! | `update-state`      | `UpdateUi`                                |
//! | `navigate`          | page name (from the tray menu or a popup) |
//! | `focus-mail`        | feed item id to select (popup clicked)    |
//! | `popup-toast`       | `PopupToast` (popup window only)          |
//! | `popup-clear`       | — (popup window only)                     |

mod api;
mod commands;
mod crash;
mod credentials;
mod error;
mod models;
mod net;
mod notify;
mod popup;
mod session;
mod settings;
mod sse;
mod state;
mod tray;
mod updates;

use std::time::Duration;

use tauri::{AppHandle, Manager, WindowEvent};

use state::{now_ms, AppState};

/// Shows, restores and focuses the main window.
pub fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Applies the theme setting to the native parts of the main window (title bar).
pub fn apply_theme(app: &AppHandle) {
    let theme = match app.state::<AppState>().settings().theme.as_str() {
        "light" => Some(tauri::Theme::Light),
        "dark" => Some(tauri::Theme::Dark),
        _ => None,
    };
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.set_theme(theme);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    crash::install_hook();
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        // Must be the first plugin: a second launch just focuses the running app.
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                show_main_window(app)
            }))
            .plugin(tauri_plugin_autostart::Builder::new().arg("--minimized").build());
        // Updates: our own updater in updates.rs (tauri-plugin-updater's HTTP client uses tokio
        // sockets, which some Windows network filters crash on; see net.rs).
    }

    builder
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .level_for("flexis_desktop_lib", log::LevelFilter::Debug)
                .max_file_size(2_000_000)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            log::info!(
                "Flexis Desktop {} starting ({} {})",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS,
                std::env::consts::ARCH
            );
            let handle = app.handle().clone();
            app.manage(AppState::new(&handle));
            let state = app.state::<AppState>();

            #[cfg(desktop)]
            {
                // Start with Windows by default (installed builds only), once.
                if !state.settings().autostart_initialized {
                    if !cfg!(debug_assertions) {
                        let _ = commands::set_autostart(&handle, true);
                    }
                    state.update_settings(|s| s.autostart_initialized = true);
                }
                tray::create(&handle)?;
                updates::spawn_background_checks(&handle);
            }

            apply_theme(&handle);
            session::resume(&handle);
            spawn_pause_watcher(&handle);

            // Launched by autostart: stay in the tray, unless there is no account yet.
            let minimized = std::env::args().any(|a| a == "--minimized");
            if !minimized || state.settings().origin.is_none() {
                show_main_window(&handle);
            }
            log::info!("startup complete (signed in: {})", state.settings().origin.is_some());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                if window.label() != "main" {
                    // The popup is never closed, only hidden.
                    api.prevent_close();
                    return;
                }
                let state = app.state::<AppState>();
                if !state.settings().close_to_tray {
                    // The hidden popup window would otherwise keep the app running.
                    api.prevent_close();
                    app.exit(0);
                } else {
                    api.prevent_close();
                    let _ = window.hide();
                    if !state.settings().tray_hint_shown {
                        state.update_settings(|s| s.tray_hint_shown = true);
                        notify::info_toast(
                            app,
                            "Flexis is still running",
                            "You'll keep getting notifications. Open Flexis from the notification area.",
                        );
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_bootstrap,
            commands::check_server,
            commands::start_pairing,
            commands::cancel_pairing,
            commands::open_pairing_page,
            commands::open_url,
            commands::update_settings,
            commands::set_pause,
            commands::refresh_account,
            commands::send_test_notification,
            commands::open_logs_folder,
            commands::reconnect_now,
            commands::mark_read,
            popup::popup_ready,
            popup::popup_layout,
            popup::popup_open,
            commands::sign_out,
            commands::check_for_updates,
            commands::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Flexis");
}

/// Clears an expired timed pause so the UI and tray flip back to "on".
fn spawn_pause_watcher(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(20)).await;
            let state = app.state::<AppState>();
            let expired =
                matches!(state.settings().paused, Some(settings::Pause::Until { until }) if until <= now_ms());
            if expired {
                state.update_settings(|s| s.paused = None);
                state.emit_settings(&app);
            }
        }
    });
}
