import Box from "@mui/material/Box";
import { useId, type CSSProperties } from "react";
import { fontFamily } from "@/ui/theme/tokens";

export type FlexisLogoProps = {
  /** Mark size in px (square). Default 32. */
  size?: number;
  /** Show the "Flexis" wordmark next to the mark. Default true. */
  wordmark?: boolean;
  /**
   * color: gradient tile with white cards (default).
   * mono: single-color glyph in `currentColor` (no tile), for print, watermarks or tinted surfaces.
   * white: gradient-free tile outline for dark brand surfaces (white glyph on a translucent tile).
   */
  variant?: "color" | "mono" | "white";
  /** Wordmark color. Defaults to text.primary (color/mono) or white (white). */
  wordmarkColor?: string;
  /** Accessible name; set "" when the logo sits next to visible "Flexis" text. */
  title?: string;
  className?: string;
  style?: CSSProperties;
};

/** "Stack Momentum" mark: three stacked cards leaning forward forming an F, with a sky sparkle. */
export function FlexisMark({ size = 32, variant = "color", title = "Flexis" }: Pick<FlexisLogoProps, "size" | "variant" | "title">) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `fx-${name}-${raw}`;
  const labelled = title.length > 0;

  if (variant === "mono") {
    return (
      <svg width={size} height={size} viewBox="0 0 512 512" role={labelled ? "img" : undefined} aria-hidden={labelled ? undefined : true} aria-label={labelled ? title : undefined} style={{ display: "block", flexShrink: 0 }}>
        <g transform="translate(-6 0) skewX(-12)">
          <rect x="120" y="96" width="290" height="88" rx="30" fill="currentColor" />
          <rect x="120" y="206" width="208" height="88" rx="30" fill="currentColor" fillOpacity=".78" />
          <rect x="120" y="316" width="88" height="88" rx="30" fill="currentColor" fillOpacity=".55" />
        </g>
        <path d="M384 290 C392 336 404 348 452 357 C404 366 392 378 384 424 C376 378 364 366 316 357 C364 348 376 336 384 290 Z" fill="currentColor" />
      </svg>
    );
  }

  const white = variant === "white";
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role={labelled ? "img" : undefined} aria-hidden={labelled ? undefined : true} aria-label={labelled ? title : undefined} style={{ display: "block", flexShrink: 0 }}>
      <defs>
        <linearGradient id={id("bg")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#312e81" />
          <stop offset=".55" stopColor="#4338ca" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <radialGradient id={id("ga")} cx="0.95" cy="0.02" r="0.75">
          <stop offset="0" stopColor="#38bdf8" stopOpacity=".55" />
          <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("gb")} cx="0" cy="1" r="0.7">
          <stop offset="0" stopColor="#c084fc" stopOpacity=".5" />
          <stop offset="1" stopColor="#c084fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      {white ? (
        <>
          <rect width="512" height="512" rx="120" fill="#fff" fillOpacity=".12" />
          <rect x="1.5" y="1.5" width="509" height="509" rx="118.5" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="3" />
        </>
      ) : (
        <>
          <rect width="512" height="512" rx="120" fill={`url(#${id("bg")})`} />
          <rect width="512" height="512" rx="120" fill={`url(#${id("ga")})`} />
          <rect width="512" height="512" rx="120" fill={`url(#${id("gb")})`} />
          <rect x="1.5" y="1.5" width="509" height="509" rx="118.5" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="3" />
        </>
      )}
      <g transform="translate(58 0) skewX(-12)">
        <rect x="140" y="128" width="246" height="74" rx="26" fill="#fff" />
        <rect x="140" y="219" width="176" height="74" rx="26" fill="#fff" fillOpacity=".8" />
        <rect x="140" y="310" width="74" height="74" rx="26" fill="#fff" fillOpacity=".55" />
      </g>
      <path d="M368 292 C375 330 385 340 424 348 C385 356 375 366 368 404 C361 366 351 356 312 348 C351 340 361 330 368 292 Z" fill={`url(#${id("sky")})`} />
    </svg>
  );
}

/** Mark + optional "Flexis" wordmark (Inter 720, -0.03em). */
export function FlexisLogo({ size = 32, wordmark = true, variant = "color", wordmarkColor, title, className, style }: FlexisLogoProps) {
  const textSize = Math.round(size * 0.66);
  const color = wordmarkColor ?? (variant === "white" ? "#fff" : variant === "mono" ? "currentColor" : undefined);
  return (
    <Box
      className={className}
      style={style}
      sx={{ display: "inline-flex", alignItems: "center", gap: `${Math.round(size * 0.3)}px`, color: color ?? "text.primary", lineHeight: 1 }}
    >
      <FlexisMark size={size} variant={variant} title={wordmark ? "" : (title ?? "Flexis")} />
      {wordmark ? (
        <Box
          component="span"
          sx={{
            fontFamily,
            fontSize: textSize,
            fontWeight: 720,
            letterSpacing: "-0.03em",
            lineHeight: 1,
            whiteSpace: "nowrap",
            transform: "translateY(-0.02em)",
          }}
        >
          Flexis
        </Box>
      ) : null}
    </Box>
  );
}
