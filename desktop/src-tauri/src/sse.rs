//! A small, incremental Server-Sent Events parser (WHATWG "event stream interpretation").
//!
//! Bytes are pushed in as they arrive from the network, in chunks of any size; complete
//! events come out. Lines may end in `\n`, `\r\n` or `\r`, also when a chunk boundary falls
//! between `\r` and `\n`. Comment lines (`: ping`) are reported separately so the connection
//! watchdog can count them as activity.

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
}
