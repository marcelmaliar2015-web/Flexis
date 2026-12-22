//! Wire types for the Flexis desktop API (ADR 060) and the payloads sent to the UI.
//! Everything the UI sees is camelCase; no type here ever carries the device token
//! except `PairPollResponse`, which never leaves the Rust core.

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

/// Accepts a JSON string or number (ids and cursors are opaque to the app) and keeps it as a string.
pub fn flex_string<'de, D: Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    Ok(value_to_string(&Value::deserialize(d)?))
}

pub fn flex_string_opt<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    let v = Value::deserialize(d)?;
    Ok(match v {
        Value::Null => None,
        other => Some(value_to_string(&other)),
    })
}

pub fn value_to_string(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

/// `from` may be a plain string ("Ann Lee <ann@x.com>") or an object ({ name, address }).
fn flex_sender<'de, D: Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    let v = Value::deserialize(d)?;
    Ok(match &v {
        Value::Object(map) => {
            let name = map
                .get("name")
                .or_else(|| map.get("displayName"))
                .map(value_to_string)
                .unwrap_or_default();
            let addr = map
                .get("address")
                .or_else(|| map.get("email"))
                .map(value_to_string)
                .unwrap_or_default();
            match (name.is_empty(), addr.is_empty()) {
                (false, false) => format!("{name} <{addr}>"),
                (false, true) => name,
                _ => addr,
            }
        }
        other => value_to_string(other),
    })
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoResponse {
    #[serde(default)]
    pub product: String,
    #[serde(default)]
    pub api_version: Option<i64>,
    #[serde(default)]
    pub server_name: Option<String>,
    #[serde(default)]
    pub latest_version: Option<String>,
}

/// What the Connect screen shows after the server was checked.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub origin: String,
    pub host: String,
    pub secure: bool,
    pub server_name: String,
    pub api_version: Option<i64>,
    pub latest_version: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairStartResponse {
    pub device_code: String,
    pub user_code: String,
    #[serde(default)]
    pub verification_uri: Option<String>,
    #[serde(default)]
    pub verification_uri_complete: Option<String>,
    pub expires_in: u64,
    #[serde(default)]
    pub interval: Option<u64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairPollResponse {
    pub status: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default, deserialize_with = "flex_string_opt")]
    pub device_id: Option<String>,
    #[serde(default)]
    pub user_name: Option<String>,
}

// Hand-written so the token can never end up in a log line.
impl std::fmt::Debug for PairPollResponse {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PairPollResponse")
            .field("status", &self.status)
            .field("token", &self.token.as_ref().map(|_| "<redacted>"))
            .field("device_id", &self.device_id)
            .finish()
    }
}

/// The pairing ticket shown to the user (the secret device code stays in Rust).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingTicket {
    pub user_code: String,
    pub verification_uri: String,
    /// Unix ms.
    pub expires_at: i64,
    pub interval: u64,
    pub host: String,
    pub device_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Label {
    pub slug: String,
    pub name: String,
}

/// The user's group: a name string or an object with a `name`; anything else is ignored.
fn lenient_group<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    let v = Value::deserialize(d)?;
    let name = match &v {
        Value::String(s) => s.trim().to_string(),
        Value::Object(map) => map
            .get("name")
            .or_else(|| map.get("displayName"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim()
            .to_string(),
        _ => String::new(),
    };
    Ok(Some(name).filter(|n| !n.is_empty()))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeResponse {
    #[serde(default, deserialize_with = "flex_string_opt")]
    pub device_id: Option<String>,
    #[serde(default)]
    pub device_name: Option<String>,
    #[serde(default)]
    pub user_name: Option<String>,
    #[serde(default)]
    pub labels: Vec<Label>,
    #[serde(default)]
    pub default_labels: Vec<String>,
    /// Optional (newer servers): the user's current group.
    #[serde(default, alias = "group", deserialize_with = "lenient_group")]
    pub group_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MailEvent {
    #[serde(deserialize_with = "flex_string")]
    pub id: String,
    #[serde(default, deserialize_with = "flex_string")]
    pub cursor: String,
    #[serde(default, deserialize_with = "flex_string")]
    pub mailbox_id: String,
    #[serde(default)]
    pub mailbox_email: String,
    #[serde(default, deserialize_with = "flex_string")]
    pub message_id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub label_name: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default, deserialize_with = "flex_sender")]
    pub from: String,
    #[serde(default)]
    pub received_at: Option<String>,
    #[serde(default)]
    pub labeled_at: Option<String>,
    #[serde(default)]
    pub open_url: Option<String>,
    /// Local only: the user has seen this item (opened it or marked it read).
    #[serde(default)]
    pub read: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentResponse {
    #[serde(default)]
    pub items: Vec<MailEvent>,
    #[serde(default, deserialize_with = "flex_string_opt")]
    pub cursor: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ReadyData {
    #[serde(default, deserialize_with = "flex_string_opt")]
    pub cursor: Option<String>,
}

/// Live connection state shown in the header pill and the tray tooltip.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum ConnectionStatus {
    Connecting,
    Connected,
    Offline {
        /// Unix ms of the next attempt.
        retry_at: i64,
        message: String,
    },
    SignedOut,
}

/// Signed-in account, as the UI sees it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub origin: String,
    pub host: String,
    pub server_name: String,
    pub user_name: String,
    pub device_name: String,
    pub device_id: String,
    pub group_name: Option<String>,
}

/// Sent with the `session` event when the app signs out on its own (revoked / 401).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionEnded {
    pub reason: String,
    pub origin: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mail_event_accepts_numeric_ids_and_object_sender() {
        let e: MailEvent = serde_json::from_str(
            r#"{"id":5,"cursor":123,"mailboxId":"m1","mailboxEmail":"a@b.c","messageId":"x","label":"schedule",
                "labelName":"Schedule","subject":"Hi","from":{"name":"Ann Lee","address":"ann@x.com"},
                "receivedAt":"2026-12-22T09:00:00Z","labeledAt":"2026-12-22T09:00:05Z","openUrl":"https://f/x"}"#,
        )
        .unwrap();
        assert_eq!(e.id, "5");
        assert_eq!(e.cursor, "123");
        assert_eq!(e.from, "Ann Lee <ann@x.com>");
        assert!(!e.read);
    }

    #[test]
    fn me_group_is_optional_and_lenient() {
        let me: MeResponse = serde_json::from_str(r#"{"deviceName":"PC"}"#).unwrap();
        assert_eq!(me.group_name, None);
        let me: MeResponse = serde_json::from_str(r#"{"groupName":"Recruiting"}"#).unwrap();
        assert_eq!(me.group_name.as_deref(), Some("Recruiting"));
        let me: MeResponse = serde_json::from_str(r#"{"group":{"id":3,"name":"Sales"}}"#).unwrap();
        assert_eq!(me.group_name.as_deref(), Some("Sales"));
        let me: MeResponse = serde_json::from_str(r#"{"group":42}"#).unwrap();
        assert_eq!(me.group_name, None);
    }
}
