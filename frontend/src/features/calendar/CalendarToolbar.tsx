import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import OutlinedInput from "@mui/material/OutlinedInput";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ChevronLeft, ChevronRight, Download, FileText, ListFilter, PanelRightClose, PanelRightOpen, Plus, Search, Settings2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import type { CalendarView } from "@/shared/types/calendar";
import { calendarViews } from "@/shared/types/calendar";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { eventStateLabels, eventStates, type EventState } from "@/features/calendar/calendarModel";
import { Dot } from "@/features/calendar/EventVisuals";
import { activityColors } from "@/features/calendar/ActivityVisuals";
import type { ActivityLayers } from "@/features/calendar/useCalendarActivity";

export type ActivityControls = { layers: ActivityLayers; available: ActivityLayers; onToggle: (kind: keyof ActivityLayers) => void };

const activityMeta: { kind: keyof ActivityLayers; label: string; icon: typeof Download; locked: string }[] = [
  { kind: "jobFetches", label: "Job fetches", icon: Download, locked: "Needs access to Automation › Sources" },
  { kind: "resumes", label: "Resumes", icon: FileText, locked: "Needs access to Job Application › Resume" },
];
import { calendarThemes, solidColor } from "@/features/calendar/palette";
import { viewLabels } from "@/features/calendar/viewRange";
import { SegmentedControl } from "@/ui/page";
import { cssTransition, transition } from "@/ui/motion";

type ToolbarProps = {
  title: string;
  direction: number;
  view: CalendarView;
  isTodayInRange: boolean;
  search: string;
  onSearch: (value: string) => void;
  onToday: () => void;
  onStep: (direction: 1 | -1) => void;
  onView: (view: CalendarView) => void;
  onAdd: (() => void) | null;
  panelOpen: boolean;
  onTogglePanel: () => void;
};

export const CalendarToolbar = forwardRef<HTMLInputElement, ToolbarProps & { filters: ReactNode }>(function CalendarToolbar(
  { title, direction, view, isTodayInRange, search, onSearch, onToday, onStep, onView, onAdd, panelOpen, onTogglePanel, filters },
  searchRef,
) {
  const { reduced } = useCalendar();
  const offset = reduced ? 0 : direction === 0 ? 0 : direction * 14;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", px: { xs: 1.5, md: 2 }, py: 1.5 }}>
      <Tooltip title="Today (T)">
        <span>
          <Button variant="outlined" size="small" onClick={onToday} disabled={isTodayInRange} sx={{ minWidth: 64 }}>
            Today
          </Button>
        </span>
      </Tooltip>
      <Box sx={{ display: "flex" }}>
        <Tooltip title="Previous (←)">
          <IconButton size="small" aria-label="Previous" onClick={() => onStep(-1)}>
            <ChevronLeft size={18} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Next (→)">
          <IconButton size="small" aria-label="Next" onClick={() => onStep(1)}>
            <ChevronRight size={18} />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ position: "relative", overflow: "hidden", minWidth: { xs: 160, sm: 240 }, flex: { xs: "1 1 160px", lg: "0 1 auto" }, height: 30 }} aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout" custom={offset}>
          <motion.h2
            key={title}
            custom={offset}
            initial={{ opacity: 0, x: offset * 1.2, filter: reduced ? "none" : "blur(2px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)", transition: reduced ? transition.reduced : transition.emphasized }}
            exit={{ opacity: 0, x: -offset, transition: transition.exitFast }}
            style={{ margin: 0, fontSize: 19, lineHeight: "30px", fontWeight: 750, letterSpacing: "-0.2px", whiteSpace: "nowrap" }}
          >
            {title}
          </motion.h2>
        </AnimatePresence>
      </Box>
      <Box sx={{ flex: 1 }} />
      <OutlinedInput
        inputRef={searchRef}
        size="small"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onSearch("");
            (event.target as HTMLInputElement).blur();
          }
        }}
        placeholder="Search interviews"
        inputProps={{ "aria-label": "Search interviews (press / to focus)" }}
        startAdornment={
          <InputAdornment position="start">
            <Search size={15} />
          </InputAdornment>
        }
        endAdornment={
          search ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label="Clear search" onClick={() => onSearch("")} edge="end">
                <X size={14} />
              </IconButton>
            </InputAdornment>
          ) : (
            <Box component="kbd" sx={{ fontSize: 11, fontFamily: "inherit", fontWeight: 650, color: "text.secondary", border: 1, borderColor: "divider", borderRadius: "5px", px: "5px", lineHeight: "16px" }}>
              /
            </Box>
          )
        }
        sx={{ width: { xs: "100%", sm: 220 }, order: { xs: 10, sm: 0 }, height: 32, fontSize: 13.5 }}
      />
      {filters}
      <SegmentedControl<CalendarView>
        aria-label="Calendar view"
        value={view}
        onChange={onView}
        options={calendarViews.map((value) => ({ value, label: viewLabels[value] }))}
      />
      {onAdd ? (
        <Button size="small" variant="contained" startIcon={<Plus size={15} />} onClick={onAdd} sx={{ display: { xs: "none", md: "inline-flex" } }}>
          Interview
        </Button>
      ) : null}
      <Tooltip title="Customize calendar">
        <IconButton size="small" component={RouterLink} to="/settings?tab=calendar" aria-label="Calendar settings">
          <Settings2 size={18} />
        </IconButton>
      </Tooltip>
      <Tooltip title={panelOpen ? "Hide side panel" : "Show side panel"}>
        <IconButton size="small" aria-label={panelOpen ? "Hide side panel" : "Show side panel"} aria-pressed={panelOpen} onClick={onTogglePanel} sx={{ display: { xs: "none", lg: "inline-flex" } }}>
          {panelOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
        </IconButton>
      </Tooltip>
    </Box>
  );
});

