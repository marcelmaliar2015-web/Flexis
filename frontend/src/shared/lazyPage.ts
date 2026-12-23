import { lazy, type ComponentType } from "react";

const RELOAD_KEY = "flexis.chunkReloadAt";
const RELOAD_GUARD_MS = 30_000;

/** True for the browsers' "could not download a code-split chunk" errors (network drop, or files replaced by a deploy). */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS/i.test(
    message,
  );
}

/**
 * React.lazy for route pages. When a page's code can't be downloaded (VPN/network blip, or an open tab after a new
 * deploy removed the old files), reload once to fetch fresh files — browsers cache a failed module import, so a plain
 * retry would fail again. A 30 s guard prevents reload loops; after that the error reaches the error boundary.
 */
export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem(RELOAD_KEY);
      return module;
    } catch (error) {
      if (isChunkLoadError(error)) {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
        if (Date.now() - last > RELOAD_GUARD_MS) {
          sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
          await new Promise((resolve) => setTimeout(resolve, 800));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw error;
    }
  });
}
