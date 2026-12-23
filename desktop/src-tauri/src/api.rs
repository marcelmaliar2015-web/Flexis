//! HTTP client for the Flexis desktop API (`/api/desktop`, ADR 060).
//!
//! Every request to the server goes through here. The device token is passed in by the
//! caller for each request and is only ever written into the `Authorization` header.
//!
//! Requests use the blocking client in `net.rs` on a blocking thread (see there for why the app
//! must not use tokio sockets); the functions here stay `async` for their callers.

use std::time::Duration;

use serde_json::json;
use url::Url;

use crate::error::{AppError, AppResult};
use crate::models::*;
use crate::net::{self, Method, StatusCode};
use crate::sse::EventStream;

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
    http: ureq::Agent,
    user_agent: String,
}

/// One request, described with owned values so it can move to a blocking thread.
struct Req {
    method: Method,
    url: String,
    token: Option<String>,
    accept: &'static str,
    json: Option<serde_json::Value>,
}

impl Req {
    fn new(method: Method, origin: &str, path: &str, token: Option<&str>) -> Self {
        Self {
            method,
            url: format!("{origin}/api/desktop/{path}"),
            token: token.map(str::to_string),
            accept: "application/json",
            json: None,
        }
    }

    fn json(mut self, body: serde_json::Value) -> Self {
        self.json = Some(body);
        self
    }

    fn http_request(&self) -> AppResult<ureq::http::request::Builder> {
        let mut b = ureq::http::Request::builder()
            .method(self.method.clone())
            .uri(&self.url)
            .header("Accept", self.accept);
        if let Some(t) = &self.token {
            b = b.header("Authorization", format!("Device {t}"));
        }
        Ok(b)
    }
}

/// A received response: status and body text (bodies of this API are small JSON documents).
struct Answer {
    status: StatusCode,
    text: String,
}

impl Answer {
    fn json<T: serde::de::DeserializeOwned>(&self) -> AppResult<T> {
        serde_json::from_str(&self.text).map_err(|e| AppError::BadResponse(e.to_string()))
    }
}

impl Api {
    pub fn new(app_version: &str) -> Self {
        let user_agent = net::user_agent(app_version);
        Self {
            http: net::agent(&user_agent),
            user_agent,
        }
    }

    /// The shared HTTP agent (connection pool), for other blocking requests such as updates.
    pub fn agent(&self) -> ureq::Agent {
        self.http.clone()
    }

    /// Sends a request on a blocking thread and reads the whole body (overall timeout 30 s).
    async fn send(&self, req: Req) -> AppResult<Answer> {
        let agent = self.http.clone();
        net::blocking(move || send_blocking(&agent, &req)).await
    }

    pub async fn info(&self, origin: &str) -> AppResult<ServerInfo> {
        let resp = self.send(Req::new(Method::GET, origin, "info", None)).await?;
        let resp = check(resp, false).map_err(|e| match e {
            // Anything other than a JSON answer from /api/desktop/info means "not Flexis".
            AppError::Server { status: 404, .. } => AppError::NotFlexis,
            other => other,
        })?;
        let info: InfoResponse = resp.json().map_err(|_| AppError::NotFlexis)?;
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
            .send(Req::new(Method::POST, origin, "pair/start", None).json(body))
            .await?;
        check(resp, false)?.json()
    }

    /// Polls a pairing. Lenient about status codes: a server may answer non-final states with
    /// 4xx (as RFC 8628 does), so the body's `status` wins whenever it is present.
    pub async fn pair_poll(&self, origin: &str, device_code: &str) -> AppResult<PairPollResponse> {
        let body = json!({ "deviceCode": device_code });
        let resp = self
            .send(Req::new(Method::POST, origin, "pair/poll", None).json(body))
            .await?;
        let status = resp.status;
        if status == StatusCode::TOO_MANY_REQUESTS {
            return Ok(PairPollResponse {
                status: "slow_down".into(),
                token: None,
                device_id: None,
                user_name: None,
            });
        }
        if let Ok(parsed) = serde_json::from_str::<PairPollResponse>(&resp.text) {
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
                message: error_message(&resp.text),
            })
        }
    }

    pub async fn me(&self, origin: &str, token: &str) -> AppResult<MeResponse> {
        let resp = self.send(Req::new(Method::GET, origin, "me", Some(token))).await?;
        check(resp, true)?.json()
    }

    pub async fn recent(&self, origin: &str, token: &str, take: u32) -> AppResult<RecentResponse> {
        let resp = self
            .send(Req::new(
                Method::GET,
                origin,
                &format!("recent?take={take}"),
                Some(token),
            ))
            .await?;
        check(resp, true)?.json()
    }

    pub async fn delete_me(&self, origin: &str, token: &str) -> AppResult<()> {
        let resp = self.send(Req::new(Method::DELETE, origin, "me", Some(token))).await?;
        check(resp, true)?;
        Ok(())
    }

    /// Opens the event stream on its own connection (and its own agent, so that dropping the
    /// stream can cut it off). Connecting and getting the response headers is bounded (15 s to
    /// connect, 30 s for the headers); after that a read that gets nothing for `idle` fails.
    pub async fn events(
        &self,
        origin: &str,
        token: &str,
        since: Option<&str>,
        idle: Duration,
    ) -> AppResult<EventStream> {
        let path = match since {
            Some(c) => format!("events?since={}", urlencode(c)),
            None => "events".to_string(),
        };
        let mut req = Req::new(Method::GET, origin, &path, Some(token));
        req.accept = "text/event-stream";
        let last_event_id = since.map(str::to_string);
        let agent = net::agent(&self.user_agent);
        // Cuts the connection if this future is dropped (stream stopped) while connecting.
        let guard = ShutdownOnDrop(Some(agent.clone()));
        let resp = net::blocking(move || {
            let mut b = req.http_request()?.header("Cache-Control", "no-cache");
            if let Some(c) = &last_event_id {
                b = b.header("Last-Event-ID", c.as_str());
            }
            let request = b.body(()).map_err(|e| AppError::Other(e.to_string()))?;
            let request = agent
                .configure_request(request)
                .timeout_send_request(Some(REQUEST_TIMEOUT))
                .timeout_recv_response(Some(REQUEST_TIMEOUT))
                .timeout_per_read(Some(idle))
                .build();
            let what = format!("GET {}", net::describe(&req.url));
            net::phase("request", &what);
            let resp = agent.run(request).map_err(|e| {
                let err = net::map_err(e);
                net::failed(&what, &err);
                err
            })?;
            net::phase("response", resp.status());
            net::succeeded();
            let status = resp.status();
            if status.is_success() {
                return Ok(resp);
            }
            let mut resp = resp;
            let text = if status.is_redirection() {
                String::new()
            } else {
                resp.body_mut().read_to_string().unwrap_or_default()
            };
            Err(check(Answer { status, text }, true)
                .err()
                .unwrap_or_else(|| AppError::Server {
                    status: status.as_u16(),
                    message: None,
                }))
        })
        .await?;
        Ok(EventStream::start(guard, resp.into_body()))
    }
}