type FilterProps = {
  states: Set<EventState>;
  profiles: Set<string> | null;
  allProfiles: { id: string; title: string }[];
  changed: boolean;
  activity: ActivityControls;
  onStates: (next: Set<EventState>) => void;
  onProfiles: (next: Set<string> | null) => void;
  onReset: () => void;
};

/** Filter button + popover (statuses, profiles). */
export function CalendarFilters({ states, profiles, allProfiles, changed, activity, onStates, onProfiles, onReset }: FilterProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { settings, mode } = useCalendar();
  const palette = calendarThemes[settings.theme] ?? calendarThemes.aurora;

  const toggleState = (state: EventState) => {
    const next = new Set(states);
    if (next.has(state)) next.delete(state);
    else next.add(state);
    onStates(next);
  };
  const toggleProfile = (id: string) => {
    const next = new Set(profiles ?? allProfiles.map((profile) => profile.id));
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onProfiles(next.size === allProfiles.length ? null : next);
  };

  return (
    <>
      <Tooltip title="Filter">
        <IconButton size="small" aria-label="Filter interviews" aria-haspopup="dialog" onClick={(event) => setAnchor(event.currentTarget)}>
          <Badge variant="dot" color="primary" invisible={!changed}>
            <ListFilter size={18} />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 280, p: 2, mt: 0.75, borderRadius: "12px" }, role: "dialog", "aria-label": "Filters" } as object }}
      >
        <Typography variant="overline" component="div" sx={{ color: "text.secondary" }}>
          Status
        </Typography>
        <Box sx={{ display: "grid" }}>
          {eventStates.map((state) => (
            <FormControlLabel
              key={state}
              sx={{ mr: 0 }}
              control={<Checkbox size="small" checked={states.has(state)} onChange={() => toggleState(state)} />}
              label={
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 13.5 }}>
                  <Dot color={solidColor(palette.status[state], settings.theme, mode)} />
                  {state === "tentative" ? "Mail suggestions" : eventStateLabels[state]}
                </Box>
              }
            />
          ))}
        </Box>
        <Typography variant="overline" component="div" sx={{ color: "text.secondary", mt: 1.5 }}>
          Activity
        </Typography>
        <Box sx={{ display: "grid" }}>
          {activityMeta.map(({ kind, label, icon: Icon, locked }) => {
            const allowed = activity.available[kind];
            return (
              <Tooltip key={kind} title={allowed ? "" : locked} placement="left">
                <FormControlLabel
                  sx={{ mr: 0 }}
                  disabled={!allowed}
                  control={<Checkbox size="small" checked={allowed && activity.layers[kind]} onChange={() => activity.onToggle(kind)} />}
                  label={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 13.5 }}>
                      <Box component="span" sx={{ display: "inline-flex", color: activityColors(mode)[kind === "jobFetches" ? "fetch" : "resume"] }}>
                        <Icon size={14} aria-hidden />
                      </Box>
                      {label}
                    </Box>
                  }
                />
              </Tooltip>
            );
          })}
        </Box>
        {allProfiles.length > 1 ? (
          <>
            <Typography variant="overline" component="div" sx={{ color: "text.secondary", mt: 1.5 }}>
              Profiles
            </Typography>
            <Box sx={{ display: "grid", maxHeight: 200, overflowY: "auto" }}>
              {allProfiles.map((profile) => (
                <FormControlLabel
                  key={profile.id}
                  sx={{ mr: 0 }}
                  control={<Checkbox size="small" checked={profiles === null || profiles.has(profile.id)} onChange={() => toggleProfile(profile.id)} />}
                  label={<Box sx={{ fontSize: 13.5 }}>{profile.title}</Box>}
                />
              ))}
            </Box>
          </>
        ) : null}
        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1.5 }}>
          <Button size="small" variant="text" onClick={onReset} disabled={!changed}>
            Reset to my settings
          </Button>
        </Box>
      </Popover>
    </>
  );
}

