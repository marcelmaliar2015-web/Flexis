import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { duration, easing } from "@/ui/motion";

/** Animates a number from its previous value (slow, emphasized). Reduced motion: jumps straight to the value. */
export function useCountUp(value: number, options?: { durationMs?: number; startFrom?: number }): number {
  const reduced = useReducedMotion() ?? false;
  const previous = useRef<number>(options?.startFrom ?? 0);
  const [display, setDisplay] = useState<number>(reduced ? value : previous.current);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (reduced || from === value) {
      setDisplay(value);
      return undefined;
    }
    const controls = animate(from, value, {
      duration: (options?.durationMs ?? duration.slow) / 1000,
      ease: easing.emphasized,
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [value, reduced, options?.durationMs]);

  return display;
}
