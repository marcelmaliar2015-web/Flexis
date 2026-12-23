//! A small, incremental Server-Sent Events parser (WHATWG "event stream interpretation").
//!
//! Bytes are pushed in as they arrive from the network, in chunks of any size; complete
//! events come out. Lines may end in `\n`, `\r\n` or `\r`, also when a chunk boundary falls
//! between `\r` and `\n`. Comment lines (`: ping`) are reported separately so the connection
//! watchdog can count them as activity.
//!
//! [`EventStream`] reads the response body of the live connection on a dedicated thread with
//! plain blocking socket reads (see `net.rs`) and hands the bytes to the async session code.
//! Cancellation: dropping the stream sets a stop flag and shuts the socket down
//! (`ureq::Agent::shutdown`), which wakes a read blocked in the reader thread at once; a read
//! that gets no byte for the idle timeout fails on its own (socket read timeout).

use std::io::Read;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use tokio::sync::mpsc;

use crate::api::ShutdownOnDrop;
use crate::error::AppError;
use crate::net;

/// What the reader thread reports.
#[derive(Debug)]
pub enum Chunk {
    Data(Vec<u8>),
    /// The server ended the response.
    End,
    Error(AppError),
}

/// A live `text/event-stream` response body, read on its own thread.
pub struct EventStream {
    rx: mpsc::Receiver<Chunk>,
    stop: Arc<AtomicBool>,
    // Dropped after `stop` is set (field order): shuts the socket down.
    _shutdown: ShutdownOnDrop,
}

impl EventStream {
    pub(crate) fn start(shutdown: ShutdownOnDrop, body: net::Body) -> Self {
        let (tx, rx) = mpsc::channel(16);
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = stop.clone();
        let spawned = std::thread::Builder::new()
            .name("flexis-events".into())
            .spawn(move || read_loop(body.into_reader(), tx, thread_stop));
        let mut stream = Self {
            rx,
            stop,
            _shutdown: shutdown,
        };
        if let Err(e) = spawned {
            // No thread: report it as a stream error (the session reconnects later).
            let (tx, rx) = mpsc::channel(1);
            let _ = tx.try_send(Chunk::Error(AppError::Other(format!(
                "could not start the event reader: {e}"
            ))));
            stream.rx = rx;
        }
        stream
    }

    /// The next chunk; `End` once the server closed the stream.
    pub async fn next(&mut self) -> Chunk {
        self.rx.recv().await.unwrap_or(Chunk::End)
    }
}

impl Drop for EventStream {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        // `_shutdown` is dropped next and interrupts a blocked read.
    }
}