/** Quick legend: one toggle per status (doubles as a quick filter). */
export function CalendarLegend({ states, counts, activity, onToggle }: { states: Set<EventState>; counts: Record<EventState, number>; activity: ActivityControls; onToggle: (state: EventState) => void }) {
  const theme = useTheme();
  const { settings, mode } = useCalendar();
  const palette = calendarThemes[settings.theme] ?? calendarThemes.aurora;
  return (
    <Box role="group" aria-label="Legend and quick filters" sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, px: { xs: 1.5, md: 2 }, pb: 1.5 }}>
      {eventStates.map((state) => {
        const on = states.has(state);
        const color = solidColor(palette.status[state], settings.theme, mode);
        return (
          <ButtonBase
            key={state}
            aria-pressed={on}
            onClick={() => onToggle(state)}
            sx={{
              gap: 0.75,
              height: 26,
              px: 1.25,
              borderRadius: "13px",
              fontSize: 12,
              fontWeight: 600,
              color: on ? "text.primary" : "text.secondary",
              border: `1px ${state === "tentative" ? "dashed" : "solid"} ${on ? alpha(color, 0.45) : theme.palette.divider}`,
              bgcolor: on ? alpha(color, mode === "dark" ? 0.14 : 0.08) : "transparent",
              opacity: on ? 1 : 0.65,
              transition: cssTransition("fast", "background-color", "border-color", "opacity"),
              "&:hover": { opacity: 1 },
              "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
            }}
          >
            <Dot color={color} />
            {state === "tentative" ? "Suggested" : eventStateLabels[state]}
            <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", color: "text.secondary", fontWeight: 650 }}>
              {counts[state]}
            </Box>
          </ButtonBase>
        );
      })}
      <Box aria-hidden sx={{ width: "1px", alignSelf: "stretch", my: "4px", mx: 0.5, bgcolor: theme.palette.divider }} />
      {activityMeta.map(({ kind, label, icon: Icon, locked }) => {
        const allowed = activity.available[kind];
        const on = allowed && activity.layers[kind];
        const color = activityColors(mode)[kind === "jobFetches" ? "fetch" : "resume"];
        return (
          <Tooltip key={kind} title={allowed ? (on ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()} as a quiet summary`) : locked}>
            <span>
              <ButtonBase
                aria-pressed={on}
                disabled={!allowed}
                onClick={() => activity.onToggle(kind)}
                sx={{
                  gap: 0.75,
                  height: 26,
                  px: 1.25,
                  borderRadius: "13px",
                  fontSize: 12,
                  fontWeight: 600,
                  color: on ? "text.primary" : "text.secondary",
                  border: `1px dotted ${on ? alpha(color, 0.6) : theme.palette.divider}`,
                  bgcolor: on ? alpha(color, mode === "dark" ? 0.12 : 0.07) : "transparent",
                  opacity: allowed ? (on ? 1 : 0.65) : 0.4,
                  transition: cssTransition("fast", "background-color", "border-color", "opacity"),
                  "&:hover": { opacity: allowed ? 1 : 0.4 },
                  "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
                }}
              >
                <Box component="span" sx={{ display: "inline-flex", color }}>
                  <Icon size={13} aria-hidden />
                </Box>
                {label}
              </ButtonBase>
            </span>
          </Tooltip>
        );
      })}
      {settings.colorBy !== "status" ? (
        <Box sx={{ alignSelf: "center", fontSize: 12, color: "text.secondary", ml: 0.5 }}>Blocks colored by {settings.colorBy}</Box>
      ) : null}
    </Box>
  );
}
