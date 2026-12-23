import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { Activity, CalendarDays, LayoutGrid, Palette, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { calendarSettingsQueryKey, getCalendarSettings, saveCalendarSettings, withCalendarDefaults } from "@/shared/api/calendar";
import { userFacingError } from "@/shared/api/errors";
import { defaultCalendarSettings, calendarViews, type CalendarSettings } from "@/shared/types/calendar";
import { browserTimeZoneId, formatTimeZoneLabel } from "@/shared/time/timeZones";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { formatHour, formatMinute } from "@/features/calendar/dateMath";
import { accentColor } from "@/features/calendar/palette";
import { viewLabels } from "@/features/calendar/viewRange";
import { CalendarThemePicker } from "@/features/calendar/settings/CalendarThemePicker";
import { useActivityAccess } from "@/features/calendar/useCalendarActivity";
import { CardSkeleton, SaveBar, SectionCard, SegmentedControl, SettingRow, SettingRows } from "@/ui/page";
import { cssTransition } from "@/ui/motion";

const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const durations = [15, 30, 45, 60, 75, 90, 120, 180, 240];
const soonOptions = [0, 10, 15, 30, 60, 120, 240];

function validate(form: CalendarSettings): string | null {
  if (form.dayEndHour <= form.dayStartHour) return "The visible day must end after it starts.";
  if (form.workEndHour <= form.workStartHour) return "Working hours must end after they start.";
  if (form.workingDays.length === 0) return "Pick at least one working day.";
  return null;
}

/** Settings → Calendar: per-user view, grid, appearance and content options. */
export function CalendarSettingsTab() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const appZone = useTimeZone();
  const deviceZone = browserTimeZoneId();
  const access = useActivityAccess();
  const query = useQuery({ queryKey: calendarSettingsQueryKey, queryFn: getCalendarSettings, retry: 1 });
  const baseline = useMemo(() => withCalendarDefaults(query.data), [query.data]);
  const [form, setForm] = useState<CalendarSettings>(baseline);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [shake, setShake] = useState(0);
  useEffect(() => setForm(baseline), [baseline]);

  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const invalid = validate(form);
  const set = <K extends keyof CalendarSettings>(key: K, value: CalendarSettings[K]) => {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = useMutation({
    mutationFn: () => saveCalendarSettings({ ...form, workingDays: [...form.workingDays].sort((a, b) => a - b) }),
    onSuccess: (result) => {
      const next = withCalendarDefaults(result);
      queryClient.setQueryData(calendarSettingsQueryKey, next);
      setForm(next);
      setError(null);
      setSaved(true);
    },
    onError: (e) => {
      setSaved(false);
      setError(userFacingError(e) ?? "Couldn't save the calendar settings.");
    },
  });

  function submit() {
    if (invalid) {
      setShake((value) => value + 1);
      setError(invalid);
      return;
    }
    save.mutate();
  }

  if (query.isPending) {
    return (
      <Box sx={{ display: "grid", gap: 2 }}>
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
        <CardSkeleton lines={6} />
      </Box>
    );
  }

  const accent = accentColor(form.theme, theme.palette.mode);
  const hourSelect = (value: number, onChange: (hour: number) => void, from: number, to: number, label: string) => (
    <Select size="small" value={value} onChange={(event) => onChange(Number(event.target.value))} inputProps={{ "aria-label": label }} sx={{ minWidth: 112 }} MenuProps={{ slotProps: { paper: { sx: { maxHeight: 320 } } } }}>
      {Array.from({ length: to - from + 1 }, (_, index) => from + index).map((hour) => (
        <MenuItem key={hour} value={hour}>
          {hour === 24 ? (form.timeFormat === "24h" ? "24:00" : "Midnight") : formatHour(hour, form.timeFormat)}
        </MenuItem>
      ))}
    </Select>
  );
  const orderedDays = Array.from({ length: 7 }, (_, index) => (form.weekStartsOn + index) % 7);

  return (
    <Box component="form" noValidate onSubmit={(event) => (event.preventDefault(), submit())} sx={{ display: "grid", gap: 2.5 }}>
      {query.isError ? (
        <Alert severity="warning">Couldn&apos;t load your saved calendar settings, so the defaults are shown. {userFacingError(query.error) ?? ""}</Alert>
      ) : null}
      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {saved && !dirty ? (
        <Alert
          severity="success"
          onClose={() => setSaved(false)}
          action={
            <Button component={RouterLink} to="/calendar" color="inherit" size="small">
              Open calendar
            </Button>
          }
        >
          Calendar settings saved.
        </Alert>
      ) : null}

      <SectionCard
        icon={<CalendarDays size={18} />}
        title="View"
        description="How the calendar opens and reads dates and times."
        actions={
          <Button size="small" variant="text" startIcon={<RotateCcw size={14} />} onClick={() => setForm({ ...defaultCalendarSettings })} disabled={JSON.stringify(form) === JSON.stringify(defaultCalendarSettings)}>
            Reset to defaults
          </Button>
        }
      >
        <SettingRows>
          <SettingRow
            title="Default view"
            description="The view the Calendar opens in. Keys: M month, W week, X work week, D day, A agenda."
            control={
              <Select size="small" value={form.defaultView} onChange={(event) => set("defaultView", event.target.value as CalendarSettings["defaultView"])} inputProps={{ "aria-label": "Default view" }} sx={{ minWidth: 150 }}>
                {calendarViews.map((view) => (
                  <MenuItem key={view} value={view}>
                    {viewLabels[view]}
                  </MenuItem>
                ))}
              </Select>
            }
          />
          <SettingRow
            title="Week starts on"
            control={
              <SegmentedControl
                aria-label="Week starts on"
                value={String(form.weekStartsOn)}
                onChange={(value) => set("weekStartsOn", Number(value) as CalendarSettings["weekStartsOn"])}
                options={[
                  { value: "1", label: "Monday" },
                  { value: "0", label: "Sunday" },
                  { value: "6", label: "Saturday" },
                ]}
              />
            }
          />
          <SettingRow
            title="Time format"
            description={`Shown as ${formatMinute(14 * 60 + 30, form.timeFormat)}.`}
            control={
              <SegmentedControl
                aria-label="Time format"
                value={form.timeFormat}
                onChange={(value) => set("timeFormat", value)}
                options={[
                  { value: "12h", label: "12-hour" },
                  { value: "24h", label: "24-hour" },
                ]}
              />
            }
          />
          <SettingRow
            title="Time zone"
            description={
              form.timeZoneSource === "group"
                ? `Flexis time zone: ${formatTimeZoneLabel(appZone)} (yours from Account, else the group's).`
                : `This device: ${formatTimeZoneLabel(deviceZone)}. Handy when you travel.`
            }
            control={
              <SegmentedControl
                aria-label="Time zone"
                value={form.timeZoneSource}
                onChange={(value) => set("timeZoneSource", value)}
                options={[
                  { value: "group", label: "Flexis" },
                  { value: "device", label: "This device" },
                ]}
              />
            }
          />
          <SettingRow title="Week numbers" description="ISO week numbers in the month grid and week header." control={<Switch checked={form.showWeekNumbers} onChange={(event) => set("showWeekNumbers", event.target.checked)} slotProps={{ input: { "aria-label": "Show week numbers" } }} />} />
          <SettingRow
            title="Agenda range"
            description="How many days the Agenda view lists at a time."
            control={
              <SegmentedControl
                aria-label="Agenda range"
                value={String(form.agendaDays)}
                onChange={(value) => set("agendaDays", Number(value) as CalendarSettings["agendaDays"])}
                options={[7, 14, 30, 60].map((days) => ({ value: String(days), label: `${days} days` }))}
              />
            }
          />
        </SettingRows>
      </SectionCard>

      <SectionCard icon={<LayoutGrid size={18} />} title="Grid" description="Hours, working time and spacing in the week and day views.">
        <SettingRows>
          <SettingRow
            title="Visible hours"
            description="The grid grows on its own when an interview falls outside."
            control={
              <>
                {hourSelect(form.dayStartHour, (hour) => set("dayStartHour", hour), 0, 23, "Day starts")}
                <Box sx={{ color: "text.secondary" }}>to</Box>
                {hourSelect(form.dayEndHour, (hour) => set("dayEndHour", hour), 1, 24, "Day ends")}
              </>
            }
          />
          <SettingRow
            title="Working hours"
            description="Hours outside are shaded."
            control={
              <>
                {hourSelect(form.workStartHour, (hour) => set("workStartHour", hour), 0, 23, "Work starts")}
                <Box sx={{ color: "text.secondary" }}>to</Box>
                {hourSelect(form.workEndHour, (hour) => set("workEndHour", hour), 1, 24, "Work ends")}
              </>
            }
          >
            <HourRangeBar form={form} accent={accent} />
          </SettingRow>
          <SettingRow title="Working days" description="The Work week view shows these days; other days are shaded.">
            <Box role="group" aria-label="Working days" sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
              {orderedDays.map((day) => {
                const on = form.workingDays.includes(day);
                return (
                  <ButtonBase
                    key={day}
                    aria-pressed={on}
                    aria-label={weekdayNames[day]}
                    onClick={() => set("workingDays", on ? form.workingDays.filter((value) => value !== day) : [...form.workingDays, day])}
                    sx={{
                      width: 48,
                      height: 36,
                      borderRadius: "10px",
                      fontSize: 13,
                      fontWeight: 650,
                      color: on ? "#fff" : "text.secondary",
                      bgcolor: on ? accent : "transparent",
                      border: `1px solid ${on ? accent : theme.palette.divider}`,
                      boxShadow: on ? `0 4px 12px -6px ${alpha(accent, 0.8)}` : "none",
                      transition: cssTransition("fast", "background-color", "color", "border-color", "box-shadow"),
                      "&:hover": { borderColor: accent, color: on ? "#fff" : "text.primary" },
                      "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
                    }}
                  >
                    {weekdayNames[day].slice(0, 3)}
                  </ButtonBase>
                );
              })}
            </Box>
          </SettingRow>
          <SettingRow title="Show weekends" description="Saturday and Sunday in the Month and Week views." control={<Switch checked={form.showWeekends} onChange={(event) => set("showWeekends", event.target.checked)} slotProps={{ input: { "aria-label": "Show weekends" } }} />} />
          <SettingRow
            title="Density"
            description="Row height in the time grid and month cells."
            control={
              <SegmentedControl
                aria-label="Density"
                value={form.density}
                onChange={(value) => set("density", value)}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "comfortable", label: "Comfortable" },
                  { value: "spacious", label: "Spacious" },
                ]}
              />
            }
          />
        </SettingRows>
      </SectionCard>

      <SectionCard icon={<Palette size={18} />} title="Appearance" description="Event colors. Every theme reads well in light and dark mode.">
        <CalendarThemePicker value={form.theme} onChange={(value) => set("theme", value)} />
        <Box sx={{ mt: 2 }}>
          <SettingRows>
            <SettingRow
              title="Color events by"
              description={form.colorBy === "status" ? "Upcoming, needs outcome, finished and cancelled each get a color." : `Each ${form.colorBy} gets its own color; the status still shows as an icon.`}
              control={
                <SegmentedControl
                  aria-label="Color events by"
                  value={form.colorBy}
                  onChange={(value) => set("colorBy", value)}
                  options={[
                    { value: "status", label: "Status" },
                    { value: "profile", label: "Profile" },
                    { value: "company", label: "Company" },
                  ]}
                />
              }
            />
          </SettingRows>
        </Box>
      </SectionCard>

      <SectionCard icon={<SlidersHorizontal size={18} />} title="Content" description="What the calendar shows by default. The filter on the Calendar can change it for one visit.">
        <SettingRows>
          <SettingRow title="Mail suggestions" description="Interview times found in mail but not added yet, drawn as dashed, tentative blocks." control={<Switch checked={form.showSuggestions} onChange={(event) => set("showSuggestions", event.target.checked)} slotProps={{ input: { "aria-label": "Show mail suggestions" } }} />} />
          <SettingRow title="Finished interviews" control={<Switch checked={form.showFinished} onChange={(event) => set("showFinished", event.target.checked)} slotProps={{ input: { "aria-label": "Show finished interviews" } }} />} />
          <SettingRow title="Cancelled interviews" description="Shown dimmed and struck through." control={<Switch checked={form.showCancelled} onChange={(event) => set("showCancelled", event.target.checked)} slotProps={{ input: { "aria-label": "Show cancelled interviews" } }} />} />
          <SettingRow
            title="Default length"
            description="Used to draw interviews that have no length."
            control={
              <Select size="small" value={form.defaultDurationMinutes} onChange={(event) => set("defaultDurationMinutes", Number(event.target.value))} inputProps={{ "aria-label": "Default length" }} sx={{ minWidth: 130 }}>
                {(durations.includes(form.defaultDurationMinutes) ? durations : [...durations, form.defaultDurationMinutes].sort((a, b) => a - b)).map((minutes) => (
                  <MenuItem key={minutes} value={minutes}>
                    {minutes < 60 ? `${minutes} min` : minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`}
                  </MenuItem>
                ))}
              </Select>
            }
          />
          <SettingRow
            title="Starting soon"
            description="Interviews starting within this time glow, and show “Soon”. Interviews in progress show “Now”."
            control={
              <Select size="small" value={form.soonMinutes} onChange={(event) => set("soonMinutes", Number(event.target.value))} inputProps={{ "aria-label": "Starting soon highlight" }} sx={{ minWidth: 130 }}>
                {(soonOptions.includes(form.soonMinutes) ? soonOptions : [...soonOptions, form.soonMinutes].sort((a, b) => a - b)).map((minutes) => (
                  <MenuItem key={minutes} value={minutes}>
                    {minutes === 0 ? "Off" : minutes < 60 ? `${minutes} min before` : `${minutes / 60} h before`}
                  </MenuItem>
                ))}
              </Select>
            }
          />
        </SettingRows>
      </SectionCard>

      <SectionCard
        icon={<Activity size={18} />}
        title="Activity"
        description="Background work shown as a quiet summary, never as events: a line per day in Month, a thin hourly strip beside each day in Week and Day, and one collapsed row per day in Agenda. Click any of them for the details."
      >
        <SettingRows>
          <SettingRow
            title="Job fetches"
            description="Fetch runs and how many jobs they added; failed runs get a small warning dot."
            control={
              <Tooltip title={access.jobFetches ? "" : "Needs access to Automation › Sources"}>
                <span>
                  <Switch disabled={!access.jobFetches} checked={form.showJobFetches} onChange={(event) => set("showJobFetches", event.target.checked)} slotProps={{ input: { "aria-label": "Show job fetches" } }} />
                </span>
              </Tooltip>
            }
          />
          <SettingRow
            title="Resumes"
            description="Resumes generated, with the company and position; open each one from the list."
            control={
              <Tooltip title={access.resumes ? "" : "Needs access to Job Application › Resume"}>
                <span>
                  <Switch disabled={!access.resumes} checked={form.showResumes} onChange={(event) => set("showResumes", event.target.checked)} slotProps={{ input: { "aria-label": "Show resumes" } }} />
                </span>
              </Tooltip>
            }
          />
        </SettingRows>
      </SectionCard>

      <SaveBar open={dirty || save.isPending} saving={save.isPending} onDiscard={() => (setForm(baseline), setError(null))} onSave={submit} shakeSignal={shake} saveLabel="Save calendar settings" />
    </Box>
  );
}

/** 24-hour strip: visible window and working hours. */
function HourRangeBar({ form, accent }: { form: CalendarSettings; accent: string }) {
  const theme = useTheme();
  const pct = (hour: number) => `${(hour / 24) * 100}%`;
  return (
    <Box aria-hidden sx={{ pt: 0.5 }}>
      <Box sx={{ position: "relative", height: 22, borderRadius: "8px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}`, overflow: "hidden" }}>
        <Box sx={{ position: "absolute", top: 0, bottom: 0, left: pct(form.dayStartHour), width: pct(Math.max(0, form.dayEndHour - form.dayStartHour)), bgcolor: alpha(accent, 0.14), transition: cssTransition("base", "left", "width") }} />
        <Box
          sx={{
            position: "absolute",
            top: 5,
            bottom: 5,
            borderRadius: "4px",
            left: pct(form.workStartHour),
            width: pct(Math.max(0, form.workEndHour - form.workStartHour)),
            bgcolor: accent,
            opacity: 0.85,
            transition: cssTransition("base", "left", "width"),
          }}
        />
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.5, fontSize: 11, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
        {[0, 6, 12, 18, 24].map((hour) => (
          <span key={hour}>{hour === 24 ? (form.timeFormat === "24h" ? "24:00" : "12 AM") : formatHour(hour, form.timeFormat)}</span>
        ))}
      </Box>
      <Box sx={{ display: "flex", gap: 2, mt: 0.5, fontSize: 12, color: "text.secondary" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: alpha(accent, 0.25) }} /> Visible
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: accent }} /> Working
        </Box>
      </Box>
    </Box>
  );
}
