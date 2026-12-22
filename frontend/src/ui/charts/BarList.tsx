import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { ChartEmpty } from "@/ui/charts/ChartParts";
import { useChartColors } from "@/ui/charts/palette";
import { duration, easing, staggerDelay } from "@/ui/motion";

export type BarListItem = { key: string; label: ReactNode; value: number; caption?: string; color?: string };

/**
 * Ranked horizontal bars: label, value (right-aligned, tabular) and share of the total, a thin 6 px bar under each
 * row. Bars grow from the left once (slow, ≤ 8 staggered); reduced motion shows them at once.
 */
export function BarList({
  items,
  format = (value: number) => value.toLocaleString(),
  showShare = true,
  empty = "Nothing to show.",
  color,
}: {
  items: BarListItem[];
  format?: (value: number) => string;
  showShare?: boolean;
  empty?: string;
  /** Default bar color (first categorical slot when omitted). */
  color?: string;
}) {
  const colors = useChartColors();
  const reduced = useReducedMotion() ?? false;
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(...items.map((item) => item.value), 1);
  if (items.length === 0 || total === 0) {
    return <ChartEmpty height={120}>{empty}</ChartEmpty>;
  }
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5 }}>
      {items.map((item, index) => {
        const share = Math.round((item.value / total) * 100);
        const row = (
          <Box component="li" key={item.key} aria-label={`${typeof item.label === "string" ? item.label : ""} ${format(item.value)}${showShare ? `, ${share}%` : ""}`}>
            <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1.5 }}>
              <Box sx={{ fontSize: 13, color: "text.primary", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</Box>
              <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                <Box component="span" sx={{ fontSize: 13, fontWeight: 650, color: "text.primary" }}>
                  {format(item.value)}
                </Box>
                {showShare ? (
                  <Box component="span" sx={{ fontSize: 12, color: "text.secondary", minWidth: 34, textAlign: "right" }}>
                    {share}%
                  </Box>
                ) : null}
              </Box>
            </Box>
            <Box sx={{ mt: 0.75, height: 6, borderRadius: 99, bgcolor: colors.chrome.track, overflow: "hidden" }}>
              <motion.div
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: duration.slow / 1000, ease: easing.emphasized, delay: staggerDelay(index) }}
                style={{
                  height: "100%",
                  width: `${Math.max((item.value / max) * 100, item.value > 0 ? 1.5 : 0)}%`,
                  borderRadius: 99,
                  background: item.color ?? color ?? colors.slot(0),
                  transformOrigin: "0 50%",
                }}
              />
            </Box>
          </Box>
        );
        return item.caption ? (
          <Tooltip key={item.key} title={item.caption} placement="top-start">
            {row}
          </Tooltip>
        ) : (
          row
        );
      })}
    </Box>
  );
}

export type SegmentItem = { key: string; label: string; value: number; color: string };

/** One horizontal segmented bar (part-to-whole) with 2 px surface gaps and a tooltip per segment. */
export function SegmentBar({ items, height = 12, format = (value: number) => value.toLocaleString() }: { items: SegmentItem[]; height?: number; format?: (value: number) => string }) {
  const reduced = useReducedMotion() ?? false;
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const visible = items.filter((item) => item.value > 0);
  return (
    <Box role="img" aria-label={items.map((item) => `${item.label} ${format(item.value)}`).join(", ")} sx={{ display: "flex", gap: "2px", height, borderRadius: 99, overflow: "hidden" }}>
      {visible.map((item, index) => (
        <Tooltip key={item.key} title={`${item.label}: ${format(item.value)} (${total > 0 ? Math.round((item.value / total) * 100) : 0}%)`}>
          <motion.div
            initial={reduced ? false : { opacity: 0, scaleX: 0.6 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: duration.slow / 1000, ease: easing.emphasized, delay: staggerDelay(index) }}
            style={{ flexGrow: item.value, flexBasis: 0, minWidth: 4, background: item.color, transformOrigin: "0 50%" }}
          />
        </Tooltip>
      ))}
    </Box>
  );
}
