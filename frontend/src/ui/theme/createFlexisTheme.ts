import "./augment";
import { alpha, createTheme, type Theme } from "@mui/material/styles";
import { cssEasing, duration } from "@/ui/motion";
import {
  brand,
  brandGradient,
  brandSurface,
  fontFamily,
  layout,
  modeTokens,
  radius,
  shadows,
  typeScale,
  type ColorMode,
} from "@/ui/theme/tokens";

const t = (ms: number, ease: string = cssEasing.standard) => `${ms}ms ${ease}`;

/**
 * The Flexis MUI theme (ADR 062). A selected palette per mode (not an automatic inversion).
 * Usage: `<ThemeProvider theme={createFlexisTheme(mode)}><CssBaseline />…`
 */
export function createFlexisTheme(mode: ColorMode = "light"): Theme {
  const c = modeTokens[mode];
  const dark = mode === "dark";
  const menuShadow = dark ? shadows.menuDark : shadows.menu;
  const panelShadow = dark ? shadows.panelDark : shadows.panel;
  const focusRing = `0 0 0 3px ${c.focusRing}`;

  return createTheme({
    palette: {
      mode,
      primary: { main: c.primary, dark: c.primaryStrong, contrastText: dark ? "#0b0d17" : "#ffffff" },
      secondary: { main: c.secondary, contrastText: dark ? "#0b0d17" : "#ffffff" },
      success: { main: c.success },
      warning: { main: c.warning },
      error: { main: c.error },
      info: { main: c.info },
      background: { default: c.background, paper: c.paper },
      text: { primary: c.text, secondary: c.textSecondary, disabled: alpha(c.text, 0.38) },
      divider: c.divider,
      action: {
        hover: c.subtle,
        selected: c.primarySoft,
        focus: alpha(c.primary, 0.12),
      },
      brand: { 900: brand[900], 700: brand[700], gradient: brandGradient, surface: brandSurface, sky: brand.sky },
      surface: { subtle: c.subtle, strongDivider: c.dividerStrong, focusRing: c.focusRing, tertiaryText: c.textTertiary },
    },
    shape: { borderRadius: radius.control },
    // 8 px units (0.5 = 4 px) so existing pages keep their spacing; the scale is still the 4 px grid.
    spacing: 8,
    typography: {
      fontFamily,
      fontSize: 14,
      htmlFontSize: 16,
      fontWeightRegular: 400,
      fontWeightMedium: 550,
      fontWeightBold: 700,
      h1: { fontSize: 48, lineHeight: 1.08, fontWeight: 720, letterSpacing: "-0.035em" },
      h2: { fontSize: 36, lineHeight: 1.12, fontWeight: 700, letterSpacing: "-0.03em" },
      h3: { fontSize: 28, lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.02em" },
      h4: { ...typeScale.pageTitle },
      h5: { fontSize: 20, lineHeight: "28px", fontWeight: 680, letterSpacing: "-0.15px" },
      h6: { ...typeScale.sectionTitle },
      subtitle1: { fontSize: 15, lineHeight: "22px", fontWeight: 600 },
      subtitle2: { fontSize: 13, lineHeight: "18px", fontWeight: 600 },
      body1: { ...typeScale.body },
      body2: { ...typeScale.secondary },
      caption: { ...typeScale.caption },
      overline: { ...typeScale.overline },
      button: { fontSize: 14, lineHeight: "20px", fontWeight: 600, textTransform: "none", letterSpacing: 0 },
      pageTitle: { ...typeScale.pageTitle },
      sectionTitle: { ...typeScale.sectionTitle },
      kpi: { ...typeScale.kpi },
    },
    transitions: {
      easing: {
        easeInOut: cssEasing.standard,
        easeOut: cssEasing.emphasized,
        easeIn: cssEasing.exit,
        sharp: cssEasing.standard,
      },
      duration: {
        shortest: duration.instant,
        shorter: duration.fast,
        short: duration.base,
        standard: duration.base,
        complex: duration.emphasized,
        enteringScreen: duration.emphasized,
        leavingScreen: Math.round(duration.emphasized * 0.7),
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ":root": { colorScheme: mode },
          html: { WebkitFontSmoothing: "antialiased", MozOsxFontSmoothing: "grayscale", textRendering: "optimizeLegibility" },
          body: {
            backgroundColor: c.background,
            fontFeatureSettings: '"cv11", "ss01", "ss03"',
          },
          "::selection": { backgroundColor: alpha(c.primary, dark ? 0.35 : 0.18) },
          "*:focus-visible": { outline: "none" },
          "@media (prefers-reduced-motion: reduce)": {
            "*, *::before, *::after": {
              animationIterationCount: "1 !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiButtonBase: {
        defaultProps: { disableRipple: true },
        styleOverrides: {
          root: {
            "&.Mui-focusVisible": { boxShadow: focusRing },
          },
        },
      },
      MuiButton: {
        defaultProps: { variant: "contained", disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: radius.control,
            minHeight: 36,
            paddingInline: 14,
            gap: 2,
            whiteSpace: "nowrap",
            transition: [
              `background-color ${t(duration.instant, cssEasing.linear)}`,
              `color ${t(duration.instant, cssEasing.linear)}`,
              `border-color ${t(duration.instant, cssEasing.linear)}`,
              `box-shadow ${t(duration.fast)}`,
              `transform ${t(duration.instant)}`,
            ].join(", "),
            "&:active:not(.Mui-disabled)": { transform: "scale(0.98)" },
            "& .MuiButton-startIcon": { marginLeft: -2, marginRight: 6 },
            "& .MuiButton-endIcon": { marginRight: -2, marginLeft: 6 },
          },
          sizeSmall: { minHeight: 30, paddingInline: 10, fontSize: 13 },
          sizeLarge: { minHeight: 44, paddingInline: 18, fontSize: 15, borderRadius: 10 },
          contained: {
            boxShadow: dark ? "none" : "inset 0 1px 0 rgba(255,255,255,0.14), 0 1px 2px rgba(15,18,34,0.12)",
            "&:hover": { boxShadow: dark ? "none" : "inset 0 1px 0 rgba(255,255,255,0.14), 0 2px 6px -1px rgba(79,70,229,0.35)" },
            "&.Mui-disabled": { backgroundColor: c.subtle, color: c.textTertiary },
            "&.MuiButton-colorPrimary:hover": { backgroundColor: c.primaryStrong },
          },
          outlined: {
            borderColor: c.dividerStrong,
            color: c.text,
            backgroundColor: c.paper,
            "&:hover": { borderColor: c.dividerStrong, backgroundColor: c.subtle },
          },
          text: {
            paddingInline: 10,
            "&:hover": { backgroundColor: c.subtle },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: radius.control,
            color: c.textSecondary,
            transition: `background-color ${t(duration.instant, cssEasing.linear)}, color ${t(duration.instant, cssEasing.linear)}, transform ${t(duration.instant)}`,
            "&:hover": { backgroundColor: c.subtle, color: c.text },
            "&:active": { transform: "scale(0.96)" },
          },
          sizeMedium: { width: 36, height: 36 },
          sizeSmall: { width: 30, height: 30 },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: "none" },
          outlined: { borderColor: c.divider },
        },
      },
      MuiCard: {
        defaultProps: { variant: "outlined" },
        styleOverrides: {
          root: { borderRadius: radius.card, borderColor: c.divider, backgroundColor: c.paper },
        },
      },
      MuiCardContent: {
        styleOverrides: { root: { padding: layout.cardPadding, "&:last-child": { paddingBottom: layout.cardPadding } } },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: layout.tabsHeight, borderBottom: `1px solid ${c.divider}` },
          indicator: {
            height: 2,
            borderRadius: "2px 2px 0 0",
            backgroundColor: c.primary,
            transition: `left ${t(duration.base)}, width ${t(duration.base)}`,
          },
          list: { gap: 4 },
          scrollButtons: { width: 32, "&.Mui-disabled": { opacity: 0 } },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: layout.tabsHeight,
            minWidth: 0,
            paddingInline: 12,
            fontSize: 14,
            fontWeight: 550,
            color: c.textSecondary,
            textTransform: "none",
            transition: `color ${t(duration.instant, cssEasing.linear)}`,
            "&:hover": { color: c.text },
            "&.Mui-selected": { color: dark ? c.text : c.text, fontWeight: 600 },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: radius.control,
            height: 26,
            fontSize: 12.5,
            fontWeight: 550,
            transition: `background-color ${t(duration.fast)}, color ${t(duration.fast)}, border-color ${t(duration.fast)}`,
          },
          sizeSmall: { height: 22, fontSize: 12, borderRadius: 6 },
          label: { paddingInline: 8 },
          outlined: { borderColor: c.divider, backgroundColor: c.paper },
          filled: { backgroundColor: c.subtle, "&:hover": { backgroundColor: c.divider } },
        },
      },
      MuiTextField: {
        defaultProps: { size: "small" },
      },
      MuiInputBase: {
        styleOverrides: {
          root: { fontSize: 14 },
          input: { "&::placeholder": { color: c.textTertiary, opacity: 1 } },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: radius.control,
            backgroundColor: c.paper,
            transition: `box-shadow ${t(duration.fast)}, background-color ${t(duration.instant, cssEasing.linear)}`,
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: c.dividerStrong,
              transition: `border-color ${t(duration.instant, cssEasing.linear)}`,
            },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: dark ? "#454b78" : "#b9bdd0" },
            "&.Mui-focused": { boxShadow: `0 0 0 3px ${alpha(c.primary, dark ? 0.28 : 0.16)}` },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: c.primary, borderWidth: 1 },
            "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: c.error },
            "&.Mui-error.Mui-focused": { boxShadow: `0 0 0 3px ${alpha(c.error, 0.16)}` },
            "&.Mui-disabled": { backgroundColor: c.subtle },
          },
          input: { paddingBlock: 9, paddingInline: 12 },
        },
      },
      MuiInputLabel: {
        styleOverrides: { root: { fontSize: 14, color: c.textSecondary } },
      },
      MuiFormLabel: {
        styleOverrides: { root: { fontSize: 13, fontWeight: 600, color: c.text, "&.Mui-focused": { color: c.text } } },
      },
      MuiFormHelperText: {
        styleOverrides: { root: { marginInline: 0, marginTop: 6, fontSize: 12.5, lineHeight: "16px" } },
      },
      MuiTable: {
        styleOverrides: { root: { borderCollapse: "separate", borderSpacing: 0 } },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            "& .MuiTableCell-head": {
              backgroundColor: c.subtle,
              color: c.textSecondary,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.2px",
              height: 40,
              paddingBlock: 0,
              whiteSpace: "nowrap",
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            fontSize: 13,
            lineHeight: "18px",
            borderBottom: `1px solid ${c.divider}`,
            paddingBlock: 0,
            paddingInline: 16,
            height: layout.tableRowHeight,
            verticalAlign: "middle",
          },
          stickyHeader: { backgroundColor: c.subtle },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: `background-color ${t(duration.instant, cssEasing.linear)}`,
            "&.MuiTableRow-hover:hover": { backgroundColor: c.subtle },
            "&:last-child > .MuiTableCell-body": { borderBottom: 0 },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: radius.panel,
            border: `1px solid ${c.divider}`,
            boxShadow: panelShadow,
            backgroundImage: "none",
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { fontSize: 18, lineHeight: "26px", fontWeight: 680, padding: "20px 24px 4px" } },
      },
      MuiDialogContent: {
        styleOverrides: { root: { padding: "8px 24px 16px" } },
      },
      MuiDialogActions: {
        styleOverrides: { root: { padding: "12px 24px 20px", gap: 8, "& > :not(style) ~ :not(style)": { marginLeft: 0 } } },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: {
            "&:not(.MuiBackdrop-invisible)": {
              backgroundColor: dark ? "rgba(3, 4, 12, 0.6)" : "rgba(15, 18, 34, 0.32)",
              backdropFilter: "blur(2px)",
            },
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: { borderColor: c.divider, backgroundImage: "none" },
          anchorRight: { "& .MuiDrawer-paper": { borderTopLeftRadius: radius.panel, borderBottomLeftRadius: radius.panel, boxShadow: panelShadow } },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: { borderRadius: radius.card, border: `1px solid ${c.divider}`, boxShadow: menuShadow },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { borderRadius: radius.card, border: `1px solid ${c.divider}`, boxShadow: menuShadow, minWidth: 180 },
          list: { padding: 4 },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            minHeight: 34,
            fontSize: 13.5,
            gap: 10,
            paddingInline: 10,
            "&:hover": { backgroundColor: c.subtle },
            "&.Mui-selected": { backgroundColor: c.primarySoft, "&:hover": { backgroundColor: c.primarySoft } },
            "& .MuiListItemIcon-root": { minWidth: 0, color: c.textSecondary },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: { borderRadius: radius.control, "&:hover": { backgroundColor: c.subtle } },
        },
      },
      MuiTooltip: {
        defaultProps: { enterDelay: 400, enterNextDelay: 0, arrow: false },
        styleOverrides: {
          tooltip: {
            backgroundColor: dark ? "#2a2e52" : "#1b1e33",
            color: "#f4f5fb",
            fontSize: 12,
            fontWeight: 500,
            lineHeight: "16px",
            padding: "6px 9px",
            borderRadius: 6,
            boxShadow: "0 6px 16px -6px rgba(15,18,34,0.4)",
          },
        },
      },
      MuiSnackbar: {
        defaultProps: { anchorOrigin: { vertical: "bottom", horizontal: "left" } },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: radius.card,
            backgroundColor: dark ? "#1f2340" : "#151829",
            color: "#f4f5fb",
            boxShadow: panelShadow,
            fontSize: 13.5,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: radius.card, fontSize: 13.5, alignItems: "flex-start" },
          icon: { paddingBlock: 9 },
          message: { paddingBlock: 9 },
          standard: {
            "&.MuiAlert-colorError": { backgroundColor: alpha(c.error, dark ? 0.14 : 0.07), color: dark ? "#fecaca" : "#991b1b" },
            "&.MuiAlert-colorWarning": { backgroundColor: alpha(c.warning, dark ? 0.14 : 0.08), color: dark ? "#fde68a" : "#92400e" },
            "&.MuiAlert-colorInfo": { backgroundColor: alpha(c.info, dark ? 0.14 : 0.07), color: dark ? "#bae6fd" : "#075985" },
            "&.MuiAlert-colorSuccess": { backgroundColor: alpha(c.success, dark ? 0.14 : 0.07), color: dark ? "#bbf7d0" : "#14532d" },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { width: 40, height: 24, padding: 0, margin: 8 },
          switchBase: {
            padding: 3,
            transition: `transform ${t(duration.fast)}`,
            "&.Mui-checked": {
              transform: "translateX(16px)",
              color: "#fff",
              "& + .MuiSwitch-track": { backgroundColor: c.primary, opacity: 1 },
            },
          },
          thumb: { width: 18, height: 18, boxShadow: "0 1px 3px rgba(15,18,34,0.3)", color: "#fff" },
          track: {
            borderRadius: 12,
            opacity: 1,
            backgroundColor: dark ? "#363b63" : "#cfd2e0",
            transition: `background-color ${t(duration.fast)}`,
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: { root: { borderRadius: 6, color: c.dividerStrong } },
      },
      MuiAvatar: {
        styleOverrides: {
          root: { fontSize: 13, fontWeight: 650, letterSpacing: "0.2px" },
          colorDefault: { backgroundColor: c.primarySoft, color: dark ? c.primaryStrong : c.primaryStrong },
        },
      },
      MuiBadge: {
        styleOverrides: { badge: { fontWeight: 700, fontSize: 10.5, height: 18, minWidth: 18, padding: "0 5px", border: `2px solid ${c.paper}` } },
      },
      MuiLinearProgress: {
        styleOverrides: { root: { borderRadius: 99, backgroundColor: alpha(c.primary, 0.14) } },
      },
      MuiSkeleton: {
        defaultProps: { animation: "wave" },
        styleOverrides: { root: { backgroundColor: dark ? "rgba(255,255,255,0.06)" : "rgba(15,18,34,0.06)", borderRadius: 6 } },
      },
      MuiDivider: {
        styleOverrides: { root: { borderColor: c.divider } },
      },
      MuiToggleButtonGroup: {
        styleOverrides: { root: { backgroundColor: c.subtle, padding: 3, borderRadius: 10, gap: 2 } },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            border: 0,
            borderRadius: "8px !important",
            textTransform: "none",
            fontWeight: 550,
            fontSize: 13,
            paddingBlock: 5,
            paddingInline: 12,
            color: c.textSecondary,
            "&.Mui-selected": {
              backgroundColor: c.paper,
              color: c.text,
              boxShadow: dark ? "0 0 0 1px rgba(255,255,255,0.06)" : "0 1px 2px rgba(15,18,34,0.12), 0 0 0 1px rgba(15,18,34,0.04)",
              "&:hover": { backgroundColor: c.paper },
            },
          },
        },
      },
      MuiLink: {
        defaultProps: { underline: "hover" },
        styleOverrides: { root: { fontWeight: 550, color: c.primary } },
      },
    },
  });
}

export const flexisLightTheme = createFlexisTheme("light");
export const flexisDarkTheme = createFlexisTheme("dark");
