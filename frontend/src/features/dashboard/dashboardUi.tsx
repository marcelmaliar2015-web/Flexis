import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowRight, CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import type { ServiceState, Severity } from "@/features/dashboard/dashboardStats";
import { Bone } from "@/ui/page";
import { StatTile } from "@/ui/page/StatTile";
import { StatusChip } from "@/ui/page/StatusChip";
import { cssTransition } from "@/ui/motion";
import type { StatusTone } from "@/ui/status";

/** "Statistics →" style link in a card header. */
export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      component={RouterLink}
      to={to}
      underline="none"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        fontSize: 13,
        fontWeight: 600,
        whiteSpace: "nowrap",
        borderRadius: "6px",
        px: 0.75,
        py: 0.25,
        mr: -0.75,
        "& svg": { transition: cssTransition("fast", "transform") },
        "&:hover svg": { transform: "translateX(2px)" },
      }}
    >
      {children}
      <ArrowRight size={14} aria-hidden />
    </Link>
  );
}

type KpiProps = {
  label: string;
  value: number | null | undefined;
  format?: (value: number) => string;
  hint?: ReactNode;
  to: string;
  loading: boolean;
  /** The source failed to load: show a dash, never a misleading 0. */
  failed?: boolean;
  /** Data can't exist yet (e.g. Google not connected): show a dash and this note instead of 0. */
  blocked?: string;
  icon: ReactNode;
  tone?: ComponentProps<typeof StatTile>["tone"];
  delta?: ComponentProps<typeof StatTile>["delta"];
};

/** A KPI tile that links to the page with the detail. The number counts up; unknown values show a dash. */
export function DashboardKpi({ label, value, format, hint, to, loading, failed, blocked, icon, tone, delta }: KpiProps) {
  const theme = useTheme();
  const unavailable = failed || Boolean(blocked);
  const busy = loading && !unavailable;
  const known = !unavailable && value !== null && value !== undefined;
  const shownFormat = known ? format : () => "—";
  const note = failed ? <Box component="span" sx={{ color: "error.main" }}>Couldn't load</Box> : blocked ? blocked : hint;
  const spoken = busy ? "loading" : failed ? "could not load" : known ? (format ?? ((n: number) => Math.round(n).toLocaleString()))(value) : "not available";
  return (
    <Box
      component={RouterLink}
      to={to}
      aria-label={`${label}: ${spoken}`}
      sx={{
        display: "block",
        height: "100%",
        textDecoration: "none",
        color: "inherit",
        borderRadius: "12px",
        "& > div": { height: "100%", transition: cssTransition("fast", "border-color", "box-shadow") },
        "&:hover > div": { borderColor: alpha(theme.palette.primary.main, 0.45), boxShadow: `0 4px 14px -8px ${alpha(theme.palette.primary.main, 0.35)}` },
        "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
      }}
    >
      <StatTile
        label={label}
        value={known ? (value as number) : 0}
        format={shownFormat}
        icon={icon}
        tone={tone}
        loading={busy}
        delta={known ? delta : undefined}
        hint={busy ? <Bone width="70%" height={10} sx={{ mt: "4px" }} /> : <Box component="span" sx={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{note || "\u00a0"}</Box>}
      />
    </Box>
  );
}

const serviceTone: Record<ServiceState, StatusTone> = {
  running: "sky",
  ok: "green",
  warning: "amber",
  error: "red",
  off: "gray",
};

/** Service / connection state as a chip (dot + label; never color alone). */
export function StateChip({ state, label }: { state: ServiceState; label: string }) {
  return <StatusChip status={label} tone={serviceTone[state]} />;
}

const severityMeta: Record<Severity, { icon: typeof Info; tone: "error" | "warning" | "info"; label: string }> = {
  critical: { icon: OctagonAlert, tone: "error", label: "Action required" },
  warning: { icon: TriangleAlert, tone: "warning", label: "Needs attention" },
  info: { icon: Info, tone: "info", label: "Suggestion" },
};

/** Severity glyph in a soft tinted well. */
export function SeverityIcon({ severity }: { severity: Severity }) {
  const theme = useTheme();
  const meta = severityMeta[severity];
  const color = theme.palette[meta.tone].main;
  const Icon = meta.icon;
  return (
    <Box
      title={meta.label}
      aria-label={meta.label}
      role="img"
      sx={{ width: 32, height: 32, borderRadius: "9px", display: "grid", placeItems: "center", color, bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.16 : 0.1), flexShrink: 0 }}
    >
      <Icon size={17} strokeWidth={2} />
    </Box>
  );
}

export function AllClearIcon() {
  const theme = useTheme();
  const color = theme.palette.success.main;
  return (
    <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: "10px", display: "grid", placeItems: "center", color, bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.16 : 0.1), flexShrink: 0 }}>
      <CircleCheck size={19} />
    </Box>
  );
}

export function SectionError({ message }: { message: string }) {
  return (
    <Alert severity="error" variant="standard" sx={{ py: 0.25 }}>
      {message}
    </Alert>
  );
}

/** Skeleton rows matching list layouts (avatar/label + value). */
export function LinesSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <Box role="status" aria-label="Loading" sx={{ display: "grid", gap: 1.75, py: 0.5 }}>
      {Array.from({ length: lines }, (_, index) => (
        <Box key={index} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Bone width={28} height={28} radius={8} />
          <Box sx={{ flex: 1, display: "grid", gap: 0.75 }}>
            <Bone width={["62%", "48%", "71%", "55%"][index % 4]} height={10} />
            <Bone width={["38%", "30%", "44%", "26%"][index % 4]} height={8} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function EmptyNote({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, py: 2, px: 1.5, borderRadius: "10px", border: "1px dashed", borderColor: "divider", color: "text.secondary", fontSize: 13 }}>
      {icon}
      <span>{children}</span>
    </Box>
  );
}

/** Small label + number pair used inside cards. */
export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ fontSize: 12, fontWeight: 550, color: "text.secondary" }}>{label}</Box>
      <Box sx={{ fontSize: 20, lineHeight: "28px", fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.2px" }}>{value}</Box>
    </Box>
  );
}
