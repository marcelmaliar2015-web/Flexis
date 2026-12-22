import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { useTheme } from "@mui/material/styles";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { transition } from "@/ui/motion";
import { typeScale } from "@/ui/theme/tokens";
import { useCountUp } from "@/ui/page/useCountUp";

type StatTileProps = {
  label: string;
  value: number;
  /** Format the (animated) number, e.g. (n) => `${Math.round(n)}%`. Defaults to rounded with separators. */
  format?: (value: number) => string;
  icon?: ReactNode;
  /** Delta vs. the previous period; "positive" decides the color, not the direction. */
  delta?: { value: string; direction: "up" | "down" | "flat"; positive?: boolean; label?: string };
  /** Short helper under the number. */
  hint?: ReactNode;
  loading?: boolean;
  /** Visual accent for the icon well. */
  tone?: "primary" | "violet" | "sky" | "amber" | "green";
};

const toneColors: Record<NonNullable<StatTileProps["tone"]>, { light: [string, string]; dark: [string, string] }> = {
  primary: { light: ["#eef0ff", "#4f46e5"], dark: ["rgba(129,140,248,.16)", "#a5b4fc"] },
  violet: { light: ["#f4effe", "#7c3aed"], dark: ["rgba(167,139,250,.16)", "#c4b5fd"] },
  sky: { light: ["#e9f6fd", "#0284c7"], dark: ["rgba(56,189,248,.14)", "#7dd3fc"] },
  amber: { light: ["#fdf4e6", "#d97706"], dark: ["rgba(251,191,36,.14)", "#fcd34d"] },
  green: { light: ["#eaf7ee", "#16a34a"], dark: ["rgba(74,222,128,.14)", "#86efac"] },
};

const defaultFormat = (value: number) => Math.round(value).toLocaleString();

/** KPI tile: number counts up from the previous value (tabular figures), delta fades in after. */
export function StatTile({ label, value, format = defaultFormat, icon, delta, hint, loading = false, tone = "primary" }: StatTileProps) {
  const theme = useTheme();
  const mode = theme.palette.mode;
  const animated = useCountUp(loading ? 0 : value);
  const [wellBg, wellFg] = toneColors[tone][mode];
  const deltaColor =
    delta?.direction === "flat" || delta?.positive === undefined ? theme.palette.text.secondary : delta.positive ? theme.palette.success.main : theme.palette.error.main;
  const DeltaIcon = delta?.direction === "up" ? ArrowUpRight : delta?.direction === "down" ? ArrowDownRight : Minus;

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: "12px",
        p: "16px 18px",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 550, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {label}
        </Box>
        {icon ? (
          <Box sx={{ width: 28, height: 28, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: wellBg, color: wellFg, flexShrink: 0 }}>{icon}</Box>
        ) : null}
      </Box>
      {loading ? (
        <Skeleton variant="rounded" width="55%" height={32} />
      ) : (
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
          <Box component="span" sx={{ ...typeScale.kpi, color: "text.primary" }} aria-label={format(value)}>
            <span aria-hidden>{format(animated)}</span>
          </Box>
          {delta ? (
            <motion.span
              key={`${delta.value}-${delta.direction}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { ...transition.base, delay: 0.42 } }}
              style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 12.5, fontWeight: 650, color: deltaColor, fontVariantNumeric: "tabular-nums" }}
            >
              <DeltaIcon size={14} strokeWidth={2.4} aria-hidden />
              {delta.value}
              {delta.label ? <span style={{ color: theme.palette.text.secondary, fontWeight: 500, marginLeft: 4 }}>{delta.label}</span> : null}
            </motion.span>
          ) : null}
        </Box>
      )}
      {hint ? <Box sx={{ fontSize: 12.5, color: "text.secondary", mt: "-4px" }}>{hint}</Box> : null}
    </Box>
  );
}
