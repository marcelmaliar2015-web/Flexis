//! The one HTTP client of the app: blocking `ureq` on plain std sockets.
//!
//! Why blocking: on Windows, tokio's socket layer (mio) registers every socket with
//! `WSAIoctl(SIO_BASE_HANDLE / SIO_BSP_HANDLE_*)` and then polls it through the AFD driver
//! directly. Some Winsock Layered Service Providers (for example `ASProxy64.dll` from Astrill
//! VPN) crash the whole process on those calls, before a single byte is sent (Flexis 0.1.0 and
//! 0.2.0 closed on the first request on such PCs). `ureq` uses only what browsers and simple
//! programs use: `getaddrinfo`, `connect`, `send`, `recv`, `setsockopt(SO_RCVTIMEO/SO_SNDTIMEO)`
//! and `ioctlsocket(FIONBIO)` + `select` for connect timeouts. Never use `tokio::net` or any
//! async HTTP client in this app.
//!
//! Callers run requests on a blocking thread ([`blocking`]), so the async code and the UI never
//! wait on the network.
//!
//! TLS: rustls (ring) with the OS certificate verifier (rustls-platform-verifier: the Windows
//! certificate store, including corporate CAs). There is deliberately no way to disable
//! certificate validation. Redirects are never followed. The system proxy (environment, and on
//! Windows the Internet Settings proxy in the registry) is used.
//!
//! Diagnostics: each network phase ("resolving host", "connecting", "TLS handshake", "request
//! sent", "response <status>") is logged at info level for the first request and after any
//! failure, so that if third-party code ever kills the process, Flexis.log shows the last step.
//! Tokens and headers are never logged.

use std::cell::Cell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use ureq::config::Config;
use ureq::http::Uri;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::unversioned::resolver::{DefaultResolver, ResolvedSocketAddrs, Resolver};
use ureq::unversioned::transport::{
    Buffers, ConnectProxyConnector, ConnectionDetails, Connector, NextTimeout, RustlsConnector, SocksConnector,
    TcpConnector, Transport,
};
use ureq::Agent;

use crate::error::AppError;

pub use ureq::http::{Method, StatusCode};
pub use ureq::Body;

/// How long to wait for DNS, and separately for TCP + TLS (as before: 15 s connect timeout).
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

/// Builds the user agent sent with every request (the token is never part of it).
pub fn user_agent(app_version: &str) -> String {
    format!("FlexisDesktop/{app_version} ({})", std::env::consts::OS)
}

/// A new agent (connection pool). Agents are cheap; [`Agent::shutdown`] stops every request in
/// flight on it, which is how a long-lived stream is cancelled from another thread.
pub fn agent(user_agent: &str) -> Agent {
    #[allow(deprecated)] // deprecated only for lacking post-quantum key exchange
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let tls = TlsConfig::builder()
        .provider(TlsProvider::Rustls)
        // The OS verifier (Windows certificate store, revocation as Windows does it).
        .root_certs(RootCerts::PlatformVerifier)
        .unversioned_rustls_crypto_provider(provider)
        .build();
    let config: Config = Agent::config_builder()
        .tls_config(tls)
        .user_agent(user_agent)
        // Status codes are mapped by the callers (401 = signed out, etc.).
        .http_status_as_error(false)
        // Never follow redirects: a redirect could downgrade to http or move the Authorization
        // header to another host. The API does not redirect. With 0, the 3xx is returned as is.
        .max_redirects(0)
        // The system proxy: HTTPS_PROXY / ALL_PROXY, and on Windows the Internet Settings
        // proxy (ProxyEnable / ProxyServer / ProxyOverride). This is also ureq's default.
        .proxy(ureq::Proxy::try_from_env())
        .timeout_resolve(Some(CONNECT_TIMEOUT))
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .build();
    // ureq's default chain (SOCKS, HTTP CONNECT proxy, TCP, rustls), with logging steps between.
    let connector =
        ().chain(SocksConnector::default())
            .chain(ConnectProxyConnector::default())
            .chain(Step::Connect)
            .chain(TcpConnector::default())
            .chain(Step::Tls)
            .chain(RustlsConnector::default())
            .chain(Step::Ready);
    Agent::with_parts(config, connector, LoggingResolver(DefaultResolver::default()))
}

