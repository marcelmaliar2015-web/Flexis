/** One parsed Server-Sent Event. */
export type SseMessage = { event: string; data: string };

/**
 * Incremental SSE parser (text/event-stream): feed decoded text chunks, get complete events back.
 * Handles CRLF, multi-line data, comments (": ping") and events split across chunks.
 */
export function createSseParser() {
  let buffer = "";

  function parseBlock(block: string): SseMessage | null {
    let event = "message";
    const data: string[] = [];
    for (const raw of block.split("\n")) {
      const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      if (line.length === 0 || line.startsWith(":")) {
        continue;
      }
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) {
        value = value.slice(1);
      }
      if (field === "event") {
        event = value;
      } else if (field === "data") {
        data.push(value);
      }
    }
    return data.length === 0 ? null : { event, data: data.join("\n") };
  }

  return {
    push(chunk: string): SseMessage[] {
      buffer += chunk.replace(/\r\n/g, "\n");
      const messages: SseMessage[] = [];
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const message = parseBlock(block);
        if (message) {
          messages.push(message);
        }
        boundary = buffer.indexOf("\n\n");
      }
      return messages;
    },
    flush(): SseMessage[] {
      const rest = buffer;
      buffer = "";
      const message = rest.trim().length > 0 ? parseBlock(rest) : null;
      return message ? [message] : [];
    },
  };
}
