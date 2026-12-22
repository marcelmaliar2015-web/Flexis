//! The Flexis notification popup: a small frameless, transparent, always-on-top window (label
//! `popup`, page `popup.html`) in the bottom-right corner of the primary monitor's work area.
//!
//! - It never takes focus: the window is created unfocusable (`focusable: false`, so Windows gives
//!   it `WS_EX_NOACTIVATE`) and is shown without activation.
//! - The page reports the height of its toast stack (`popup_layout`); the window is resized to
//!   exactly that, so it never covers more of the screen than the cards. With no toasts it is
//!   hidden, so nothing blocks clicks.
//! - Toasts sent before the page has loaded wait in a queue that the page collects with
//!   `popup_ready`.

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::settings::UiSettings;
use crate::state::{lock, now_ms, AppState};

pub const LABEL: &str = "popup";
/// Window width in CSS px: 360 px cards plus room for their shadow.
const WIDTH: f64 = 392.0;
/// Height used to show the window before the page has measured the new stack.
const ESTIMATED_HEIGHT: f64 = 168.0;
const QUEUE_MAX: usize = 30;

#[derive(Default)]
pub struct PopupState {
    /// The popup page has loaded and listens to `popup-toast`.
    pub ready: bool,
    pub queue: Vec<PopupToast>,
    pub visible: bool,
    seq: u64,
}

/// One popup card, as the popup page receives it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PopupToast {
    pub id: String,
    /// `mail`, `test` or `info`.
    pub kind: &'static str,
    /// Label slug and display name (mail and test toasts).
    pub label: Option<String>,
    pub label_name: Option<String>,
    pub title: String,
    pub body: String,
    /// Secondary line, e.g. the mailbox the mail arrived in.
    pub detail: Option<String>,
    /// Feed item to select when the toast is opened.
    pub mail_id: Option<String>,
    /// The mail in the Flexis web app.
    pub open_url: Option<String>,
    /// Unix ms.
    pub at: i64,
}

