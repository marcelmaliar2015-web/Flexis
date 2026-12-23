import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ChevronDown, Download, ExternalLink, FileText } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import type { ColorMode } from "@/ui/theme/tokens";
import { useCalendar } from "@/features/calendar/CalendarContext";
import { fetchFailed, hasActivity, longSummary, type ActivityBucket } from "@/features/calendar/activityModel";
import { formatHour, formatMinute, zonedDayAndMinute } from "@/features/calendar/dateMath";
import { formatDay } from "@/features/calendar/viewRange";
import { cssTransition, transition } from "@/ui/motion";

/** Neutral tones outside the status palette. */
export function activityColors(mode: ColorMode) {
  return mode === "dark" ? { fetch: "#94a3b8", resume: "#c8a97e", warn: "#fbbf24" } : { fetch: "#64748b", resume: "#8b6f47", warn: "#d97706" };
}

function WarnDot({ title }: { title: string }) {
  const { mode } = useCalendar();
  return <Box component="span" role="img" aria-label={title} sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: activityColors(mode).warn, flexShrink: 0 }} />;
}

function Counts({ bucket, size = 12 }: { bucket: ActivityBucket; size?: number }) {
  const { mode } = useCalendar();
  const colors = activityColors(mode);
  return (
    <>
      {bucket.fetches.length > 0 ? (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "3px", color: colors.fetch }}>
          <Download size={size} aria-hidden />
          <Box component="span" sx={{ color: "text.secondary" }}>+{bucket.added}</Box>
        </Box>
      ) : null}
      {bucket.resumes.length > 0 ? (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "3px", color: colors.resume }}>
          <FileText size={size} aria-hidden />
          <Box component="span" sx={{ color: "text.secondary" }}>{bucket.resumes.length}</Box>
        </Box>
      ) : null}
    </>
  );
}

/** Month cell: one muted line under the date. */
export const ActivityDayLine = memo(function ActivityDayLine({ day }: { day: number }) {
  const theme = useTheme();
  const { activity, openActivity } = useCalendar();
  const bucket = activity.days.get(day);
  if (!hasActivity(bucket)) return null;
  return (
    <ButtonBase
      onClick={(event) => {
        event.stopPropagation();
        openActivity(event.currentTarget, day, null);
      }}
      aria-label={`Activity on ${formatDay(day, { month: "long", day: "numeric" })}: ${longSummary(bucket)}`}
      sx={{
        alignSelf: "flex-start",
        gap: "8px",
        height: 18,
        px: "5px",
        borderRadius: "5px",
        fontSize: 11,
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums",
        transition: cssTransition("fast", "background-color"),
        "&:hover": { bgcolor: theme.palette.surface.subtle },
        "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}` },
      }}
    >
      <Counts bucket={bucket} size={11} />
      {bucket.failedRuns > 0 ? <WarnDot title={`${bucket.failedRuns} failed fetch run${bucket.failedRuns === 1 ? "" : "s"}`} /> : null}
    </ButtonBase>
  );
});

