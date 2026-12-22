import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import type { ServiceState, Severity } from "@/features/dashboard/dashboardStats";

export const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

export const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(2.5),
  height: "100%",
  boxSizing: "border-box",
  minWidth: 0,
}));

/** Title row of a panel: heading + one-line caption on the left, a "View all" style link on the right. */
export function PanelHeader({
  title,
  caption,
  to,
  linkLabel,
}: {
  title: string;
  caption?: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
          {title}
        </Typography>
        {caption ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {caption}
          </Typography>
        ) : null}
      </Box>
      {to ? (
        <Link component={RouterLink} to={to} underline="hover" variant="body2" sx={{ flexShrink: 0, fontWeight: 500 }}>
          {linkLabel ?? "Open"} →
        </Link>
      ) : null}
    </Stack>
  );
}

/** Section heading between groups of panels. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Typography variant="overline" color="text.secondary" component="h2" sx={{ letterSpacing: 1, display: "block" }}>
      {children}
    </Typography>
  );
}

const TileRoot = styled(RouterLink)(({ theme }) => ({
  display: "block",
  textDecoration: "none",
  color: "inherit",
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(2, 2.25),
  minWidth: 0,
  height: "100%",
  boxSizing: "border-box",
  transition: "border-color 120ms ease, box-shadow 120ms ease",
  "&:hover": {
    borderColor: theme.palette.primary.main,
    boxShadow: `0 1px 4px ${theme.palette.action.hover}`,
  },
  "&:focus-visible": {
    outline: `2px solid ${theme.palette.primary.main}`,
    outlineOffset: 2,
  },
}));

/** A KPI tile: label, big number, one caption line. The whole tile links to the page with the detail. */
export function KpiTile({
  label,
  value,
  caption,
  to,
  loading,
  failed,
  blocked,
  tone,
}: {
  label: string;
  value: string;
  caption: ReactNode;
  to: string;
  loading: boolean;
  /** The source failed to load: show a dash, never a misleading 0. */
  failed?: boolean;
  /** Data can't exist yet (e.g. Google not connected): show a dash and this note instead of 0. */
  blocked?: string;
  tone?: "warning" | "default";
}) {
  const unavailable = failed || Boolean(blocked);
  const busy = loading && !unavailable;
  const shown = unavailable ? "—" : value;
  const note = failed ? "Couldn't load" : blocked ? blocked : caption;
  const warn = tone === "warning" && !unavailable;
  return (
    <TileRoot to={to} aria-label={`${label}: ${busy ? "loading" : failed ? "could not load" : value}`}>
      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }} noWrap>
        {label}
      </Typography>
      {busy ? (
        <Skeleton variant="text" width="50%" sx={{ fontSize: "2rem" }} />
      ) : (
        <Typography
          variant="h4"
          component="p"
          sx={{
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            lineHeight: 1.25,
            mt: 0.5,
            color: warn ? "warning.dark" : "text.primary",
          }}
        >
          {shown}
        </Typography>
      )}
      <Typography
        variant="caption"
        color={failed ? "error" : "text.secondary"}
        component="div"
        sx={{ mt: 0.5, minHeight: 20 }}
      >
        {busy ? <Skeleton variant="text" width="70%" /> : note}
      </Typography>
    </TileRoot>
  );
}

const stateColors: Record<ServiceState | Severity, string> = {
  running: "#257de0",
  ok: "#008a17",
  warning: "#d28e05",
  error: "#d32f2f",
  off: "#9e9e9e",
  critical: "#d32f2f",
  info: "#257de0",
};

/** Status dot + text; color never carries the meaning alone. */
export function StatusBadge({ state, label }: { state: ServiceState; label: string }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
      <Box
        component="span"
        aria-hidden
        sx={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          flexShrink: 0,
          backgroundColor: stateColors[state],
          boxShadow: state === "running" ? `0 0 0 3px ${stateColors.running}33` : "none",
        }}
      />
      <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
        {label}
      </Typography>
    </Stack>
  );
}

export function SeverityIcon({ severity }: { severity: Severity }) {
  const color = stateColors[severity];
  if (severity === "info") {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden focusable="false">
        <circle cx="10" cy="10" r="8.25" fill="none" stroke={color} strokeWidth="1.5" />
        <rect x="9.25" y="8.5" width="1.5" height="6" rx="0.75" fill={color} />
        <circle cx="10" cy="6" r="1" fill={color} />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden focusable="false">
      <path d="M10 2.2 18.4 17H1.6Z" fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="9.25" y="7.5" width="1.5" height="5.25" rx="0.75" fill={color} />
      <circle cx="10" cy="14.5" r="1" fill={color} />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden focusable="false">
      <circle cx="10" cy="10" r="8.25" fill="none" stroke={stateColors.ok} strokeWidth="1.5" />
      <path d="m6.2 10.3 2.5 2.5 5.1-5.3" fill="none" stroke={stateColors.ok} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SectionError({ message }: { message: string }) {
  return (
    <Alert severity="error" variant="outlined" sx={{ py: 0 }}>
      {message}
    </Alert>
  );
}

export function LinesSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <Stack spacing={1}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} variant="rounded" height={28} />
      ))}
    </Stack>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
      {children}
    </Typography>
  );
}