/// Runs blocking network work on tokio's blocking thread pool (plain OS threads; no sockets are
/// ever registered with tokio).
pub async fn blocking<T, F>(f: F) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, AppError> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| AppError::Other(format!("network worker failed: {e}")))?
}

// ---------------------------------------------------------------- diagnostics

/// Log phases at info level (true until a request succeeds, and again after any failure).
static VERBOSE: AtomicBool = AtomicBool::new(true);

thread_local! {
    /// The last phase reached by the request running on this thread, for failure messages.
    static LAST_PHASE: Cell<&'static str> = const { Cell::new("starting") };
}

/// Records (and, while verbose, logs) a network phase of the request on this thread.
pub fn phase(name: &'static str, detail: impl std::fmt::Display) {
    LAST_PHASE.with(|p| p.set(name));
    if VERBOSE.load(Ordering::Relaxed) {
        log::info!("net: {name} {detail}");
    } else {
        log::trace!("net: {name} {detail}");
    }
}

/// The last phase reached on this thread.
pub fn last_phase() -> &'static str {
    LAST_PHASE.with(|p| p.get())
}

/// A request completed: later requests log their phases quietly.
pub fn succeeded() {
    VERBOSE.store(false, Ordering::Relaxed);
}

/// A request failed: log it with the phase it reached, and log the next requests in detail.
pub fn failed(what: &str, err: &AppError) {
    VERBOSE.store(true, Ordering::Relaxed);
    log::warn!("net: {what} failed during \"{}\": {err}", last_phase());
}

/// `scheme://host[:port]/path` of a URL, without the query (never contains secrets anyway).
pub fn describe(url: &str) -> String {
    url.split(['?', '#']).next().unwrap_or(url).to_string()
}

#[derive(Debug)]
struct LoggingResolver(DefaultResolver);

impl Resolver for LoggingResolver {
    fn resolve(&self, uri: &Uri, config: &Config, timeout: NextTimeout) -> Result<ResolvedSocketAddrs, ureq::Error> {
        phase("resolving host", uri.host().unwrap_or("?"));
        let addrs = self.0.resolve(uri, config, timeout)?;
        phase("resolved", format_args!("{} address(es)", addrs.len()));
        Ok(addrs)
    }
}

/// A pass-through step in the connector chain that only records progress.
#[derive(Debug, Clone, Copy)]
enum Step {
    /// Before the TCP connector (skipped by it when a SOCKS proxy already connected).
    Connect,
    /// After TCP, before rustls.
    Tls,
    /// After the whole chain: wraps the transport to log the request/response phases.
    Ready,
}

impl<In: Transport> Connector<In> for Step {
    type Out = PhaseTransport<In>;

    fn connect(&self, details: &ConnectionDetails, chained: Option<In>) -> Result<Option<Self::Out>, ureq::Error> {
        let host = details.uri.host().unwrap_or("?");
        match self {
            Step::Connect if chained.is_none() => {
                let addrs: Vec<String> = details.addrs.iter().map(|a| a.to_string()).collect();
                phase("connecting", format_args!("to {host} ({})", addrs.join(", ")));
            }
            Step::Tls if chained.is_some() && details.needs_tls() => phase("TLS handshake", host),
            Step::Ready if chained.is_some() => phase("connected", host),
            _ => {}
        }
        Ok(chained.map(|inner| PhaseTransport {
            inner,
            log: matches!(self, Step::Ready),
            sent: false,
        }))
    }
}

/// Transport wrapper. Only the outermost one (`log`) records "request sent".
#[derive(Debug)]
struct PhaseTransport<T> {
    inner: T,
    log: bool,
    sent: bool,
}

impl<T: Transport> Transport for PhaseTransport<T> {
    fn buffers(&mut self) -> &mut dyn Buffers {
        self.inner.buffers()
    }

    fn transmit_output(&mut self, amount: usize, timeout: NextTimeout) -> Result<(), ureq::Error> {
        if self.log {
            self.sent = false;
        }
        self.inner.transmit_output(amount, timeout)
    }

