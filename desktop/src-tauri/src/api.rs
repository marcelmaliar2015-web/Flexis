//! HTTP client for the Flexis desktop API (`/api/desktop`, ADR 060).
//!
//! Every request to the server goes through here. The device token is passed in by the
//! caller for each request and is only ever written into the `Authorization` header.

use std::time::Duration;

use reqwest::{header, Client, Method, RequestBuilder, Response, StatusCode};
use serde_json::json;
use url::Url;

use crate::error::{AppError, AppResult};
use crate::models::*;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

/// Normalizes what the user typed into a server origin (`https://host[:port]`).
///
/// - A missing scheme means `https://`.
/// - Only `https` is accepted, except `http` for `localhost` / loopback (development).
/// - Paths, queries, fragments and credentials are dropped / rejected.
pub fn normalize_origin(input: &str) -> AppResult<String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidUrl("Enter your Flexis server address.".into()));
    }
    let with_scheme = if trimmed.contains("://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    };
    let url = Url::parse(&with_scheme)
        .map_err(|_| AppError::InvalidUrl("That doesn't look like a valid server address.".into()))?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err(AppError::InvalidUrl(
            "The server address must not contain a user name or password.".into(),
        ));
    }
    let host = url
        .host_str()
        .filter(|h| !h.is_empty())
        .ok_or_else(|| AppError::InvalidUrl("The server address needs a host name.".into()))?;
    match url.scheme() {
        "https" => {}
        "http" if is_loopback_host(host) => {}
        "http" => {
            return Err(AppError::InvalidUrl(
                "Flexis requires a secure (https://) connection. Plain http:// is only allowed for localhost.".into(),
            ))
        }
        other => {
            return Err(AppError::InvalidUrl(format!(
                "Unsupported address type \"{other}\". Use https://."
            )))
        }
    }
    Ok(url.origin().ascii_serialization())
}

pub fn is_loopback_host(host: &str) -> bool {
    matches!(host, "localhost" | "127.0.0.1" | "[::1]" | "::1")
}

/// Host (and port, if any) of an origin, for display.
pub fn display_host(origin: &str) -> String {
    Url::parse(origin)
        .ok()
        .and_then(|u| {
            u.host_str().map(|h| match u.port() {
                Some(p) => format!("{h}:{p}"),
                None => h.to_string(),
            })
        })
        .unwrap_or_else(|| origin.to_string())
}

/// Validates a URL before it is handed to the OS browser. Only web URLs that are either on the
/// paired server's origin or https are allowed (never `file:`, custom schemes, etc.). Relative
/// URLs are resolved against the server origin.
pub fn safe_external_url(raw: &str, origin: Option<&str>) -> AppResult<String> {
    let base = origin.and_then(|o| Url::parse(o).ok());
    let url = match Url::parse(raw) {
        Ok(u) => u,
        Err(url::ParseError::RelativeUrlWithoutBase) => base
            .as_ref()
            .and_then(|b| b.join(raw).ok())
            .ok_or_else(|| AppError::InvalidUrl("Invalid link.".into()))?,
        Err(_) => return Err(AppError::InvalidUrl("Invalid link.".into())),
    };
    let same_origin = base.as_ref().map(|b| b.origin() == url.origin()).unwrap_or(false);
    let ok = match url.scheme() {
        "https" => true,
        "http" => same_origin || url.host_str().map(is_loopback_host).unwrap_or(false),
        _ => false,
    };
    if !ok || !url.username().is_empty() || url.password().is_some() {
        return Err(AppError::InvalidUrl("This link can't be opened.".into()));
    }
    Ok(url.to_string())
}

#[derive(Clone)]
pub struct Api {
    http: Client,
}

