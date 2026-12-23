import Box from "@mui/material/Box";
import { AreaUnavailable } from "@/shared/auth/AreaGate";
import { alpha, useTheme } from "@mui/material/styles";
import { CalendarSearch, Globe2 } from "lucide-react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getInterviews, interviewsQueryKey, type Interview, type InterviewStatus } from "@/shared/api/interviews";
import { userFacingError } from "@/shared/api/errors";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { calendarViews, type CalendarView } from "@/shared/types/calendar";
import { toZonedInputValue } from "@/shared/time/formatTime";
import { browserTimeZoneId, formatTimeZoneLabel } from "@/shared/time/timeZones";
import { useNow } from "@/shared/time/useNow";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { ConfirmDialog } from "@/features/jobApplication/jobApplicationUi";
import { InterviewEditorDialog, draftFromInterview, emptyInterviewDraft, type InterviewDraft } from "@/features/jobApplication/InterviewEditorDialog";
import { AgendaView } from "@/features/calendar/AgendaView";
import { CalendarContext, type CalendarContextValue } from "@/features/calendar/CalendarContext";
import { CalendarSkeleton } from "@/features/calendar/CalendarSkeleton";
import { CalendarSidePanel } from "@/features/calendar/CalendarSidePanel";
import { CalendarFilters, CalendarLegend, CalendarToolbar } from "@/features/calendar/CalendarToolbar";
import { buildCalendarData, eventStates, filterFromSettings, groupByDay, matchesFilter, type CalendarEvent, type EventState } from "@/features/calendar/calendarModel";
import { instantAt, todayIn } from "@/features/calendar/dateMath";
import { EventDetailsDrawer } from "@/features/calendar/EventDetailsDrawer";
import { ActivityPopover, type ActivityTarget } from "@/features/calendar/ActivityVisuals";
import { useActivityAccess, useCalendarActivity, type ActivityLayers } from "@/features/calendar/useCalendarActivity";
import { MonthView } from "@/features/calendar/MonthView";
import { accentColor } from "@/features/calendar/palette";
import { TimeGridView } from "@/features/calendar/TimeGridView";
import { useCalendarActions } from "@/features/calendar/useCalendarActions";
import { useCalendarNavigation } from "@/features/calendar/useCalendarNavigation";
import { useCalendarSettings, useCalendarTimeZone } from "@/features/calendar/useCalendarSettings";
import { rangeTitle, viewRange } from "@/features/calendar/viewRange";
import { ErrorState, PageContainer, PageHeader } from "@/ui/page";
import { transition, useMotionSafe } from "@/ui/motion";

const PANEL_KEY = "flexis.calendar.sidePanel";
const viewKeys: Record<string, CalendarView> = { m: "month", w: "week", x: "workweek", d: "day", a: "agenda" };

const slide: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 28, scale: direction === 0 ? 0.992 : 1 }),
  center: { opacity: 1, x: 0, scale: 1, transition: transition.emphasized },
  exit: (direction: number) => ({ opacity: 0, x: direction * -18, transition: transition.exitFast }),
};
const fade: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: transition.reduced },
  exit: { opacity: 0, transition: transition.reduced },
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=presentation], [role=listbox], [role=menu]"));
}

/** The calendar shows Job Application interviews, so it follows the Interviews tab's access (ADR 066). */
export function CalendarPage() {
  const permissions = usePermissions();
  if (!permissions.canViewTab("JobApplication", "interviews")) {
    return <AreaUnavailable label="Calendar" detail="It shows Job Application interviews, which you don't have access to." />;
  }
  return <CalendarWorkspace />;
}

