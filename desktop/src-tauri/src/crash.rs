//! Crash reporting: every panic is written to `crash.log` in the app's log folder
//! (%LOCALAPPDATA%\\com.flexis.desktop\\logs on Windows) and to the normal log, so a closed window
//! always leaves a reason behind.

use std::io::Write;
use std::path::PathBuf;

/// Same folder tauri-plugin-log writes to: {local data dir}/{identifier}/logs.
pub fn log_dir() -> Option<PathBuf> {
    let base = if cfg!(windows) {
        std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
    } else if cfg!(target_os = "macos") {
        std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Library/Logs"))
    } else {
        std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))
    }?;
    Some(base.join("com.flexis.desktop").join("logs"))
}

pub fn install_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let thread = std::thread::current();
        let message = format!(
            "Flexis Desktop {} crashed in thread '{}': {}",
            env!("CARGO_PKG_VERSION"),
            thread.name().unwrap_or("unnamed"),
            info
        );
        log::error!("{message}");
        if let Some(dir) = log_dir() {
            let _ = std::fs::create_dir_all(&dir);
            if let Ok(mut file) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(dir.join("crash.log"))
            {
                let _ = writeln!(
                    file,
                    "[{}] {message}\n{}\n",
                    crate::state::now_ms(),
                    std::backtrace::Backtrace::force_capture()
                );
            }
        }
        default_hook(info);
    }));
}
