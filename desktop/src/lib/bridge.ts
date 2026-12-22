// The only way the UI talks to the app: Tauri commands (invoke) and events (listen).
// Inside the desktop app this is the real Tauri IPC. In a plain browser during development
// (`npm run dev`, no `window.__TAURI_INTERNALS__`) a mock core is used so the UI can be built
// and reviewed without the Rust side. The mock is never part of a production build.

import type { EventMap } from "./types";

type Unlisten = () => void;

interface Bridge {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  listen<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): Promise<Unlisten>;
}

let bridge: Bridge | null = null;

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function initBridge(): Promise<void> {
  if (bridge) return;
  if (isTauri) {
    const core = await import("@tauri-apps/api/core");
    const events = await import("@tauri-apps/api/event");
    bridge = {
      invoke: (cmd, args) => core.invoke(cmd, args),
      listen: (event, handler) => events.listen(event, (e) => handler(e.payload as never)),
    };
  } else if (import.meta.env.DEV) {
    const { createMockBridge } = await import("./mock");
    bridge = createMockBridge();
  } else {
    throw new Error("Flexis must be run as the desktop app.");
  }
}

function get(): Bridge {
  if (!bridge) throw new Error("bridge not initialized");
  return bridge;
}

export function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return get().invoke<T>(cmd, args);
}

export function listen<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): Promise<Unlisten> {
  return get().listen(event, handler);
}

/** Commands reject with `{ kind, message }`; turn anything into a readable message. */
export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
}

export function errorKind(e: unknown): string | undefined {
  if (e && typeof e === "object" && "kind" in e) return String((e as { kind: unknown }).kind);
  return undefined;
}