    fn await_input(&mut self, timeout: NextTimeout) -> Result<bool, ureq::Error> {
        if self.log && !self.sent {
            // The first read after writing: the request is on its way.
            self.sent = true;
            phase("request sent", "waiting for the response");
        }
        self.inner.await_input(timeout)
    }

    fn is_open(&mut self) -> bool {
        self.inner.is_open()
    }

    fn is_tls(&self) -> bool {
        self.inner.is_tls()
    }
}

// ---------------------------------------------------------------- errors

/// Maps a ureq error to the app's error type (user-facing message with the root cause).
pub fn map_err(e: ureq::Error) -> AppError {
    use ureq::Error as E;
    match e {
        E::Json(e) => AppError::BadResponse(e.to_string()),
        E::Timeout(t) => AppError::Network(match t {
            ureq::Timeout::Resolve => "timed out looking up the server's address".into(),
            ureq::Timeout::Connect => "timed out connecting to the server".into(),
            ureq::Timeout::PerRead => "no data from the server for too long".into(),
            _ => "timed out waiting for the server".into(),
        }),
        E::HostNotFound => AppError::Network("the server's address could not be found (DNS)".into()),
        E::Io(io) => map_io(io),
        other => AppError::Network(chain(&other)),
    }
}

/// Maps an I/O error from reading a response body (it may wrap a ureq error).
pub fn map_io(e: std::io::Error) -> AppError {
    if e.get_ref().map(|inner| inner.is::<ureq::Error>()).unwrap_or(false) {
        if let Ok(inner) = e.into_inner().unwrap().downcast::<ureq::Error>() {
            return map_err(*inner);
        }
        return AppError::Network("connection error".into());
    }
    AppError::Network(chain(&e))
}

/// Display of an error and all its sources (the root cause, e.g. "certificate not valid for name",
/// is what the user needs to see).
fn chain(e: &dyn std::error::Error) -> String {
    let mut msg = String::new();
    let mut last = String::new();
    let mut src: Option<&dyn std::error::Error> = Some(e);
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
    msg
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    /// One-shot HTTP server on loopback answering every connection with `response`.
    fn serve(response: &'static [u8]) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut s = stream.unwrap();
                let mut buf = [0u8; 4096];
                let _ = s.read(&mut buf);
                let _ = s.write_all(response);
            }
        });
        url
    }

    #[test]
    fn redirects_are_returned_not_followed() {
        let url = serve(b"HTTP/1.1 302 Found\r\nLocation: http://example.com/\r\nContent-Length: 0\r\n\r\n");
        let resp = agent("test").get(&format!("{url}/x")).call().unwrap();
        assert_eq!(resp.status(), 302);
    }

    #[test]
    fn error_statuses_are_responses() {
        let url = serve(b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\n\r\n{}");
        let resp = agent("test").get(&url).call().unwrap();
        assert_eq!(resp.status(), 401);
    }

    #[test]
    fn connection_refused_maps_to_network_error() {
        let port = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let err = agent("test")
            .get(&format!("http://127.0.0.1:{port}/"))
            .call()
            .unwrap_err();
        assert!(matches!(map_err(err), AppError::Network(_)));
    }

    #[test]
    fn describe_drops_query() {
        assert_eq!(
            describe("https://h/api/desktop/events?since=5"),
            "https://h/api/desktop/events"
        );
    }

    /// The certificate is checked by the OS verifier: the real server reached by IP address
    /// (certificate name mismatch) must be refused. `cargo test --lib live_ -- --ignored`.
    #[test]
    #[ignore]
    fn live_bad_certificate_is_rejected() {
        let url = std::env::var("FLEXIS_TEST_BAD_TLS_URL")
            .unwrap_or_else(|_| "https://172.86.107.176/api/desktop/info".into());
        let err = agent("test").get(&url).call().unwrap_err();
        let err = map_err(err);
        eprintln!("refused as expected: {err}");
        assert!(
            matches!(&err, AppError::Network(m) if m.to_lowercase().contains("certificate")),
            "{err}"
        );
    }
}