impl Api {
    pub fn new(app_version: &str) -> Self {
        // reqwest is built without a default crypto provider; install ring, exactly as
        // tauri-plugin-updater does (aws-lc-rs would need NASM/CMake on the Windows build agent).
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            #[allow(deprecated)] // deprecated only for lacking post-quantum key exchange
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
        let http = Client::builder()
            .user_agent(format!("FlexisDesktop/{app_version} ({})", std::env::consts::OS))
            .connect_timeout(Duration::from_secs(15))
            // Never follow redirects: a redirect could downgrade to http or move the
            // Authorization header to another host. The API does not redirect.
            .redirect(reqwest::redirect::Policy::none())
            .tcp_keepalive(Duration::from_secs(30))
            .build()
            .expect("HTTP client configuration is valid");
        Self { http }
    }

    fn url(origin: &str, path: &str) -> String {
        format!("{origin}/api/desktop/{path}")
    }

    fn request(&self, method: Method, origin: &str, path: &str, token: Option<&str>) -> RequestBuilder {
        let mut rb = self
            .http
            .request(method, Self::url(origin, path))
            .header(header::ACCEPT, "application/json");
        if let Some(t) = token {
            rb = rb.header(header::AUTHORIZATION, format!("Device {t}"));
        }
        rb
    }

    pub async fn info(&self, origin: &str) -> AppResult<ServerInfo> {
        let resp = self
            .request(Method::GET, origin, "info", None)
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        let resp = check(resp, false).await.map_err(|e| match e {
            // Anything other than a JSON answer from /api/desktop/info means "not Flexis".
            AppError::Server { status: 404, .. } => AppError::NotFlexis,
            other => other,
        })?;
        let info: InfoResponse = resp.json().await.map_err(|_| AppError::NotFlexis)?;
        if info.product != "Flexis" {
            return Err(AppError::NotFlexis);
        }
        let host = display_host(origin);
        Ok(ServerInfo {
            origin: origin.to_string(),
            secure: origin.starts_with("https://"),
            server_name: info
                .server_name
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| host.clone()),
            host,
            api_version: info.api_version,
            latest_version: info.latest_version,
        })
    }

    pub async fn pair_start(&self, origin: &str, device_name: &str, app_version: &str) -> AppResult<PairStartResponse> {
        let body = json!({ "deviceName": device_name, "platform": platform(), "appVersion": app_version });
        let resp = self
            .request(Method::POST, origin, "pair/start", None)
            .json(&body)
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        Ok(check(resp, false).await?.json().await?)
    }

    /// Polls a pairing. Lenient about status codes: a server may answer non-final states with
    /// 4xx (as RFC 8628 does), so the body's `status` wins whenever it is present.
    pub async fn pair_poll(&self, origin: &str, device_code: &str) -> AppResult<PairPollResponse> {
        let body = json!({ "deviceCode": device_code });
        let resp = self
            .request(Method::POST, origin, "pair/poll", None)
            .json(&body)
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        let status = resp.status();
        if status == StatusCode::TOO_MANY_REQUESTS {
            return Ok(PairPollResponse {
                status: "slow_down".into(),
                token: None,
                device_id: None,
                user_name: None,
            });
        }
        let text = resp.text().await?;
        if let Ok(parsed) = serde_json::from_str::<PairPollResponse>(&text) {
            return Ok(parsed);
        }
        if status.is_success() {
            Err(AppError::BadResponse("pairing status".into()))
        } else if status == StatusCode::NOT_FOUND || status == StatusCode::GONE {
            Ok(PairPollResponse {
                status: "expired".into(),
                token: None,
                device_id: None,
                user_name: None,
            })
        } else {
            Err(AppError::Server {
                status: status.as_u16(),
                message: error_message(&text),
            })
        }
    }

    pub async fn me(&self, origin: &str, token: &str) -> AppResult<MeResponse> {
        let resp = self
            .request(Method::GET, origin, "me", Some(token))
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        Ok(check(resp, true).await?.json().await?)
    }

    pub async fn recent(&self, origin: &str, token: &str, take: u32) -> AppResult<RecentResponse> {
        let resp = self
            .request(Method::GET, origin, &format!("recent?take={take}"), Some(token))
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        Ok(check(resp, true).await?.json().await?)
    }

    pub async fn delete_me(&self, origin: &str, token: &str) -> AppResult<()> {
        let resp = self
            .request(Method::DELETE, origin, "me", Some(token))
            .timeout(REQUEST_TIMEOUT)
            .send()
            .await?;
        check(resp, true).await?;
        Ok(())
    }

    /// Opens the event stream. No overall timeout: the caller enforces an idle timeout.
    pub async fn events(&self, origin: &str, token: &str, since: Option<&str>) -> AppResult<Response> {
        let path = match since {
            Some(c) => format!("events?since={}", urlencode(c)),
            None => "events".to_string(),
        };
        let mut rb = self
            .request(Method::GET, origin, &path, Some(token))
            .header(header::ACCEPT, "text/event-stream")
            .header(header::CACHE_CONTROL, "no-cache");
        if let Some(c) = since {
            rb = rb.header("Last-Event-ID", c);
        }
        // Bound only the time to get the response headers.
        let resp = tokio::time::timeout(REQUEST_TIMEOUT, rb.send())
            .await
            .map_err(|_| AppError::Network("timed out waiting for the server".into()))??;
        check(resp, true).await
    }
}