/// Shuts an agent down when dropped: interrupts any request blocked on it in another thread.
pub struct ShutdownOnDrop(Option<ureq::Agent>);

impl Drop for ShutdownOnDrop {
    fn drop(&mut self) {
        if let Some(agent) = self.0.take() {
            agent.shutdown();
        }
    }
}

/// Runs one request on the current (blocking) thread and reads its body.
fn send_blocking(agent: &ureq::Agent, req: &Req) -> AppResult<Answer> {
    let what = format!("{} {}", req.method, net::describe(&req.url));
    net::phase("request", &what);
    let result = (|| {
        let b = req.http_request()?;
        let mut resp = match &req.json {
            Some(body) => {
                let bytes = serde_json::to_vec(body).map_err(|e| AppError::Other(e.to_string()))?;
                let request = b
                    .header("Content-Type", "application/json")
                    .body(bytes)
                    .map_err(|e| AppError::Other(e.to_string()))?;
                let request = agent
                    .configure_request(request)
                    .timeout_global(Some(REQUEST_TIMEOUT))
                    .build();
                agent.run(request)
            }
            None => {
                let request = b.body(()).map_err(|e| AppError::Other(e.to_string()))?;
                let request = agent
                    .configure_request(request)
                    .timeout_global(Some(REQUEST_TIMEOUT))
                    .build();
                agent.run(request)
            }
        }
        .map_err(net::map_err)?;
        let status = resp.status();
        net::phase("response", status);
        let text = if status.is_redirection() {
            String::new()
        } else {
            resp.body_mut().read_to_string().map_err(net::map_err)?
        };
        Ok(Answer { status, text })
    })();
    match &result {
        Ok(_) => net::succeeded(),
        Err(e) => net::failed(&what, e),
    }
    result
}

/// Sent as `platform` when pairing: "windows" (or "macos" / "linux" for dev builds).
pub fn platform() -> &'static str {
    std::env::consts::OS
}

fn urlencode(s: &str) -> String {
    url::form_urlencoded::byte_serialize(s.as_bytes()).collect()
}

/// Maps non-success responses to errors. `device_auth`: 401/403 mean the token is no longer valid.
fn check(resp: Answer, device_auth: bool) -> AppResult<Answer> {
    let status = resp.status;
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
    Err(AppError::Server {
        status: status.as_u16(),
        message: error_message(&resp.text),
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

    /// Against the real Flexis server (network needed): `cargo test --lib live_ -- --ignored`.
    #[test]
    #[ignore]
    fn live_info() {
        let origin =
            std::env::var("FLEXIS_TEST_ORIGIN").unwrap_or_else(|_| "https://flexis.172-86-107-176.nip.io".into());
        let api = Api::new("0.2.0");
        let info = tauri::async_runtime::block_on(api.info(&origin)).unwrap();
        eprintln!(
            "server {} api {:?} latest {:?}",
            info.server_name, info.api_version, info.latest_version
        );
        assert!(info.secure);
        // A wrong token is rejected with 401 -> signed out.
        let me = tauri::async_runtime::block_on(api.me(&origin, "not-a-token"));
        assert!(matches!(me, Err(AppError::Unauthorized)), "{me:?}");
    }

    #[test]
    fn info_rejects_non_flexis_servers() {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for (i, s) in listener.incoming().enumerate() {
                let mut s = s.unwrap();
                let mut buf = [0u8; 4096];
                let _ = s.read(&mut buf);
                let resp: &[u8] = match i {
                    0 => b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n",
                    1 => b"HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\n<html>",
                    _ => {
                        b"HTTP/1.1 200 OK\r\nContent-Length: 40\r\n\r\n{\"product\":\"Flexis\",\"serverName\":\"Home\"}"
                    }
                };
                let _ = s.write_all(resp);
            }
        });
        let api = Api::new("test");
        let run = |f| tauri::async_runtime::block_on(f);
        assert!(matches!(run(api.info(&origin)), Err(AppError::NotFlexis)));
        assert!(matches!(run(api.info(&origin)), Err(AppError::NotFlexis)));
        let info = run(api.info(&origin)).unwrap();
        assert_eq!(info.server_name, "Home");
        assert!(!info.secure);
    }
}
