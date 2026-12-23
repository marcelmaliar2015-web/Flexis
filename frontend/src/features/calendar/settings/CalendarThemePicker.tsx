import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha, useTheme } from "@mui/material/styles";
import { Check } from "lucide-react";
import { motion } from "motion/react";
import type { CalendarTheme } from "@/shared/types/calendar";
import type { EventState } from "@/features/calendar/calendarModel";
import { accentColor, calendarThemeIds, calendarThemes, colorsFrom, hatch, solidColor } from "@/features/calendar/palette";
import { modeTokens, type ColorMode } from "@/ui/theme/tokens";
import { cssTransition, transition, useMotionSafe } from "@/ui/motion";

const sample: { state: EventState; time: string; company: string }[] = [
  { state: "upcoming", time: "9:30", company: "Northwind" },
  { state: "needs-outcome", time: "11:00", company: "Contoso" },
  { state: "finished", time: "2:15", company: "Globex" },
  { state: "tentative", time: "4:00", company: "Initech" },
];

/** Theme cards with a live mini preview of event chips in light and dark. */
export function CalendarThemePicker({ value, onChange, disabled }: { value: CalendarTheme; onChange: (theme: CalendarTheme) => void; disabled?: boolean }) {
  const theme = useTheme();
  const { reduced } = useMotionSafe();
  return (
    <Box role="radiogroup" aria-label="Calendar theme" sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(3, minmax(0, 1fr))" } }}>
      {calendarThemeIds.map((id) => {
        const definition = calendarThemes[id];
        const selected = id === value;
        const accent = accentColor(id, theme.palette.mode);
        return (
          <ButtonBase
            key={id}
            role="radio"
            aria-checked={selected}
            aria-label={`${definition.label} theme`}
            disabled={disabled}
            onClick={() => onChange(id)}
            sx={{
              position: "relative",
              display: "block",
              textAlign: "left",
              borderRadius: "14px",
              p: 1.25,
              border: `1.5px solid ${selected ? accent : theme.palette.divider}`,
              bgcolor: selected ? alpha(accent, theme.palette.mode === "dark" ? 0.1 : 0.05) : "background.paper",
              boxShadow: selected ? `0 8px 24px -14px ${alpha(accent, 0.8)}` : "none",
              transition: cssTransition("base", "border-color", "background-color", "box-shadow", "transform"),
              "&:hover": { transform: reduced ? "none" : "translateY(-2px)", borderColor: selected ? accent : theme.palette.surface.strongDivider },
              "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
            }}
          >
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", borderRadius: "10px", overflow: "hidden", border: `1px solid ${theme.palette.divider}` }}>
              <PreviewPane themeId={id} mode="light" />
              <PreviewPane themeId={id} mode="dark" />
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1.25, px: 0.5 }}>
              <Box sx={{ display: "flex" }}>
                {definition.categorical.slice(0, 5).map((color, index) => (
                  <Box key={color} sx={{ width: 14, height: 14, borderRadius: "50%", bgcolor: color, border: `2px solid ${theme.palette.background.paper}`, ml: index === 0 ? 0 : "-5px" }} />
                ))}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ fontSize: 13.5, fontWeight: 700 }}>{definition.label}</Box>
                <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{definition.description}</Box>
              </Box>
              {selected ? (
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1, transition: reduced ? transition.reduced : transition.layout }} style={{ display: "inline-flex" }}>
                  <Box sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: accent, color: "#fff" }}>
                    <Check size={14} strokeWidth={3} />
                  </Box>
                </motion.span>
              ) : null}
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function PreviewPane({ themeId, mode }: { themeId: CalendarTheme; mode: ColorMode }) {
  const tokens = modeTokens[mode];
  const definition = calendarThemes[themeId];
  const accent = accentColor(themeId, mode);
  return (
    <Box aria-hidden sx={{ bgcolor: tokens.paper, p: "8px", display: "grid", gap: "4px", color: tokens.text }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: "5px", mb: "2px" }}>
        <Box sx={{ width: 16, height: 16, borderRadius: "50%", bgcolor: accent, color: "#fff", fontSize: 9, fontWeight: 800, display: "grid", placeItems: "center" }}>23</Box>
        <Box sx={{ flex: 1, height: 2, borderRadius: 1, bgcolor: accent, opacity: 0.9 }} />
      </Box>
      {sample.map((item) => {
        const solid = solidColor(definition.status[item.state], themeId, mode);
        const colors = colorsFrom(solid, mode);
        const tentative = item.state === "tentative";
        return (
          <Box
            key={item.state}
            sx={{
              position: "relative",
              display: "flex",
              gap: "4px",
              alignItems: "center",
              height: 17,
              pl: "6px",
              pr: "4px",
              borderRadius: "4px",
              fontSize: 9.5,
              lineHeight: "15px",
              overflow: "hidden",
              whiteSpace: "nowrap",
              bgcolor: tentative ? "transparent" : colors.bg,
              backgroundImage: tentative ? hatch(solid, mode) : undefined,
              border: `1px ${tentative ? "dashed" : "solid"} ${colors.border}`,
              "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 2.5, bgcolor: solid },
            }}
          >
            <Box component="span" sx={{ color: tokens.textSecondary, fontWeight: 600 }}>
              {item.time}
            </Box>
            <Box component="span" sx={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis" }}>
              {item.company}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
