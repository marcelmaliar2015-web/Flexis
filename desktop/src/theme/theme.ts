// Flexis brand for Fluent UI (ADR 062): indigo ramp, Inter, the web app's neutral surfaces and radii.
// Values mirror frontend/src/ui/theme/tokens.ts so the desktop app and the web app look like one product.
import { createDarkTheme, createLightTheme, type BrandVariants, type Theme } from "@fluentui/react-components";

/** Brand ramp, 10 = darkest, 160 = lightest. 80 is the light-mode primary (#4f46e5), 110 the dark one (#818cf8). */
export const flexisBrand: BrandVariants = {
  10: "#07061a",
  20: "#13112e",
  30: "#1e1b4b",
  40: "#272369",
  50: "#312e81",
  60: "#3730a3",
  70: "#4338ca",
  80: "#4f46e5",
  90: "#6366f1",
  100: "#7178f5",
  110: "#818cf8",
  120: "#939ffa",
  130: "#a5b4fc",
  140: "#c7d2fe",
  150: "#e0e7ff",
  160: "#eef2ff",
};

export const fontFamily = '"Inter Variable", "Inter", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
export const monoFamily = '"Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, monospace';

const shared: Partial<Theme> = {
  fontFamilyBase: fontFamily,
  fontFamilyMonospace: monoFamily,
  borderRadiusSmall: "6px",
  borderRadiusMedium: "8px",
  borderRadiusLarge: "12px",
  borderRadiusXLarge: "16px",
  fontWeightSemibold: 600,
};

export const flexisLight: Theme = {
  ...createLightTheme(flexisBrand),
  ...shared,
  colorNeutralBackground1: "#ffffff",
  colorNeutralBackground1Hover: "#f6f7fb",
  colorNeutralBackground1Pressed: "#eef0f6",
  colorNeutralBackground1Selected: "#f1f2f8",
  colorNeutralBackground2: "#f6f7fb",
  colorNeutralBackground3: "#f1f2f8",
  colorNeutralBackground4: "#eceef5",
  colorSubtleBackgroundHover: "#f1f2f8",
  colorSubtleBackgroundPressed: "#e8eaf3",
  colorSubtleBackgroundSelected: "#eef0f8",
  colorNeutralStroke1: "#d5d8e5",
  colorNeutralStroke2: "#e6e8f0",
  colorNeutralStroke3: "#eef0f6",
  colorNeutralForeground1: "#0f1222",
  colorNeutralForeground2: "#5b6078",
  colorNeutralForeground3: "#81869e",
  colorBrandBackground2: "#eef2ff",
  colorBrandForeground2: "#4338ca",
  colorBrandStroke2: "#c7d2fe",
  colorStrokeFocus2: "#4f46e5",
};

export const flexisDark: Theme = {
  ...createDarkTheme(flexisBrand),
  ...shared,
  colorNeutralBackground1: "#12142a",
  colorNeutralBackground1Hover: "#191c35",
  colorNeutralBackground1Pressed: "#1f2240",
  colorNeutralBackground1Selected: "#1c1f3a",
  colorNeutralBackground2: "#0b0d17",
  colorNeutralBackground3: "#191c35",
  colorNeutralBackground4: "#1d2040",
  colorNeutralBackground5: "#0f1120",
  colorSubtleBackgroundHover: "#1b1e38",
  colorSubtleBackgroundPressed: "#22264a",
  colorSubtleBackgroundSelected: "#1f2342",
  colorNeutralStroke1: "#333861",
  colorNeutralStroke2: "#262a48",
  colorNeutralStroke3: "#1d2039",
  colorNeutralForeground1: "#eceefa",
  colorNeutralForeground2: "#a3a8c3",
  colorNeutralForeground3: "#7a7f9c",
  colorBrandForeground1: "#a5b4fc",
  colorBrandForeground2: "#c7d2fe",
  colorBrandForegroundLink: "#a5b4fc",
  colorBrandForegroundLinkHover: "#c7d2fe",
  colorBrandBackground2: "rgba(129, 140, 248, 0.14)",
  colorBrandStroke2: "#3b3f7a",
  colorStrokeFocus2: "#a5b4fc",
  colorNeutralBackgroundInverted: "#eceefa",
};

/** The brand gradient with its two glows (sidebar card, onboarding panel, About hero). */
export const brandSurface =
  "radial-gradient(120% 90% at 100% 0%, rgba(56, 189, 248, 0.40) 0%, rgba(56, 189, 248, 0) 55%), " +
  "radial-gradient(90% 80% at 0% 100%, rgba(168, 85, 247, 0.50) 0%, rgba(168, 85, 247, 0) 60%), " +
  "linear-gradient(150deg, #1e1b4b 0%, #312e81 45%, #4c1d95 100%)";

export const motion = {
  fast: "140ms",
  base: "200ms",
  emphasized: "280ms",
  standard: "cubic-bezier(.2,.8,.2,1)",
  spring: "cubic-bezier(.16,1,.3,1)",
  exit: "cubic-bezier(.4,0,1,1)",
};