fn read_loop(mut body: impl Read, tx: mpsc::Sender<Chunk>, stop: Arc<AtomicBool>) {
    let mut buf = vec![0u8; 16 * 1024];
    loop {
        if stop.load(Ordering::SeqCst) {
            return;
        }
        let msg = match body.read(&mut buf) {
            Ok(0) => Chunk::End,
            Ok(n) => Chunk::Data(buf[..n].to_vec()),
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => Chunk::Error(net::map_io(e)),
        };
        let last = !matches!(msg, Chunk::Data(_));
        if stop.load(Ordering::SeqCst) || tx.blocking_send(msg).is_err() || last {
            return;
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SseEvent {
    /// `event:` field; "message" when the server did not name the event.
    pub event: String,
    /// `data:` lines joined with `\n`.
    pub data: String,
    /// The last event ID seen on the stream so far (`id:` field), if any.
    pub id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SseItem {
    Event(SseEvent),
    Comment(String),
    /// `retry:` field: the server's suggested reconnection delay in milliseconds.
    Retry(u64),
}

#[derive(Debug, Default)]
pub struct SseParser {
    /// Bytes of an incomplete line.
    line: Vec<u8>,
    /// The previous chunk ended in `\r`; skip a leading `\n` in the next one.
    skip_lf: bool,
    started: bool,
    event: Option<String>,
    data: String,
    has_data: bool,
    last_id: Option<String>,
}

impl SseParser {
    pub fn new() -> Self {
        Self::default()
    }

    /// Feed a chunk of bytes; returns everything it completed.
    pub fn push(&mut self, chunk: &[u8]) -> Vec<SseItem> {
        let mut out = Vec::new();
        let mut bytes = chunk;
        if self.skip_lf {
            if let Some(b'\n') = bytes.first() {
                bytes = &bytes[1..];
            }
            self.skip_lf = false;
        }
        let mut i = 0;
        while i < bytes.len() {
            match bytes[i] {
                b'\n' => {
                    self.end_line(&mut out);
                }
                b'\r' => {
                    self.end_line(&mut out);
                    if i + 1 < bytes.len() {
                        if bytes[i + 1] == b'\n' {
                            i += 1;
                        }
                    } else {
                        self.skip_lf = true;
                    }
                }
                b => self.line.push(b),
            }
            i += 1;
        }
        out
    }

    fn end_line(&mut self, out: &mut Vec<SseItem>) {
        let raw = std::mem::take(&mut self.line);
        let mut line = String::from_utf8_lossy(&raw).into_owned();
        if !self.started {
            self.started = true;
            if let Some(stripped) = line.strip_prefix('\u{feff}') {
                line = stripped.to_string();
            }
        }

        if line.is_empty() {
            self.dispatch(out);
            return;
        }
        if let Some(comment) = line.strip_prefix(':') {
            out.push(SseItem::Comment(comment.trim_start().to_string()));
            return;
        }
        let (field, value) = match line.find(':') {
            Some(pos) => {
                let value = &line[pos + 1..];
                (&line[..pos], value.strip_prefix(' ').unwrap_or(value))
            }
            None => (line.as_str(), ""),
        };
        match field {
            "event" => self.event = Some(value.to_string()),
            "data" => {
                if self.has_data {
                    self.data.push('\n');
                }
                self.data.push_str(value);
                self.has_data = true;
            }
            "id" => {
                if !value.contains('\0') {
                    self.last_id = if value.is_empty() {
                        None
                    } else {
                        Some(value.to_string())
                    };
                }
            }
            "retry" => {
                if let Ok(ms) = value.parse::<u64>() {
                    out.push(SseItem::Retry(ms));
                }
            }
            _ => {} // unknown fields are ignored, as the spec requires
        }
    }

    fn dispatch(&mut self, out: &mut Vec<SseItem>) {
        let event = self.event.take();
        if !self.has_data {
            // An event without data is not dispatched (spec), only its type is reset.
            self.data.clear();
            return;
        }
        self.has_data = false;
        out.push(SseItem::Event(SseEvent {
            event: event.filter(|e| !e.is_empty()).unwrap_or_else(|| "message".to_string()),
            data: std::mem::take(&mut self.data),
            id: self.last_id.clone(),
        }));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn events(items: Vec<SseItem>) -> Vec<SseEvent> {
        items
            .into_iter()
            .filter_map(|i| match i {
                SseItem::Event(e) => Some(e),
                _ => None,
            })
            .collect()
    }

    #[test]
    fn parses_named_event_with_id() {
        let mut p = SseParser::new();
        let ev = events(p.push(b"event: mail\nid: 42\ndata: {\"a\":1}\n\n"));
        assert_eq!(
            ev,
            vec![SseEvent {
                event: "mail".into(),
                data: "{\"a\":1}".into(),
                id: Some("42".into())
            }]
        );
    }

    #[test]
    fn handles_split_chunks_and_crlf() {
        let mut p = SseParser::new();
        let mut all = Vec::new();
        for chunk in [
            &b"event: re"[..],
            b"ady\r",
            b"\ndata: {\"cursor\":",
            b"\"7\"}\r\n\r",
            b"\n",
        ] {
            all.extend(p.push(chunk));
        }
        let ev = events(all);
        assert_eq!(ev.len(), 1);
        assert_eq!(ev[0].event, "ready");
        assert_eq!(ev[0].data, "{\"cursor\":\"7\"}");
    }

    #[test]
    fn comments_and_multiline_data() {
        let mut p = SseParser::new();
        let items = p.push(b": ping\n\ndata: a\ndata: b\n\n");
        assert_eq!(items[0], SseItem::Comment("ping".into()));
        let ev = events(items);
        assert_eq!(ev[0].event, "message");
        assert_eq!(ev[0].data, "a\nb");
    }

    #[test]
    fn bom_and_retry_and_lone_cr() {
        let mut p = SseParser::new();
        let items = p.push("\u{feff}retry: 3000\revent: revoked\rdata: {}\r\r".as_bytes());
        assert!(items.contains(&SseItem::Retry(3000)));
        let ev = events(items);
        assert_eq!(ev[0].event, "revoked");
    }

    #[test]
    fn event_without_data_is_not_dispatched() {
        let mut p = SseParser::new();
        assert!(events(p.push(b"event: x\n\n")).is_empty());
    }

    // ------------------------------------------------ EventStream over a real loopback socket

    use std::io::Write;
    use std::net::{TcpListener, TcpStream};
    use std::time::{Duration, Instant};

    /// An SSE server: sends the headers and one event (chunked), then keeps the connection open.
    /// Returns the origin, and a receiver for (request head, server-side socket).
    fn sse_server() -> (String, std::sync::mpsc::Receiver<(String, TcpStream)>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            for s in listener.incoming() {
                let mut s = s.unwrap();
                let mut buf = [0u8; 4096];
                let n = std::io::Read::read(&mut s, &mut buf).unwrap();
                let head = String::from_utf8_lossy(&buf[..n]).into_owned();
                let event = b"event: ready\ndata: {\"cursor\":\"7\"}\n\n";
                write!(
                    s,
                    "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n"
                )
                .unwrap();
                write!(s, "{:x}\r\n", event.len()).unwrap();
                s.write_all(event).unwrap();
                s.write_all(b"\r\n").unwrap();
                tx.send((head, s)).unwrap();
            }
        });
        (origin, rx)
    }

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        tauri::async_runtime::block_on(f)
    }

    #[test]
    fn stream_delivers_events_then_times_out_when_idle() {
        let (origin, accepted) = sse_server();
        let api = crate::api::Api::new("test");
        block_on(async {
            let mut stream = api
                .events(&origin, "secret-token", Some("5"), Duration::from_millis(800))
                .await
                .unwrap();
            let (head, _server_side) = accepted.recv().unwrap();
            assert!(head.starts_with("GET /api/desktop/events?since=5 HTTP/1.1"), "{head}");
            assert!(
                head.contains("Authorization: Device secret-token")
                    || head.contains("authorization: Device secret-token")
            );
            assert!(head.to_ascii_lowercase().contains("accept: text/event-stream"));
            assert!(head.to_ascii_lowercase().contains("last-event-id: 5"));
            let Chunk::Data(bytes) = stream.next().await else {
                panic!("expected data")
            };
            let ev = events(SseParser::new().push(&bytes));
            assert_eq!(ev[0].event, "ready");
            // Nothing more arrives: the socket read timeout ends the stream with a network error.
            let started = Instant::now();
            match stream.next().await {
                Chunk::Error(crate::error::AppError::Network(m)) => {
                    assert!(m.starts_with("no data from the server"), "{m}")
                }
                other => panic!("expected an idle timeout, got {other:?}"),
            }
            assert!(started.elapsed() < Duration::from_secs(10));
        });
    }

    #[test]
    fn dropping_the_stream_closes_the_connection_at_once() {
        let (origin, accepted) = sse_server();
        let api = crate::api::Api::new("test");
        let mut server_side = block_on(async {
            let mut stream = api.events(&origin, "t", None, Duration::from_secs(600)).await.unwrap();
            let (_, server_side) = accepted.recv().unwrap();
            assert!(matches!(stream.next().await, Chunk::Data(_)));
            // The reader thread is now blocked in recv() with a 10 minute timeout.
            drop(stream);
            server_side
        });
        server_side.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        let started = Instant::now();
        let mut buf = [0u8; 16];
        // EOF (or reset) as soon as the client shut its socket down, long before any timeout.
        let n = std::io::Read::read(&mut server_side, &mut buf).unwrap_or(0);
        assert_eq!(n, 0);
        assert!(started.elapsed() < Duration::from_secs(4));
    }

    #[test]
    fn server_closing_the_stream_ends_it() {
        let (origin, accepted) = sse_server();
        let api = crate::api::Api::new("test");
        block_on(async {
            let mut stream = api.events(&origin, "t", None, Duration::from_secs(30)).await.unwrap();
            let (_, mut server_side) = accepted.recv().unwrap();
            assert!(matches!(stream.next().await, Chunk::Data(_)));
            server_side.write_all(b"0\r\n\r\n").unwrap(); // last chunk
            assert!(matches!(stream.next().await, Chunk::End));
        });
    }

    #[test]
    fn unauthorized_stream_maps_to_signed_out() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut s, _) = listener.accept().unwrap();
            let mut buf = [0u8; 4096];
            let _ = std::io::Read::read(&mut s, &mut buf);
            let _ = s.write_all(b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n");
        });
        let api = crate::api::Api::new("test");
        let result = block_on(api.events(&origin, "t", None, Duration::from_secs(5)));
        assert!(matches!(result, Err(crate::error::AppError::Unauthorized)));
    }
}
