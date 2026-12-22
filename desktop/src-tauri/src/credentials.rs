//! Device token storage in the OS credential store (Windows Credential Manager on Windows).
//! Service "Flexis Desktop", account = server origin. The token never leaves the Rust core.

use crate::error::{AppError, AppResult};

const SERVICE: &str = "Flexis Desktop";

fn entry(origin: &str) -> AppResult<keyring::Entry> {
    keyring::Entry::new(SERVICE, origin).map_err(|e| AppError::Credentials(e.to_string()))
}

pub fn store_token(origin: &str, token: &str) -> AppResult<()> {
    entry(origin)?
        .set_password(token)
        .map_err(|e| AppError::Credentials(e.to_string()))
}

pub fn load_token(origin: &str) -> AppResult<Option<String>> {
    match entry(origin)?.get_password() {
        Ok(t) if !t.is_empty() => Ok(Some(t)),
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(AppError::Credentials(e.to_string())),
    }
}

pub fn delete_token(origin: &str) -> AppResult<()> {
    match entry(origin)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(AppError::Credentials(e.to_string())),
    }
}
