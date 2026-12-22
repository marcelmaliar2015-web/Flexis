import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import type { LucideIcon } from "lucide-react";
import { forwardRef, type ReactNode } from "react";
import { cssTransition } from "@/ui/motion";

type StatusPillProps = {
  icon: ReactNode;
  label: ReactNode;
  /** Text hidden below this width (icon only). */
  hideLabelBelow?: "md" | "lg" | "xl";
  tooltip: string;
  ariaLabel: string;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  expanded?: boolean;
  /** Tints the pill (e.g. busy = primary). */
  accent?: string | null;
};

/** Compact 36 px top-bar trigger: icon + short text, icon only on narrow screens. */
export const StatusPill = forwardRef<HTMLButtonElement, StatusPillProps>(function StatusPill(
  { icon, label, hideLabelBelow = "lg", tooltip, ariaLabel, onClick, expanded, accent },
  ref,
) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <Tooltip title={tooltip}>
      <ButtonBase
        ref={ref}
        onClick={onClick}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={expanded ? true : undefined}
        sx={{
          height: 36,
          minWidth: 36,
          px: { xs: "9px", [hideLabelBelow]: "11px" },
          gap: "8px",
          borderRadius: "9px",
          fontSize: 13,
          fontWeight: 550,
          whiteSpace: "nowrap",
          color: accent ? (dark ? "#c7d2fe" : accent) : "text.secondary",
          border: `1px solid ${accent ? alpha(accent, dark ? 0.4 : 0.28) : theme.palette.divider}`,
          bgcolor: accent ? alpha(accent, dark ? 0.14 : 0.06) : expanded ? theme.palette.surface.subtle : theme.palette.background.paper,
          transition: cssTransition("instant", "background-color", "border-color", "color"),
          "&:hover": { bgcolor: accent ? alpha(accent, dark ? 0.2 : 0.1) : theme.palette.surface.subtle, color: accent ? undefined : "text.primary" },
          "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
        }}
      >
        <Box component="span" sx={{ display: "grid", placeItems: "center", flexShrink: 0 }}>
          {icon}
        </Box>
        <Box component="span" sx={{ display: { xs: "none", [hideLabelBelow]: "inline" }, fontVariantNumeric: "tabular-nums" }}>
          {label}
        </Box>
      </ButtonBase>
    </Tooltip>
  );
});

type TopBarPopoverProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  width?: number;
  icon: LucideIcon;
  /** Tile color for the header icon. */
  iconColor?: string;
  title: string;
  subtitle?: ReactNode;
  /** Right side of the header (status chip). */
  headerAside?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  labelledBy: string;
};

/** The shared surface for top-bar popovers: header with icon tile, body, optional footer actions. */
export function TopBarPopover({ anchorEl, onClose, width = 340, icon: Icon, iconColor, title, subtitle, headerAside, children, footer, labelledBy }: TopBarPopoverProps) {
  const theme = useTheme();
  const tint = iconColor ?? theme.palette.primary.main;
  return (
    <Popover
      open={Boolean(anchorEl)}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-labelledby": labelledBy,
          sx: { mt: 1, width, maxWidth: "calc(100vw - 24px)", overflow: "hidden" },
        } as object,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 2, pt: 1.75, pb: 1.5 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: "9px", display: "grid", placeItems: "center", flexShrink: 0, color: tint, bgcolor: alpha(tint, theme.palette.mode === "dark" ? 0.18 : 0.1) }}>
          <Icon size={16} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box id={labelledBy} component="h2" sx={{ m: 0, fontSize: 14, lineHeight: "20px", fontWeight: 650 }}>
            {title}
          </Box>
          {subtitle ? <Box sx={{ fontSize: 12.5, lineHeight: "17px", color: "text.secondary" }}>{subtitle}</Box> : null}
        </Box>
        {headerAside}
      </Box>
      <Box sx={{ px: 2, pb: footer ? 1.5 : 2 }}>{children}</Box>
      {footer ? (
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, px: 2, py: 1.25, borderTop: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle }}>{footer}</Box>
      ) : null}
    </Popover>
  );
}

/** "Label ........ value" row inside a top-bar popover. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 2, py: "7px", fontSize: 13, "& + &": { borderTop: (theme) => `1px solid ${theme.palette.divider}` } }}>
      <Box component="span" sx={{ color: "text.secondary", flexShrink: 0 }}>
        {label}
      </Box>
      <Box component="span" sx={{ fontWeight: 550, textAlign: "right", minWidth: 0 }}>
        {children}
      </Box>
    </Box>
  );
}

/** Small status chip with a dot (for popover headers). */
export function StatusDotChip({ color, label }: { color: string; label: string }) {
  const theme = useTheme();
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        height: 22,
        px: "8px",
        borderRadius: 99,
        fontSize: 11.5,
        fontWeight: 650,
        whiteSpace: "nowrap",
        color: theme.palette.text.primary,
        bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.18 : 0.1),
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color }} />
      {label}
    </Box>
  );
}