/// Sent as `platform` when pairing: "windows" (or "macos" / "linux" for dev builds).
pub fn platform() -> &'static str {
    std::env::consts::OS
}

fn urlencode(s: &str) -> String {
    url::form_urlencoded::byte_serialize(s.as_bytes()).collect()
}

/// Maps non-success responses to errors. `device_auth`: 401/403 mean the token is no longer valid.
async fn check(resp: Response, device_auth: bool) -> AppResult<Response> {
    let status = resp.status();
    if status.is_success() {
        return Ok(resp);
    }
    if device_auth && (status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN) {
        return Err(AppError::Unauthorized);
    }
    if status.is_redirection() {
        return Err(AppError::Server {
            status: status.as_u16(),
            message: Some("the server tried to redirect; check the address (redirects are not followed)".into()),
        });
    }
    let text = resp.text().await.unwrap_or_default();
    Err(AppError::Server {
        status: status.as_u16(),
        message: error_message(&text),
    })
}

/// Pulls a human message out of an error body (ProblemDetails `detail`/`title`, or `error`/`message`).
fn error_message(body: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(body).ok()?;
    ["detail", "message", "error", "title"]
        .iter()
        .find_map(|k| v.get(*k).and_then(|x| x.as_str()).map(str::to_string))
        .filter(|s| !s.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_origins() {
        assert_eq!(
            normalize_origin("flexis.example.com").unwrap(),
            "https://flexis.example.com"
        );
        assert_eq!(
            normalize_origin(" https://Flexis.Example.com:443/app/x?y#z ").unwrap(),
            "https://flexis.example.com"
        );
        assert_eq!(
            normalize_origin("https://f.example.com:8443/").unwrap(),
            "https://f.example.com:8443"
        );
        assert_eq!(
            normalize_origin("http://localhost:5000").unwrap(),
            "http://localhost:5000"
        );
        assert_eq!(
            normalize_origin("http://127.0.0.1:5000/").unwrap(),
            "http://127.0.0.1:5000"
        );
        assert!(normalize_origin("http://flexis.example.com").is_err());
        assert!(normalize_origin("ftp://flexis.example.com").is_err());
        assert!(normalize_origin("https://user:pw@flexis.example.com").is_err());
        assert!(normalize_origin("").is_err());
    }

    #[test]
    fn external_urls_are_restricted() {
        let o = Some("https://flexis.example.com");
        assert_eq!(
            safe_external_url("/mail/1", o).unwrap(),
            "https://flexis.example.com/mail/1"
        );
        assert!(safe_external_url("https://other.example.com/x", o).is_ok());
        assert!(safe_external_url("file:///c:/windows", o).is_err());
        assert!(safe_external_url("javascript:alert(1)", o).is_err());
        assert!(safe_external_url("http://evil.example.com", o).is_err());
        assert!(safe_external_url("http://localhost:5173/devices/pair", Some("http://localhost:5000")).is_ok());
    }
}
