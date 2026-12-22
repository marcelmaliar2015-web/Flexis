/**
 * Motion presets (ADR 062, Motion system). One file so timings stay consistent.
 * CSS strings for simple transitions, `motion` transitions/variants for layout, presence and shared elements.
 * Reduced motion: wrap the app in <MotionConfig reducedMotion="user"> (see FlexisMotionProvider) and use
 * `useMotionSafe()` to swap movement for a 120 ms fade.
 */
import { useReducedMotion, type Transition, type Variants } from "motion/react";

export const easing = {
  standard: [0.2, 0.8, 0.2, 1] as const,
  emphasized: [0.16, 1, 0.3, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
  linear: [0, 0, 1, 1] as const,
};

export const cssEasing = {
  standard: "cubic-bezier(.2,.8,.2,1)",
  emphasized: "cubic-bezier(.16,1,.3,1)",
  exit: "cubic-bezier(.4,0,1,1)",
  linear: "linear",
} as const;

/** Durations in ms. */
export const duration = {
  instant: 80,
  fast: 140,
  base: 200,
  emphasized: 280,
  slow: 420,
  reduced: 120,
} as const;

/** Exit is ~70% of the matching enter duration. */
export const exitOf = (enterMs: number) => Math.round(enterMs * 0.7);

/** CSS transition helper: `css("fast", "opacity", "transform")`. */
export function cssTransition(token: Exclude<keyof typeof duration, "reduced">, ...properties: string[]): string {
  const ease = token === "instant" ? cssEasing.linear : token === "emphasized" || token === "slow" ? cssEasing.emphasized : cssEasing.standard;
  return properties.map((property) => `${property} ${duration[token]}ms ${ease}`).join(", ");
}

const seconds = (ms: number) => ms / 1000;

export const transition = {
  instant: { duration: seconds(duration.instant), ease: easing.linear },
  fast: { duration: seconds(duration.fast), ease: easing.standard },
  base: { duration: seconds(duration.base), ease: easing.standard },
  emphasized: { duration: seconds(duration.emphasized), ease: easing.emphasized },
  slow: { duration: seconds(duration.slow), ease: easing.emphasized },
  exitFast: { duration: seconds(exitOf(duration.fast)), ease: easing.exit },
  exitBase: { duration: seconds(exitOf(duration.base)), ease: easing.exit },
  exitEmphasized: { duration: seconds(exitOf(duration.emphasized)), ease: easing.exit },
  reduced: { duration: seconds(duration.reduced), ease: easing.linear },
  /** Shared-layout pill (nav highlight, segmented thumb). */
  layout: { type: "spring", stiffness: 520, damping: 42, mass: 0.9 },
} satisfies Record<string, Transition>;

/** Stagger: ≤ 30 ms per item, capped at 8 items. */
export const STAGGER_MS = 30;
export const STAGGER_CAP = 8;
export const staggerDelay = (index: number, stepMs = STAGGER_MS) => seconds(Math.min(index, STAGGER_CAP - 1) * stepMs);

/** Route change: fade in with 8 px rise; old page fades out quickly. */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: transition.emphasized },
  exit: { opacity: 0, transition: transition.exitFast },
};

/** Scroll / first-load reveal: 12 px rise + fade. */
export const revealVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (index: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { ...transition.emphasized, delay: staggerDelay(index, 60) },
  }),
};

/** Menus / popovers: scale .96 → 1 + fade (base in, fast out). */
export const popoverVariants: Variants = {
  initial: { opacity: 0, scale: 0.96 },
  enter: { opacity: 1, scale: 1, transition: transition.base },
  exit: { opacity: 0, scale: 0.98, transition: transition.exitFast },
};

/** Cross-fade (tab content, group switch). */
export const crossFadeVariants: Variants = {
  initial: { opacity: 0 },
  enter: { opacity: 1, transition: transition.fast },
  exit: { opacity: 0, transition: transition.exitFast },
};

/** Reduced-motion counterparts: movement becomes a 120 ms fade. */
export const reducedVariants: Variants = {
  initial: { opacity: 0 },
  hidden: { opacity: 0 },
  enter: { opacity: 1, transition: transition.reduced },
  visible: { opacity: 1, transition: transition.reduced },
  exit: { opacity: 0, transition: transition.reduced },
};

/** True when the user asked for reduced motion (OS setting). */
export function useMotionSafe(): { reduced: boolean; pick: (variants: Variants) => Variants } {
  const reduced = useReducedMotion() ?? false;
  return { reduced, pick: (variants: Variants) => (reduced ? reducedVariants : variants) };
}

/** CSS media query helper for sx: `{ [reducedMotionQuery]: { animation: "none" } }`. */
export const reducedMotionQuery = "@media (prefers-reduced-motion: reduce)";
