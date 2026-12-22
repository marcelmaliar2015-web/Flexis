/** MUI type augmentation for the Flexis palette and typography additions (ADR 062). */
import type {} from "@mui/material/styles";

declare module "@mui/material/styles" {
  interface Palette {
    brand: { 900: string; 700: string; gradient: string; surface: string; sky: string };
    surface: { subtle: string; strongDivider: string; focusRing: string; tertiaryText: string };
  }
  interface PaletteOptions {
    brand?: Partial<Palette["brand"]>;
    surface?: Partial<Palette["surface"]>;
  }
  interface TypographyVariants {
    pageTitle: React.CSSProperties;
    sectionTitle: React.CSSProperties;
    kpi: React.CSSProperties;
  }
  interface TypographyVariantsOptions {
    pageTitle?: React.CSSProperties;
    sectionTitle?: React.CSSProperties;
    kpi?: React.CSSProperties;
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    pageTitle: true;
    sectionTitle: true;
    kpi: true;
  }
}

export {};
