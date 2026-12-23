import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** Where the floating assistant button rests: a screen side and its distance from the bottom edge. */
export type FabPlacement = { side: "left" | "right"; bottom: number };

const STORAGE_KEY = "flexis.assistant.fab";
const DEFAULT: FabPlacement = { side: "right", bottom: 24 };
/** Pointer travel before a press becomes a drag (a shorter press is a click). */
const DRAG_THRESHOLD = 5;
/** Right-side panels the button steps aside for: MUI right drawers, plus anything marked data-fab-avoid. */
const AVOID_SELECTOR = ".MuiDrawer-paperAnchorRight, [data-fab-avoid]";

function readPlacement(): FabPlacement {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<FabPlacement> | null;
    if (value && (value.side === "left" || value.side === "right") && typeof value.bottom === "number" && Number.isFinite(value.bottom)) {
      return { side: value.side, bottom: value.bottom };
    }
  } catch {
    // Unreadable storage: use the default corner.
  }
  return DEFAULT;
}

export function clampBottom(bottom: number, size: number, edge: number): number {
  const max = Math.max(edge, window.innerHeight - size - edge - 64);
  return Math.min(Math.max(bottom, edge), max);
}

/**
 * Drag-to-move for the floating button. While dragging the button follows the pointer; on release it snaps to the
 * nearer screen side, keeps its height, and remembers the spot. A press that barely moves stays a click.
 */
export function useFabDrag(size: number, edge: number) {
  const [placement, setPlacement] = useState<FabPlacement>(() => (typeof window === "undefined" ? DEFAULT : readPlacement()));
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; offsetX: number; offsetY: number; moved: boolean; id: number } | null>(null);
  const suppressClick = useRef(false);

  // Keep the button on screen when the window shrinks.
  useEffect(() => {
    const onResize = () => setPlacement((current) => ({ ...current, bottom: clampBottom(current.bottom, size, edge) }));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [size, edge]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    start.current = { x: event.clientX, y: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, moved: false, id: event.pointerId };
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const origin = start.current;
      if (!origin || origin.id !== event.pointerId) return;
      if (!origin.moved && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < DRAG_THRESHOLD) return;
      if (!origin.moved) {
        origin.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const x = Math.min(Math.max(event.clientX - origin.offsetX, 0), window.innerWidth - size);
      const y = Math.min(Math.max(event.clientY - origin.offsetY, 0), window.innerHeight - size);
      setDrag({ x, y });
    },
    [size],
  );

  const finish = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const origin = start.current;
      start.current = null;
      if (!origin || !origin.moved) return;
      suppressClick.current = true;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      const x = Math.min(Math.max(event.clientX - origin.offsetX, 0), window.innerWidth - size);
      const y = Math.min(Math.max(event.clientY - origin.offsetY, 0), window.innerHeight - size);
      const next: FabPlacement = {
        side: x + size / 2 < window.innerWidth / 2 ? "left" : "right",
        bottom: clampBottom(window.innerHeight - y - size, size, edge),
      };
      setPlacement(next);
      setDrag(null);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Not remembered; still placed for this visit.
      }
    },
    [size, edge],
  );

  /** True once for the click that ends a drag, so the drag doesn't also open the assistant. */
  const consumeDragClick = useCallback(() => {
    if (!suppressClick.current) return false;
    suppressClick.current = false;
    return true;
  }, []);

  return { placement, drag, handlers: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish }, consumeDragClick };
}

/**
 * How far (px) a right-side button must step left so it doesn't cover a right-side panel (a drawer, a reading pane
 * marked data-fab-avoid) at its height. 0 when nothing is in the way. Watches the DOM, so it follows panels as they
 * open, close and resize.
 */
export function useRightPanelShift(active: boolean, bottom: number, size: number, edge: number): number {
  const [shift, setShift] = useState(0);

  useEffect(() => {
    if (!active) {
      setShift(0);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const top = window.innerHeight - bottom - size;
      const fabLeft = window.innerWidth - edge - size;
      let needed = 0;
      for (const element of Array.from(document.querySelectorAll<HTMLElement>(AVOID_SELECTOR))) {
        if (element.closest(".flexis-assistant-root")) continue;
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        if (rect.width < 1 || rect.height < 1 || style.visibility === "hidden" || style.display === "none") continue;
        // Only panels under the button's resting spot (same row and column).
        const overlapsRow = rect.top < top + size && rect.bottom > top;
        const overlapsColumn = rect.left < fabLeft + size && rect.right > fabLeft;
        if (!overlapsRow || !overlapsColumn) continue;
        needed = Math.max(needed, fabLeft + size + 12 - rect.left);
      }
      // Never push the button off the left edge.
      setShift(Math.max(0, Math.min(needed, window.innerWidth - size - edge * 2)));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "data-fab-avoid"] });
    window.addEventListener("resize", schedule);
    // Drawers slide in with CSS transitions: measure again once they settle.
    document.addEventListener("transitionend", schedule, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("transitionend", schedule, true);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, bottom, size, edge]);

  return shift;
}