impl PopupToast {
    pub fn new(kind: &'static str, title: impl Into<String>, body: impl Into<String>) -> Self {
        Self {
            id: String::new(),
            kind,
            label: None,
            label_name: None,
            title: title.into(),
            body: body.into(),
            detail: None,
            mail_id: None,
            open_url: None,
            at: now_ms(),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PopupInit {
    toasts: Vec<PopupToast>,
    settings: UiSettings,
}

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

/// Shows a toast in the popup. Returns false when there is no popup window (then the caller
/// falls back to a Windows notification).
pub fn push(app: &AppHandle, mut toast: PopupToast) -> bool {
    let Some(win) = window(app) else {
        return false;
    };
    let state = app.state::<AppState>();
    let (ready, visible) = {
        let mut p = lock(&state.popup);
        p.seq += 1;
        toast.id = format!("t{}-{}", p.seq, toast.at);
        if !p.ready {
            p.queue.push(toast.clone());
            let n = p.queue.len();
            if n > QUEUE_MAX {
                p.queue.drain(..n - QUEUE_MAX);
            }
        }
        (p.ready, p.visible)
    };
    if ready {
        let _ = app.emit_to(LABEL, "popup-toast", &toast);
        if !visible {
            // Show at once with a typical size; the page then reports the exact height.
            place(app, &win, ESTIMATED_HEIGHT);
        }
    }
    true
}

/// Removes every toast (e.g. after switching to Windows notifications).
pub fn clear(app: &AppHandle) {
    lock(&app.state::<AppState>().popup).queue.clear();
    let _ = app.emit_to(LABEL, "popup-clear", ());
}

/// Puts the window in the bottom-right corner of the primary monitor's work area (above the
/// taskbar), `height` CSS px tall, and shows it without activating it.
fn place(app: &AppHandle, win: &WebviewWindow, height: f64) {
    let monitor = app
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| win.current_monitor().ok().flatten());
    let Some(m) = monitor else {
        log::warn!("popup: no monitor found");
        return;
    };
    let scale = m.scale_factor();
    let area = m.work_area();
    let w = (WIDTH * scale).round() as i32;
    let h = ((height * scale).round() as i32).clamp(1, area.size.height as i32);
    let x = area.position.x + area.size.width as i32 - w;
    let y = area.position.y + area.size.height as i32 - h;
    lock(&app.state::<AppState>().popup).visible = true;
    show_at(win, x, y, w, h);
}

fn hide(app: &AppHandle, win: &WebviewWindow) {
    lock(&app.state::<AppState>().popup).visible = false;
    hide_window(win);
}

#[cfg(windows)]
mod win32 {
    use std::ffi::c_void;

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(hwnd: *mut c_void, after: *mut c_void, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
        fn ShowWindow(hwnd: *mut c_void, cmd: i32) -> i32;
    }

    const HWND_TOPMOST: isize = -1;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const SWP_NOOWNERZORDER: u32 = 0x0200;
    const SW_HIDE: i32 = 0;

    /// Moves, resizes, keeps topmost and shows in one call, never activating the window.
    pub fn show_at(hwnd: isize, x: i32, y: i32, w: i32, h: i32) {
        unsafe {
            SetWindowPos(
                hwnd as *mut c_void,
                HWND_TOPMOST as *mut c_void,
                x,
                y,
                w,
                h,
                SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER,
            );
        }
    }

    pub fn hide(hwnd: isize) {
        unsafe {
            ShowWindow(hwnd as *mut c_void, SW_HIDE);
        }
    }
}

#[cfg(windows)]
fn show_at(win: &WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    // Win32 directly: one atomic move + resize + show with SWP_NOACTIVATE (the generic show()
    // activates the window, which would take focus from the app the user is typing in).
    let Ok(hwnd) = win.hwnd() else { return };
    let hwnd = hwnd.0 as isize;
    let _ = win.app_handle().run_on_main_thread(move || win32::show_at(hwnd, x, y, w, h));
}

#[cfg(windows)]
fn hide_window(win: &WebviewWindow) {
    let Ok(hwnd) = win.hwnd() else { return };
    let hwnd = hwnd.0 as isize;
    let _ = win.app_handle().run_on_main_thread(move || win32::hide(hwnd));
}

#[cfg(not(windows))]
fn show_at(win: &WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    let _ = win.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
    let _ = win.show();
}

#[cfg(not(windows))]
fn hide_window(win: &WebviewWindow) {
    let _ = win.hide();
}

// ---------------------------------------------------------------- commands (popup page)

/// The popup page has loaded: hand over queued toasts and the settings it needs.
#[tauri::command]
pub fn popup_ready(app: AppHandle) -> PopupInit {
    let state = app.state::<AppState>();
    let toasts = {
        let mut p = lock(&state.popup);
        p.ready = true;
        std::mem::take(&mut p.queue)
    };
    PopupInit {
        toasts,
        settings: state.ui_settings(&app),
    }
}

/// The toast stack is `height` CSS px tall: resize the window to fit, or hide it when empty.
#[tauri::command]
pub fn popup_layout(app: AppHandle, height: f64) {
    let Some(win) = window(&app) else { return };
    if height.is_finite() && height >= 1.0 {
        place(&app, &win, height);
    } else {
        hide(&app, &win);
    }
}

/// A toast was clicked: bring up Flexis on Activity, with the mail selected and marked read.
#[tauri::command]
pub fn popup_open(app: AppHandle, mail_id: Option<String>) {
    crate::show_main_window(&app);
    let _ = app.emit_to("main", "navigate", "activity");
    if let Some(id) = mail_id {
        crate::session::mark_read(&app, Some(std::slice::from_ref(&id)));
        let _ = app.emit_to("main", "focus-mail", id);
    }
}
