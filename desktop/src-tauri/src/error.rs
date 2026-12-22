//! One error type for the whole core. Commands return it to the UI serialized as
//! `{ kind, message }`, so the UI can show a friendly message and react to `kind`.

use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    InvalidUrl(String),
    #[error("This server is not a Flexis server.")]
    NotFlexis,
    #[error("Could not reach the server: {0}")]
    Network(String),
    /// The device token was rejected (revoked, or the device was removed on the server).
    #[error("This computer is no longer signed in to Flexis.")]
    Unauthorized,
    #[error("The server returned an error ({status}){}", .message.as_deref().map(|m| format!(": {m}")).unwrap_or_default())]
    Server { status: u16, message: Option<String> },
    #[error("The server sent an unexpected response: {0}")]
    BadResponse(String),
    #[error("Could not use Windows Credential Manager: {0}")]
    Credentials(String),
    #[error("Not signed in.")]
    NotSignedIn,
    #[error("{0}")]
    Other(String),
}

impl AppError {
    pub fn kind(&self) -> &'static str {
        match self {
            AppError::InvalidUrl(_) => "invalidUrl",
            AppError::NotFlexis => "notFlexis",
            AppError::Network(_) => "network",
            AppError::Unauthorized => "unauthorized",
            AppError::Server { .. } => "server",
            AppError::BadResponse(_) => "badResponse",
            AppError::Credentials(_) => "credentials",
            AppError::NotSignedIn => "notSignedIn",
            AppError::Other(_) => "other",
        }
    }
}

impl From<reqwest::Error> for AppError {
    fn from(e: reqwest::Error) -> Self {
        if e.is_decode() {
            return AppError::BadResponse(e.to_string());
        }
        // reqwest's Display omits the root cause (e.g. "certificate not valid for name"), which
        // is exactly what the user needs to see, so walk the source chain.
        let mut msg = String::new();
        let mut src: Option<&dyn std::error::Error> = Some(&e);
        let mut last = String::new();
        while let Some(s) = src {
            let part = s.to_string();
            if !part.is_empty() && !last.contains(&part) {
                if !msg.is_empty() {
                    msg.push_str(": ");
                }
                msg.push_str(&part);
                last = part;
            }
            src = s.source();
        }
        AppError::Network(msg)
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        AppError::Other(e.to_string())
    }
}

impl From<tauri::Error> for AppError {
    fn from(e: tauri::Error) -> Self {
        AppError::Other(e.to_string())
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("kind", self.kind())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

pub type AppResult<T> = Result<T, AppError>;
