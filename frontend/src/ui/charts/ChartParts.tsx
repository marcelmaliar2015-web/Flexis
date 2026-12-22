import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { shadows } from "@/ui/theme/tokens";

/** Width of an element, tracked with a ResizeObserver (charts draw at real pixel size, text stays crisp). */
export function useMeasuredWidth(initial = 720) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** Clean y-axis maximum (1, 2, 2.5, 5 × 10ⁿ) so ticks are round numbers. */
export function niceMax(value: number, ticks = 4): number {
  if (value <= 0) return ticks;
  const raw = value / ticks;
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / exp;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
  return step * ticks;
}

/** Compact tick text: 950 · 1,200 · 12K · 1.2M. */
export function compactTick(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${+(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 10_000) return `${+(value / 1_000).toFixed(1)}K`;
  return Math.round(value * 100) / 100 === Math.round(value) ? Math.round(value).toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

/** SVG path for a bar with a 4 px rounded data end and a square baseline end. */
export function barPath(x: number, y: number, width: number, height: number, radius = 4): string {
  if (height <= 0 || width <= 0) return "";
  const r = Math.min(radius, height, width / 2);
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

/** Same, for a horizontal bar whose data end is on the right. */
export function hBarPath(x: number, y: number, width: number, height: number, radius = 4): string {
  if (height <= 0 || width <= 0) return "";
  const r = Math.min(radius, width, height / 2);
  return `M${x},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height - r}Q${x + width},${y + height} ${x + width - r},${y + height}H${x}Z`;
}

export type LegendItem = { key: string; label: string; color: string; value?: ReactNode };

/** Legend for ≥ 2 series: swatch + label in text color (never the series color), optional total. */
export function ChartLegend({ items, sx }: { items: LegendItem[]; sx?: object }) {
  return (
    <Box component="ul" aria-label="Legend" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 2.5, rowGap: 0.75, ...sx }}>
      {items.map((item) => (
        <Box component="li" key={item.key} sx={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: 12.5, color: "text.secondary", lineHeight: "18px" }}>
          <Box component="span" aria-hidden sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: item.color, flexShrink: 0 }} />
          <span>{item.label}</span>
          {item.value !== undefined ? (
            <Box component="span" sx={{ color: "text.primary", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
              {item.value}
            </Box>
          ) : null}
        </Box>
      ))}
    </Box>
  );
}

/** Floating tooltip card positioned in a chart's coordinate box (percent from left). Follows without easing. */
export function ChartTooltip({
  leftPercent,
  flip,
  title,
  rows,
  top = 8,
}: {
  leftPercent: number;
  flip: boolean;
  title: ReactNode;
  rows: { key: string; label: ReactNode; value: ReactNode; color?: string; strong?: boolean }[];
  top?: number;
}) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <Box
      role="presentation"
      sx={{
        position: "absolute",
        top,
        left: `${leftPercent}%`,
        transform: flip ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
        pointerEvents: "none",
        bgcolor: "background.paper",
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: "10px",
        boxShadow: dark ? shadows.menuDark : shadows.menu,
        px: 1.5,
        py: 1.125,
        minWidth: 156,
        zIndex: 2,
      }}
    >
      <Box sx={{ fontSize: 12, fontWeight: 650, color: "text.primary", mb: rows.length ? 0.75 : 0, whiteSpace: "nowrap" }}>{title}</Box>
      {rows.map((row) => (
        <Box key={row.key} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, fontSize: 12, lineHeight: "20px" }}>
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: "7px", color: "text.secondary", whiteSpace: "nowrap" }}>
            {row.color ? <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: row.color }} /> : null}
            {row.label}
          </Box>
          <Box sx={{ fontWeight: row.strong ? 700 : 600, color: "text.primary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{row.value}</Box>
        </Box>
      ))}
    </Box>
  );
}

/** Quiet empty message inside a chart frame. */
export function ChartEmpty({ children, height = 200 }: { children: ReactNode; height?: number }) {
  return (
    <Box sx={{ height, display: "grid", placeItems: "center", textAlign: "center", px: 2, borderRadius: "10px", border: "1px dashed", borderColor: "divider" }}>
      <Box sx={{ fontSize: 13, color: "text.secondary", maxWidth: 360 }}>{children}</Box>
    </Box>
  );
}
