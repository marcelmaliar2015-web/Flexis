/**
 * Flexis design tokens (ADR 062). Single source for colors, gradients, radii, shadows and type scale.
 * The MUI theme (createFlexisTheme) and every ui/ component read from here.
 */

export type ColorMode = "light" | "dark";

export const brand = {
  950: "#13112e",
  900: "#1e1b4b",
  800: "#272369",
  700: "#312e81",
  600: "#4338ca",
  violet: "#4c1d95",
  sky: "#38bdf8",
  skySoft: "#7dd3fc",
  lilac: "#c084fc",
  periwinkle: "#c7d2fe",
} as const;

/** Brand gradient with the two radial glows used by the Desktop card. */
export const brandGradient = "linear-gradient(150deg, #1e1b4b 0%, #312e81 45%, #4c1d95 100%)";
export const brandGlowSky = "radial-gradient(120% 90% at 100% 0%, rgba(56, 189, 248, 0.45) 0%, rgba(56, 189, 248, 0) 55%)";
export const brandGlowViolet = "radial-gradient(90% 80% at 0% 100%, rgba(168, 85, 247, 0.55) 0%, rgba(168, 85, 247, 0) 60%)";
export const brandSurface = `${brandGlowSky}, ${brandGlowViolet}, ${brandGradient}`;
/** The logo tile gradient (favicon.svg). */
export const markGradient = "linear-gradient(135deg, #312e81 0%, #4338ca 55%, #6d28d9 100%)";

export type ModeTokens = {
  primary: string;
  primaryStrong: string;
  primarySoft: string;
  secondary: string;
  background: string;
  paper: string;
  subtle: string;
  divider: string;
  dividerStrong: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  focusRing: string;
};

export const modeTokens: Record<ColorMode, ModeTokens> = {
  light: {
    primary: "#4f46e5",
    primaryStrong: "#4338ca",
    primarySoft: "rgba(79, 70, 229, 0.10)",
    secondary: "#7c3aed",
    background: "#f6f7fb",
    paper: "#ffffff",
    subtle: "#f1f2f8",
    divider: "#e6e8f0",
    dividerStrong: "#d5d8e5",
    text: "#0f1222",
    textSecondary: "#5b6078",
    textTertiary: "#81869e",
    success: "#16a34a",
    warning: "#d97706",
    error: "#dc2626",
    info: "#0284c7",
    focusRing: "rgba(79, 70, 229, 0.45)",
  },
  dark: {
    primary: "#818cf8",
    primaryStrong: "#a5b4fc",
    primarySoft: "rgba(129, 140, 248, 0.14)",
    secondary: "#a78bfa",
    background: "#0b0d17",
    paper: "#12142a",
    subtle: "#191c35",
    divider: "#262a48",
    dividerStrong: "#333861",
    text: "#eceefa",
    textSecondary: "#a3a8c3",
    textTertiary: "#7a7f9c",
    success: "#4ade80",
    warning: "#fbbf24",
    error: "#f87171",
    info: "#38bdf8",
    focusRing: "rgba(129, 140, 248, 0.55)",
  },
};

export const radius = {
  control: 8,
  card: 12,
  panel: 16,
  pill: 999,
} as const;

export const shadows = {
  menu: "0 8px 24px -8px rgba(15, 18, 34, 0.18), 0 0 0 1px rgba(15, 18, 34, 0.04)",
  menuDark: "0 12px 28px -8px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.04)",
  panel: "0 24px 48px -16px rgba(15, 18, 34, 0.35)",
  panelDark: "0 28px 56px -16px rgba(0, 0, 0, 0.7)",
  brandButton: "0 6px 16px -6px rgba(49, 46, 129, 0.55)",
} as const;

export const fontFamily = '"Inter Variable", "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const monoFamily = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';

/** Type scale from the spec: size / line height / weight. */
export const typeScale = {
  pageTitle: { fontSize: 24, lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.2px" },
  sectionTitle: { fontSize: 16, lineHeight: "24px", fontWeight: 650 },
  body: { fontSize: 14, lineHeight: "20px", fontWeight: 400 },
  secondary: { fontSize: 13, lineHeight: "18px", fontWeight: 400 },
  caption: { fontSize: 12, lineHeight: "16px", fontWeight: 500 },
  overline: { fontSize: 12, lineHeight: "16px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase" as const },
  kpi: { fontSize: 28, lineHeight: "32px", fontWeight: 700, fontVariantNumeric: "tabular-nums" as const, letterSpacing: "-0.4px" },
} as const;

export const layout = {
  sidebarWidth: 264,
  sidebarCollapsedWidth: 72,
  topBarHeight: 56,
  bannerHeight: 40,
  pagePaddingDesktop: 32,
  pagePaddingNarrow: 16,
  cardPadding: 20,
  navItemHeight: 36,
  tableRowHeight: 44,
  tabsHeight: 44,
} as const;