/** Week / day header: "+12 jobs · 48 resumes". */
export function ActivityHeaderChip({ day }: { day: number }) {
  const theme = useTheme();
  const { activity, openActivity } = useCalendar();
  const bucket = activity.days.get(day);
  if (!hasActivity(bucket)) return null;
  return (
    <Tooltip title={longSummary(bucket)}>
      <ButtonBase
        onClick={(event) => openActivity(event.currentTarget, day, null)}
        aria-label={`Activity on ${formatDay(day, { month: "long", day: "numeric" })}: ${longSummary(bucket)}`}
        sx={{
          gap: "6px",
          height: 16,
          px: "5px",
          borderRadius: "5px",
          fontSize: 10.5,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          maxWidth: "100%",
          overflow: "hidden",
          "&:hover": { bgcolor: theme.palette.surface.subtle },
          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}` },
        }}
      >
        <Counts bucket={bucket} size={10} />
        {bucket.failedRuns > 0 ? <WarnDot title="A fetch run failed" /> : null}
      </ButtonBase>
    </Tooltip>
  );
}

export const RAIL_WIDTH = 7;

/** Week / day column: exact-time marks at the column's left edge.
 *  Left lane: each fetch run spans start → finish (failed runs in amber). Right lane: a 2px tick per resume at its minute.
 *  Hours with activity get a transparent hover / click target that opens the hour's list. */
export const ActivityRail = memo(function ActivityRail({ day, startHour, endHour, hourHeight }: { day: number; startHour: number; endHour: number; hourHeight: number }) {
  const { activity, mode, openActivity, timeZone } = useCalendar();
  const bucket = activity.days.get(day);
  if (!hasActivity(bucket)) return null;
  const colors = activityColors(mode);
  const lane = (RAIL_WIDTH - 3) / 2;
  const minuteOf = (iso: string) => {
    const instant = Date.parse(iso);
    if (!Number.isFinite(instant)) return null;
    const zoned = zonedDayAndMinute(instant, timeZone);
    // A run that ends after midnight is drawn to the bottom of this day.
    return zoned.day === day ? zoned.minute : zoned.day > day ? 24 * 60 : 0;
  };
  const y = (minute: number) => (minute / 60 - startHour) * hourHeight;
  const visible = (minute: number) => minute >= startHour * 60 && minute < endHour * 60;
  const bottom = (endHour - startHour) * hourHeight;

  const fetchMarks = bucket.fetches.flatMap((run) => {
    const from = minuteOf(run.at);
    if (from === null || !visible(from)) return [];
    const to = Math.max(from, minuteOf(run.finishedAt) ?? from);
    const top = y(from);
    const height = Math.max(2, Math.min(bottom, y(to)) - top);
    return [{ id: run.id, top, height, failed: fetchFailed(run.status) }];
  });
  const resumeMarks = bucket.resumes.flatMap((resume) => {
    const at = minuteOf(resume.at);
    return at === null || !visible(at) ? [] : [{ id: resume.id, top: y(at), failed: !resume.succeeded }];
  });

  return (
    <Box sx={{ position: "absolute", left: 0, top: 0, bottom: 0, width: RAIL_WIDTH, zIndex: 2 }}>
      {fetchMarks.map((mark) => (
        <Box
          key={`f-${mark.id}`}
          aria-hidden
          sx={{ position: "absolute", left: 1, width: lane, top: mark.top, height: mark.height, borderRadius: "1px", bgcolor: mark.failed ? colors.warn : alpha(colors.fetch, 0.85), pointerEvents: "none" }}
        />
      ))}
      {resumeMarks.map((mark) => (
        <Box
          key={`r-${mark.id}`}
          aria-hidden
          sx={{ position: "absolute", left: 2 + lane, width: lane, top: mark.top, height: 2, borderRadius: "1px", bgcolor: mark.failed ? colors.warn : alpha(colors.resume, 0.75), pointerEvents: "none" }}
        />
      ))}
      {[...bucket.hours.entries()]
        .filter(([hour]) => hour >= startHour && hour < endHour)
        .map(([hour, item]) => (
          <Tooltip key={hour} title={`${formatHour(hour, "12h")} – ${longSummary(item)}`} placement="right">
            <ButtonBase
              aria-label={`${formatHour(hour, "24h")}: ${longSummary(item)}`}
              onClick={(event) => {
                event.stopPropagation();
                openActivity(event.currentTarget, day, hour);
              }}
              onDoubleClick={(event) => event.stopPropagation()}
              sx={{
                position: "absolute",
                left: 0,
                width: RAIL_WIDTH,
                top: (hour - startHour) * hourHeight,
                height: hourHeight,
                borderRadius: "3px",
                transition: cssTransition("fast", "background-color"),
                "&:hover": { bgcolor: alpha(colors.fetch, 0.14) },
                "&.Mui-focusVisible": { outline: `2px solid ${colors.fetch}` },
              }}
            />
          </Tooltip>
        ))}
    </Box>
  );
});

/** Agenda: one collapsed summary row per day, expandable to the full list. */
export function AgendaActivityRow({ day }: { day: number }) {
  const theme = useTheme();
  const { activity, reduced } = useCalendar();
  const [open, setOpen] = useState(false);
  const bucket = activity.days.get(day);
  if (!hasActivity(bucket)) return null;
  return (
    <Box sx={{ borderRadius: "10px", border: `1px dashed ${theme.palette.divider}` }}>
      <ButtonBase
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        sx={{ width: "100%", justifyContent: "flex-start", gap: 1, px: 1.5, py: 0.75, borderRadius: "10px", fontSize: 12.5, color: "text.secondary", textAlign: "left", "&:hover": { bgcolor: theme.palette.surface.subtle } }}
      >
        <Box component="span" sx={{ fontWeight: 700, color: "text.secondary" }}>
          Activity
        </Box>
        <Box component="span" sx={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {longSummary(bucket)}
        </Box>
        <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />
      </ButtonBase>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: reduced ? transition.reduced : transition.base }}
            exit={{ height: 0, opacity: 0, transition: reduced ? transition.reduced : transition.exitBase }}
            style={{ overflow: "hidden" }}
          >
            <Box sx={{ px: 1.5, pb: 1.25 }}>
              <ActivityList bucket={bucket} groupResumesByHour />
            </Box>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}

/** Day or hour breakdown: fetch runs, then resumes (grouped by hour for a whole day). */
export function ActivityList({ bucket, groupResumesByHour }: { bucket: ActivityBucket; groupResumesByHour: boolean }) {
  const theme = useTheme();
  const { settings, timeZone, mode } = useCalendar();
  const colors = activityColors(mode);
  const time = (iso: string) => formatMinute(zonedDayAndMinute(Date.parse(iso), timeZone).minute, settings.timeFormat);
  const resumeGroups = new Map<number, typeof bucket.resumes>();
  for (const resume of bucket.resumes) {
    const hour = groupResumesByHour ? Math.floor(zonedDayAndMinute(Date.parse(resume.at), timeZone).minute / 60) : -1;
    const list = resumeGroups.get(hour);
    if (list) list.push(resume);
    else resumeGroups.set(hour, [resume]);
  }
  const heading = (icon: typeof Download, color: string, text: string) => {
    const Icon = icon;
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 1, mb: 0.5, fontSize: 11.5, fontWeight: 700, letterSpacing: ".4px", textTransform: "uppercase", color: "text.secondary" }}>
        <Box component="span" sx={{ color, display: "inline-flex" }}>
          <Icon size={13} aria-hidden />
        </Box>
        {text}
      </Box>
    );
  };
  const rowSx = {
    display: "grid",
    gridTemplateColumns: "64px minmax(0, 1fr) auto",
    gap: 1,
    alignItems: "center",
    width: "100%",
    textAlign: "left" as const,
    px: 0.75,
    py: 0.5,
    borderRadius: "6px",
    fontSize: 12.5,
    color: "text.primary",
    textDecoration: "none",
    "&:hover": { bgcolor: theme.palette.surface.subtle },
    "&:focus-visible": { outline: `2px solid ${theme.palette.surface.focusRing}` },
  };
  return (
    <Box>
      {bucket.fetches.length > 0 ? (
        <>
          {heading(Download, colors.fetch, `Job fetches · ${bucket.fetches.length}`)}
          {bucket.fetches.map((run) => {
            const failed = fetchFailed(run.status);
            return (
              <Box key={run.id} component={RouterLink} to="/automation?tab=sources" sx={rowSx} aria-label={`${run.feedName}: added ${run.added} of ${run.read} read, ${run.status}`}>
                <Box sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{time(run.at)}</Box>
                <Box sx={{ minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  <Box component="span" sx={{ fontWeight: 650 }}>
                    {run.feedName || "Feed"}
                  </Box>
                  <Box component="span" sx={{ color: "text.secondary" }}>
                    {" "}
                    · {run.trigger === "schedule" ? "scheduled" : run.trigger}
                  </Box>
                </Box>
                <Box sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: failed ? colors.warn : run.status === "partial" ? colors.warn : "text.secondary", fontWeight: failed ? 700 : 550 }}>
                  {failed ? run.status : `+${run.added} / ${run.read}`}
                </Box>
              </Box>
            );
          })}
        </>
      ) : null}
      {bucket.resumes.length > 0 ? (
        <>
          {heading(FileText, colors.resume, `Resumes · ${bucket.resumes.length}${bucket.resumesFailed ? ` (${bucket.resumesFailed} failed)` : ""}`)}
          {[...resumeGroups.entries()].map(([hour, list]) => (
            <Box key={hour}>
              {hour >= 0 && resumeGroups.size > 1 ? <Box sx={{ fontSize: 11, fontWeight: 650, color: "text.secondary", px: 0.75, pt: 0.5 }}>{formatHour(hour, settings.timeFormat)}</Box> : null}
              {list.map((resume) => {
                const content = (
                  <>
                    <Box sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{time(resume.at)}</Box>
                    <Box sx={{ minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      <Box component="span" sx={{ fontWeight: 650 }}>
                        {resume.company || "Resume"}
                      </Box>
                      {resume.position ? <Box component="span" sx={{ color: "text.secondary" }}> · {resume.position}</Box> : null}
                    </Box>
                    <Box sx={{ display: "inline-flex", color: resume.succeeded ? "text.secondary" : colors.warn, fontSize: 11.5, fontWeight: 650 }}>
                      {resume.succeeded ? resume.url ? <ExternalLink size={13} aria-hidden /> : null : "failed"}
                    </Box>
                  </>
                );
                return resume.url ? (
                  <Box key={resume.id} component="a" href={resume.url} target="_blank" rel="noopener noreferrer" sx={rowSx}>
                    {content}
                  </Box>
                ) : (
                  <Box key={resume.id} sx={rowSx}>
                    {content}
                  </Box>
                );
              })}
            </Box>
          ))}
          <Box sx={{ mt: 0.75 }}>
            <Button component={RouterLink} to="/job-application?tab=resume" size="small" variant="text">
              Open in Job Application
            </Button>
          </Box>
        </>
      ) : null}
    </Box>
  );
}

export type ActivityTarget = { anchorEl: HTMLElement; day: number; hour: number | null };

/** The single popover for day / hour activity. */
export function ActivityPopover({ target, onClose }: { target: ActivityTarget | null; onClose: () => void }) {
  const { activity, settings } = useCalendar();
  const dayBucket = target ? activity.days.get(target.day) : undefined;
  const bucket = target && dayBucket ? (target.hour === null ? dayBucket : dayBucket.hours.get(target.hour)) : undefined;
  return (
    <Popover
      open={target !== null && hasActivity(bucket)}
      anchorEl={target?.anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      transformOrigin={{ vertical: "top", horizontal: "left" }}
      slotProps={{ paper: { sx: { width: 380, maxWidth: "calc(100vw - 24px)", maxHeight: 460, p: 1.5, borderRadius: "12px" } } }}
    >
      {target && hasActivity(bucket) ? (
        <>
          <Typography sx={{ fontSize: 13.5, fontWeight: 700, px: 0.75 }}>
            {formatDay(target.day, { weekday: "long", month: "short", day: "numeric" })}
            {target.hour !== null ? ` · ${formatHour(target.hour, settings.timeFormat)}–${formatHour(target.hour + 1, settings.timeFormat)}` : ""}
          </Typography>
          <Typography sx={{ fontSize: 12.5, color: "text.secondary", px: 0.75 }}>{longSummary(bucket)}</Typography>
          <ActivityList bucket={bucket} groupResumesByHour={target.hour === null} />
        </>
      ) : null}
    </Popover>
  );
}