function CalendarWorkspace() {
  const theme = useTheme();
  const mode = theme.palette.mode;
  const { reduced } = useMotionSafe();
  const canEdit = usePermissions().canEditTab("JobApplication", "interviews");
  const { settings } = useCalendarSettings();
  const timeZone = useCalendarTimeZone(settings);
  const appZone = useTimeZone();
  const deviceZone = browserTimeZoneId();
  const otherZone = timeZone !== appZone ? appZone : timeZone !== deviceZone ? deviceZone : null;
  const now = useNow(30_000).getTime();
  const today = todayIn(timeZone, now);
  const nav = useCalendarNavigation(settings, today);
  const accent = accentColor(settings.theme, mode);

  const boardQuery = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, refetchInterval: 60_000 });
  const board = boardQuery.data;
  const data = useMemo(() => buildCalendarData(board, timeZone, settings), [board, timeZone, settings]);

  // Filters start from the settings and can be changed for this visit.
  const [states, setStates] = useState<Set<EventState>>(() => filterFromSettings(settings));
  const [profiles, setProfiles] = useState<Set<string> | null>(null);
  const settingsStates = useMemo(() => filterFromSettings(settings), [settings]);
  useEffect(() => setStates(settingsStates), [settingsStates]);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const filtersChanged = profiles !== null || states.size !== settingsStates.size || [...states].some((state) => !settingsStates.has(state));

  const visible = useMemo(() => data.events.filter((event) => matchesFilter(event, { states, profiles, query })), [data.events, states, profiles, query]);
  const byDay = useMemo(() => groupByDay(visible), [visible]);
  const range = useMemo(() => viewRange(nav.view, nav.anchor, settings), [nav.view, nav.anchor, settings]);

  // Activity layers (job fetches, resumes): start from the settings, toggle per visit, hidden without tab access.
  const access = useActivityAccess();
  const [layers, setLayers] = useState<ActivityLayers>({ jobFetches: settings.showJobFetches, resumes: settings.showResumes });
  useEffect(() => setLayers({ jobFetches: settings.showJobFetches, resumes: settings.showResumes }), [settings.showJobFetches, settings.showResumes]);
  const requested = useMemo<ActivityLayers>(() => ({ jobFetches: layers.jobFetches && access.jobFetches, resumes: layers.resumes && access.resumes }), [layers, access.jobFetches, access.resumes]);
  const rangeActivity = useCalendarActivity(range.first, range.last, timeZone, requested);
  const todayActivity = useCalendarActivity(today, today, timeZone, requested);
  const available: ActivityLayers = {
    jobFetches: access.jobFetches && rangeActivity.available.jobFetches,
    resumes: access.resumes && rangeActivity.available.resumes,
  };
  const toggleLayer = (kind: keyof ActivityLayers) => setLayers((current) => ({ ...current, [kind]: !current[kind] }));
  const activityControls = { layers: requested, available, onToggle: toggleLayer };
  const [activityTarget, setActivityTarget] = useState<ActivityTarget | null>(null);
  const openActivity = useCallback((anchorEl: HTMLElement, day: number, hour: number | null) => setActivityTarget({ anchorEl, day, hour }), []);

  const legendCounts = useMemo(() => {
    const counts = Object.fromEntries(eventStates.map((state) => [state, 0])) as Record<EventState, number>;
    const all = new Set(eventStates);
    for (const event of data.events) {
      if (event.day >= range.first && event.day <= range.last && matchesFilter(event, { states: all, profiles, query })) counts[event.state]++;
    }
    return counts;
  }, [data.events, range.first, range.last, profiles, query]);
  const inRange = useMemo(() => visible.filter((event) => event.day >= range.first && event.day <= range.last).length, [visible, range.first, range.last]);
  const pastNeedsOutcome = useMemo(() => (nav.view === "agenda" ? visible.filter((event) => event.state === "needs-outcome" && event.day < range.first) : []), [nav.view, visible, range.first]);

  // Selection, dialogs.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => (selectedId ? (data.events.find((event) => event.id === selectedId) ?? null) : null), [selectedId, data.events]);
  const [draft, setDraft] = useState<InterviewDraft | null>(null);
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null);
  const [reading, setReading] = useState<MailReaderTarget | null>(null);
  const actions = useCalendarActions();
  const defaultProfile = board?.profiles[0]?.id ?? "";

  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem(PANEL_KEY) !== "0");
  const togglePanel = () =>
    setPanelOpen((open) => {
      localStorage.setItem(PANEL_KEY, open ? "0" : "1");
      return !open;
    });

  const open = useCallback((event: CalendarEvent) => setSelectedId(event.id), []);
  const openDay = useCallback((day: number) => nav.goTo(day, "day"), [nav]);
  const createAt = useCallback(
    (day: number, minute: number) => {
      if (!board?.profiles.length) return;
      setDraft({
        ...emptyInterviewDraft(defaultProfile),
        when: toZonedInputValue(instantAt(day, minute, timeZone), timeZone),
        duration: String(settings.defaultDurationMinutes),
      });
    },
    [board, defaultProfile, timeZone, settings.defaultDurationMinutes],
  );
  const addNew = () => setDraft({ ...emptyInterviewDraft(defaultProfile), duration: String(settings.defaultDurationMinutes) });
  const editInterview = (item: Interview) => setDraft(draftFromInterview(item, timeZone));

  // Keyboard: t today, ←/→, m w x d a views, / search. Ignored while typing or with a dialog open.
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (document.querySelector(".MuiModal-root:not(.MuiModal-hidden)")) return;
      const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
      if (!key) return;
      if (key === "t") nav.goToday();
      else if (event.key === "ArrowLeft") nav.step(-1);
      else if (event.key === "ArrowRight") nav.step(1);
      else if (viewKeys[key] && calendarViews.includes(viewKeys[key])) nav.setView(viewKeys[key]);
      else if (event.key === "/") searchRef.current?.focus();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);

  const context = useMemo<CalendarContextValue>(
    () => ({ settings, timeZone, mode, accent, now, today, reduced, selectedId, open, openDay, createAt: canEdit ? createAt : null, activity: rangeActivity.index, openActivity }),
    [settings, timeZone, mode, accent, now, today, reduced, selectedId, open, openDay, canEdit, createAt, rangeActivity.index, openActivity],
  );

  const title = rangeTitle(nav.view, nav.anchor, range);
  const isTodayInRange = nav.anchor === today;

  let body;
  if (boardQuery.isPending) {
    body = <CalendarSkeleton view={nav.view} />;
  } else if (boardQuery.isError && !board) {
    body = <ErrorState message="Couldn't load your interviews." detail={userFacingError(boardQuery.error) ?? undefined} onRetry={() => void boardQuery.refetch()} retrying={boardQuery.isFetching} />;
  } else if (nav.view === "month") {
    body = <MonthView range={range} anchor={nav.anchor} byDay={byDay} />;
  } else if (nav.view === "agenda") {
    body = <AgendaView range={range} byDay={byDay} pastNeedsOutcome={pastNeedsOutcome} />;
  } else {
    body = <TimeGridView range={range} byDay={byDay} />;
  }
  const showEmptyHint = !boardQuery.isPending && board !== undefined && nav.view !== "agenda" && inRange === 0;

  return (
    <CalendarContext.Provider value={context}>
      <PageContainer maxWidth={1680}>
        <PageHeader
          title="Calendar"
          description={
            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
              Every interview across your profiles, with its status.
              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 12.5, fontWeight: 600, px: 1, py: "1px", borderRadius: "6px", bgcolor: alpha(accent, 0.1), color: "text.primary" }}>
                <Globe2 size={13} aria-hidden />
                {formatTimeZoneLabel(timeZone, new Date(now))}
              </Box>
            </Box>
          }
        />
        <Box sx={{ display: "grid", gap: 2.5, alignItems: "start", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: panelOpen ? "minmax(0, 1fr) 300px" : "minmax(0, 1fr)" } }}>
          <Box
            sx={{
              minWidth: 0,
              bgcolor: "background.paper",
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: "16px",
              overflow: "hidden",
              boxShadow: mode === "dark" ? "0 1px 0 rgba(255,255,255,.03) inset" : "0 1px 2px rgba(15,18,34,.04)",
            }}
          >
            <CalendarToolbar
              ref={searchRef}
              title={title}
              direction={nav.direction}
              view={nav.view}
              isTodayInRange={isTodayInRange}
              search={search}
              onSearch={setSearch}
              onToday={nav.goToday}
              onStep={nav.step}
              onView={nav.setView}
              onAdd={canEdit && board?.profiles.length ? addNew : null}
              panelOpen={panelOpen}
              onTogglePanel={togglePanel}
              filters={
                <CalendarFilters
                  states={states}
                  profiles={profiles}
                  allProfiles={board?.profiles ?? []}
                  changed={filtersChanged || requested.jobFetches !== (settings.showJobFetches && access.jobFetches) || requested.resumes !== (settings.showResumes && access.resumes)}
                  activity={activityControls}
                  onStates={setStates}
                  onProfiles={setProfiles}
                  onReset={() => {
                    setStates(settingsStates);
                    setProfiles(null);
                    setLayers({ jobFetches: settings.showJobFetches, resumes: settings.showResumes });
                  }}
                />
              }
            />
            <CalendarLegend
              states={states}
              counts={legendCounts}
              activity={activityControls}
              onToggle={(state) =>
                setStates((current) => {
                  const next = new Set(current);
                  if (next.has(state)) next.delete(state);
                  else next.add(state);
                  return next;
                })
              }
            />
            <Box sx={{ position: "relative", borderTop: `1px solid ${theme.palette.divider}`, overflowX: "auto" }}>
              <AnimatePresence mode="wait" initial={false} custom={nav.direction}>
                <motion.div key={`${nav.view}:${range.first}:${boardQuery.isPending ? "l" : "r"}`} custom={nav.direction} variants={reduced ? fade : slide} initial="enter" animate="center" exit="exit">
                  {body}
                </motion.div>
              </AnimatePresence>
              <AnimatePresence>
                {showEmptyHint ? (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0, transition: { ...transition.emphasized, delay: 0.15 } }}
                    exit={{ opacity: 0, transition: transition.exitFast }}
                    style={{ position: "absolute", top: nav.view === "month" ? 44 : 72, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none", zIndex: 8 }}
                  >
                    <Box
                      role="status"
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 1,
                        px: 1.75,
                        py: 0.75,
                        borderRadius: "999px",
                        fontSize: 13,
                        fontWeight: 600,
                        color: "text.secondary",
                        bgcolor: alpha(theme.palette.background.paper, 0.92),
                        border: `1px solid ${theme.palette.divider}`,
                        boxShadow: mode === "dark" ? "0 8px 24px -12px rgba(0,0,0,.7)" : "0 8px 24px -12px rgba(15,18,34,.25)",
                        backdropFilter: "blur(6px)",
                      }}
                    >
                      <CalendarSearch size={15} aria-hidden />
                      No interviews in this range
                    </Box>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </Box>
          </Box>

          <AnimatePresence initial={false}>
            {panelOpen ? (
              <motion.div
                key="panel"
                initial={{ opacity: 0, x: reduced ? 0 : 16 }}
                animate={{ opacity: 1, x: 0, transition: transition.emphasized }}
                exit={{ opacity: 0, transition: transition.exitFast }}
                style={{ minWidth: 0 }}
              >
                <Box sx={{ display: { xs: "none", lg: "block" }, position: "sticky", top: 16 }}>
                  <CalendarSidePanel
                    anchor={nav.anchor}
                    rangeFirst={range.first}
                    rangeLast={range.last}
                    events={visible}
                    byDay={byDay}
                    unscheduled={data.unscheduled}
                    suggestionCount={board?.counts.suggestions ?? 0}
                    todayActivity={todayActivity.index.days.get(today)}
                    activityLayers={requested}
                    onGoTo={(day) => nav.goTo(day)}
                    onEditUnscheduled={canEdit ? editInterview : null}
                  />
                </Box>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </Box>
      </PageContainer>

      <EventDetailsDrawer
        event={selected}
        canEdit={canEdit}
        otherTimeZone={otherZone}
        pendingStatus={actions.status.isPending}
        onClose={() => setSelectedId(null)}
        onStatus={(event, status: InterviewStatus) => event.interview && actions.status.mutate({ id: event.interview.id, status, company: event.company })}
        onEdit={(event) => {
          if (!event.interview) return;
          setSelectedId(null);
          editInterview(event.interview);
        }}
        onDelete={(event) => setToDelete(event)}
        onReadMail={setReading}
      />

      {draft && board ? (
        <InterviewEditorDialog
          draft={draft}
          profiles={board.profiles}
          timeZone={timeZone}
          onClose={() => setDraft(null)}
          onSaved={async () => {
            setDraft(null);
            await actions.refresh();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this interview?"
        description={
          <>
            {toDelete?.company}
            {toDelete?.title ? ` — ${toDelete.title}` : ""}. If it was finished, Financial stops counting it. To keep a record without counting it, cancel it instead.
          </>
        }
        cancelLabel="Keep"
        confirmLabel="Delete interview"
        pending={actions.remove.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (!toDelete?.interview) return;
          actions.remove.mutate(
            { id: toDelete.interview.id, company: toDelete.company },
            {
              onSuccess: () => {
                setToDelete(null);
                setSelectedId(null);
              },
            },
          );
        }}
      />

      <MailReaderDrawer target={reading} onClose={() => setReading(null)} />
      <ActivityPopover target={activityTarget} onClose={() => setActivityTarget(null)} />
    </CalendarContext.Provider>
  );
}
