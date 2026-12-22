import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import InputAdornment from "@mui/material/InputAdornment";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Ban,
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  CircleCheck,
  FileText,
  Hourglass,
  Mail,
  Pencil,
  Plus,
  Search,
  SearchX,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { userFacingError } from "@/shared/api/errors";
import {
  createInterview,
  keepInterviewDespiteRejection,
  mergeInterviewSuggestion,
  deleteInterview,
  dismissInterviewSuggestion,
  getInterviews,
  interviewsQueryKey,
  searchInterviewRows,
  setInterviewStatus,
  updateInterview,
  type Interview,
  type InterviewRowOption,
  type InterviewStatus,
  type InterviewSuggestion,
} from "@/shared/api/interviews";
import { notificationsQueryKey } from "@/shared/api/notifications";
import { jobFinancialQueryKey, jobStatisticsQueryKey } from "@/shared/api/financial";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import {
  DataTableFrame,
  EmptyState,
  ErrorState,
  RowActionsMenu,
  SectionCard,
  StatTile,
  StatTileSkeleton,
  StatusChip as ToneChip,
  TableSkeleton,
} from "@/ui/page";
import { statusColors, type StatusTone } from "@/ui/status";
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { ViewChips } from "@/features/jobApplication/JobApplicationApplicationsTab";
import { formatDateTime, fromZonedInputValue, toZonedInputValue } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

const STATUS: Record<InterviewStatus, { label: string; tone: StatusTone }> = {
  "not-started": { label: "Not started", tone: "violet" },
  finished: { label: "Finished", tone: "green" },
  cancelled: { label: "Cancelled", tone: "gray" },
};

type View = "all" | "upcoming" | "needs-outcome" | InterviewStatus;

function StatusChip({ status }: { status: InterviewStatus }) {
  return <ToneChip status={STATUS[status].label} tone={STATUS[status].tone} />;
}

/** One item in "Needs your attention": tone bar on the left, text, actions right (wrap under on phones). */
function AttentionItem({
  tone,
  icon: Icon,
  overline,
  children,
  actions,
}: {
  tone: StatusTone;
  icon: LucideIcon;
  overline: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  const theme = useTheme();
  const colors = statusColors(tone, theme.palette.mode);
  return (
    <Box
      sx={{
        position: "relative",
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: "10px",
        p: "14px 16px 14px 18px",
        display: "flex",
        flexWrap: "wrap",
        gap: 1.5,
        alignItems: "center",
        justifyContent: "space-between",
        overflow: "hidden",
        "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 3, bgcolor: colors.solid },
      }}
    >
      <Box sx={{ minWidth: 0, flex: "1 1 320px", display: "flex", gap: 1.5 }}>
        <Box sx={{ width: 30, height: 30, borderRadius: "8px", display: "grid", placeItems: "center", flexShrink: 0, color: colors.fg, bgcolor: colors.bg }}>
          <Icon size={16} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="overline" component="div" sx={{ color: colors.fg, lineHeight: "16px", mb: 0.25 }}>
            {overline}
          </Typography>
          {children}
        </Box>
      </Box>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", justifyContent: "flex-end", "& .MuiButton-root": { whiteSpace: "nowrap" } }}>
        {actions}
      </Stack>
    </Box>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ color: "text.secondary" }}>
      {children}
    </Box>
  );
}

function rowLabel(row: Pick<InterviewRowOption, "listingId" | "company" | "position">): string {
  return [row.listingId, row.company, row.position].filter((part) => part).join(" · ");
}

/** What the dialog edits; a suggestion pre-fills it. */
type Draft = {
  id: string | null;
  suggestionId: string | null;
  profileId: string;
  row: InterviewRowOption | null;
  manual: boolean;
  company: string;
  position: string;
  link: string;
  title: string;
  when: string;
  duration: string;
  status: InterviewStatus;
  notes: string;
};

function emptyDraft(profileId: string): Draft {
  return {
    id: null,
    suggestionId: null,
    profileId,
    row: null,
    manual: false,
    company: "",
    position: "",
    link: "",
    title: "",
    when: "",
    duration: "60",
    status: "not-started",
    notes: "",
  };
}

export function JobApplicationInterviewsTab() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const boardQuery = useQuery({ queryKey: interviewsQueryKey, queryFn: getInterviews, refetchInterval: 60_000 });
  const board = boardQuery.data;
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<Interview | null>(null);
  const [reading, setReading] = useState<MailReaderTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = Date.now();

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: interviewsQueryKey }),
      queryClient.invalidateQueries({ queryKey: jobFinancialQueryKey }),
      queryClient.invalidateQueries({ queryKey: jobStatisticsQueryKey }),
      queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
    ]);
  }

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: InterviewStatus }) => setInterviewStatus(id, status),
    onSuccess: refresh,
    onError: (e) => setError(userFacingError(e) ?? "Couldn't change the status."),
  });
  const mergeMutation = useMutation({
    mutationFn: ({ id, interviewId }: { id: string; interviewId: string }) => mergeInterviewSuggestion(id, interviewId),
    onSuccess: async (saved) => {
      setNotice(`Updated the existing interview with ${saved.company || "this company"} instead of adding a new one.`);
      await refresh();
    },
    onError: (e) => setError(userFacingError(e) ?? "Couldn't update the interview."),
  });
  const keepMutation = useMutation({
    mutationFn: ({ id, messageId }: { id: string; messageId: string }) => keepInterviewDespiteRejection(id, messageId),
    onSuccess: refresh,
    onError: (e) => setError(userFacingError(e) ?? "Couldn't keep the interview."),
  });
  const dismissMutation = useMutation({
    mutationFn: (id: string) => dismissInterviewSuggestion(id),
    onSuccess: refresh,
    onError: (e) => setError(userFacingError(e) ?? "Couldn't dismiss the suggestion."),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteInterview(id),
    onSuccess: async () => {
      setToDelete(null);
      await refresh();
    },
    onError: (e) => setError(userFacingError(e) ?? "Couldn't delete the interview."),
  });

  const interviews = useMemo(() => board?.interviews ?? [], [board]);
  const pastDue = interviews.filter((item) => item.needsOutcome);
  const rejectedPending = interviews.filter((item) => item.rejectionNeedsAttention && item.rejection);
  const upcoming = interviews.filter(
    (item) => item.status === "not-started" && !item.needsOutcome && item.scheduledAt !== null,
  );
  const nextUp = [...upcoming].sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!))[0];

  const shown = useMemo(() => {
    const byView = interviews.filter((item) => {
      switch (view) {
        case "upcoming":
          return item.status === "not-started" && !item.needsOutcome;
        case "needs-outcome":
          return item.needsOutcome;
        case "all":
          return true;
        default:
          return item.status === view;
      }
    });
    if (!query) {
      return byView;
    }
    return byView.filter((item) =>
      [item.listingId, item.company, item.position, item.title, item.profileTitle, item.notes].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [interviews, query, view]);

  const defaultProfile = board?.profiles[0]?.id ?? "";

  function openNew() {
    setDraft(emptyDraft(defaultProfile));
  }

  function openFromSuggestion(suggestion: InterviewSuggestion, row: InterviewRowOption | null) {
    setDraft({
      ...emptyDraft(row?.profileId ?? defaultProfile),
      suggestionId: suggestion.id,
      row,
      manual: row === null && suggestion.company.length > 0,
      company: suggestion.company,
      position: suggestion.position,
      title: suggestion.title,
      when: suggestion.scheduledAt ? toZonedInputValue(suggestion.scheduledAt, timeZone) : "",
      duration: String(suggestion.durationMinutes ?? 60),
    });
  }

  function openEdit(item: Interview) {
    setDraft({
      id: item.id,
      suggestionId: null,
      profileId: item.profileId,
      row: item.listingKey
        ? {
            profileId: item.profileId,
            profileTitle: item.profileTitle,
            listingKey: item.listingKey,
            listingId: item.listingId,
            company: item.company,
            position: item.position,
            link: item.link,
            status: "",
            tab: "",
            match: null,
          }
        : null,
      manual: !item.listingKey,
      company: item.company,
      position: item.position,
      link: item.link,
      title: item.title,
      when: item.scheduledAt ? toZonedInputValue(item.scheduledAt, timeZone) : "",
      duration: String(item.durationMinutes),
      status: item.status,
      notes: item.notes,
    });
  }

  if (boardQuery.isPending) {
    return (
      <Stack spacing={2.5}>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" } }}>
          {Array.from({ length: 5 }, (_, index) => (
            <StatTileSkeleton key={index} />
          ))}
        </Box>
        <DataTableFrame>
          <TableSkeleton rows={6} columns={6} />
        </DataTableFrame>
      </Stack>
    );
  }

  if (boardQuery.isError || !board) {
    return (
      <SectionCard>
        <ErrorState
          message={userFacingError(boardQuery.error) ?? "Couldn't load interviews."}
          onRetry={() => void boardQuery.refetch()}
          retrying={boardQuery.isFetching}
        />
      </SectionCard>
    );
  }

  const needsAttention = board.suggestions.length + pastDue.length + rejectedPending.length;

  return (
    <Stack spacing={2.5}>
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between" }}>
        <Box sx={{ flex: "1 1 420px", minWidth: 0 }}>
          <Typography variant="sectionTitle" component="h2" sx={{ m: 0 }}>
            Interviews
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25, maxWidth: 820 }}>
            Every interview for your applications, with its status. Only finished interviews count on Financial and
            invoices; cancelled ones never do. Mails labelled “Scheduled” are offered here as new interviews.
          </Typography>
        </Box>
        <Button
          variant="contained"
          onClick={openNew}
          disabled={board.profiles.length === 0}
          startIcon={<Plus size={16} />}
          sx={{ flexShrink: 0 }}
        >
          Add interview
        </Button>
      </Box>

      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert severity="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      ) : null}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", lg: "repeat(5, minmax(0, 1fr))" } }}>
        <StatTile
          label="Upcoming"
          value={upcoming.length}
          icon={<CalendarClock size={16} />}
          tone="violet"
          hint={nextUp ? `Next: ${formatDateTime(nextUp.scheduledAt!, timeZone)}` : "Nothing scheduled"}
        />
        <StatTile
          label="Needs outcome"
          value={pastDue.length}
          icon={<Hourglass size={16} />}
          tone={pastDue.length > 0 ? "amber" : "primary"}
          hint="Time passed, still not started"
        />
        <StatTile
          label="From mail"
          value={board.suggestions.length}
          icon={<Mail size={16} />}
          tone={board.suggestions.length > 0 ? "amber" : "sky"}
          hint="Scheduled mails to review"
        />
        <StatTile label="Finished" value={board.counts.finished} icon={<CircleCheck size={16} />} tone="green" hint="Counted on Financial" />
        <StatTile label="Cancelled" value={board.counts.cancelled} icon={<Ban size={16} />} tone="primary" hint="Not counted" />
      </Box>

      {needsAttention > 0 ? (
        <SectionCard
          icon={<BellRing size={16} />}
          title={
            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
              Needs your attention
              <ToneChip status={String(needsAttention)} tone="amber" plain />
            </Box>
          }
          description="Add the interviews your mail scheduled, tell Flexis how past interviews went, and settle interviews whose application was rejected."
        >
          <Stack spacing={1.25}>
            {board.suggestions.map((suggestion) => (
              <SuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                timeZone={timeZone}
                busy={dismissMutation.isPending || mergeMutation.isPending}
                sameAs={board.interviews.find((item) => item.id === suggestion.sameAsInterviewId) ?? null}
                onMerge={(interviewId) => mergeMutation.mutate({ id: suggestion.id, interviewId })}
                onAdd={(row) => openFromSuggestion(suggestion, row)}
                onDismiss={() => dismissMutation.mutate(suggestion.id)}
                onOpenMail={() =>
                  setReading({
                    mailboxId: suggestion.mailConnectionId,
                    id: suggestion.messageId,
                    subject: suggestion.subject,
                    from: suggestion.from,
                  })
                }
              />
            ))}
            {rejectedPending.map((item) => (
              <AttentionItem
                key={`rejected-${item.id}`}
                tone="red"
                icon={CalendarX2}
                overline="Rejection received"
                actions={
                  <>
                    <Button
                      size="small"
                      variant="text"
                      startIcon={<Mail size={14} />}
                      onClick={() =>
                        setReading({
                          mailboxId: item.rejection!.mailboxId,
                          id: item.rejection!.messageId,
                          subject: item.rejection!.subject,
                          from: item.rejection!.from,
                        })
                      }
                    >
                      Open mail
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      disabled={keepMutation.isPending}
                      onClick={() => keepMutation.mutate({ id: item.id, messageId: item.rejection!.messageId })}
                    >
                      Keep interview
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      color="error"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: item.id, status: "cancelled" })}
                    >
                      Cancel interview
                    </Button>
                  </>
                }
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {item.company}
                  {item.title ? ` — ${item.title}` : ""}
                  {item.position ? ` · ${item.position}` : ""}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  Rejection mail {formatDateTime(item.rejection!.receivedAt, timeZone)}
                  {item.scheduledAt ? `; the interview (${formatDateTime(item.scheduledAt, timeZone)}) is still Not started` : "; the interview is still Not started"}
                  . Cancel it, or keep it if the mail is about something else.
                </Typography>
              </AttentionItem>
            ))}
            {pastDue.map((item) => (
              <AttentionItem
                key={item.id}
                tone="amber"
                icon={Hourglass}
                overline="Needs outcome"
                actions={
                  <>
                    <Button size="small" variant="text" onClick={() => openEdit(item)}>
                      Reschedule
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: item.id, status: "cancelled" })}
                    >
                      Cancelled
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      color="success"
                      startIcon={<CalendarCheck size={14} />}
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: item.id, status: "finished" })}
                    >
                      Finished
                    </Button>
                  </>
                }
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {item.company}
                  {item.title ? ` — ${item.title}` : ""}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  Was {formatDateTime(item.scheduledAt!, timeZone)}
                  {item.listingId ? ` · ${item.listingId}` : ""} · {item.profileTitle}. Did it happen?
                </Typography>
              </AttentionItem>
            ))}
          </Stack>
        </SectionCard>
      ) : null}

      <Box>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
          <ViewChips<View>
            label="Interviews to show"
            value={view}
            onChange={setView}
            items={[
              { value: "all", label: "All", count: interviews.length },
              { value: "upcoming", label: "Upcoming", tone: "violet", count: interviews.filter((i) => i.status === "not-started" && !i.needsOutcome).length },
              { value: "needs-outcome", label: "Needs outcome", tone: "amber", count: pastDue.length },
              { value: "finished", label: "Finished", tone: "green", count: board.counts.finished },
              { value: "cancelled", label: "Cancelled", tone: "gray", count: board.counts.cancelled },
            ]}
          />
          <TextField
            size="small"
            placeholder="Search ID, company, interview…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ width: { xs: "100%", sm: 280 } }}
            slotProps={{
              htmlInput: { "aria-label": "Search interviews" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>
        {shown.length === 0 ? (
          <DataTableFrame>
            {interviews.length === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="No interviews yet"
                description="Add one, or add a scheduled mail from the list above when it arrives."
                action={
                  <Button variant="contained" startIcon={<Plus size={16} />} onClick={openNew} disabled={board.profiles.length === 0}>
                    Add interview
                  </Button>
                }
              />
            ) : (
              <EmptyState compact animated={false} icon={SearchX} title="No interviews match this view" description="Try another view or search." />
            )}
          </DataTableFrame>
        ) : (
          <DataTableFrame maxHeight="calc(100vh - 220px)">

            <Table size="small" sx={{ minWidth: 980 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">When</TableCell>
                  <TableCell align="left">ID</TableCell>
                  <TableCell align="left">Application</TableCell>
                  <TableCell align="left">Interview</TableCell>
                  <TableCell align="left">Profile</TableCell>
                  <TableCell align="left">Status</TableCell>
                  <TableCell align="left">Source</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Actions</Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((item) => (
                  <TableRow key={item.id} hover>
                    <TableCell align="left" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      {item.scheduledAt ? formatDateTime(item.scheduledAt, timeZone) : <Muted>No time set</Muted>}
                      {item.scheduledAt && item.status === "not-started" && !item.needsOutcome && Date.parse(item.scheduledAt) > now ? (
                        <Typography variant="caption" color="textSecondary" component="div">
                          {item.durationMinutes} min
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="left" sx={{ whiteSpace: "nowrap", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                      {item.listingId || <Muted>—</Muted>}
                      {item.resumeUrl ? (
                        <Link
                          href={item.resumeUrl}
                          target="_blank"
                          rel="noreferrer"
                          underline="hover"
                          sx={{ display: "flex", alignItems: "center", gap: 0.4, fontSize: 12, fontWeight: 550, mt: 0.25 }}
                        >
                          <FileText size={12} />
                          Resume
                        </Link>
                      ) : null}
                    </TableCell>
                    <TableCell align="left" sx={{ minWidth: 200 }}>
                      {item.link ? (
                        <Link href={item.link} target="_blank" rel="noreferrer" underline="hover" sx={{ fontWeight: 600, color: "text.primary" }}>
                          {item.company}
                        </Link>
                      ) : (
                        <Box component="span" sx={{ fontWeight: 600 }}>
                          {item.company}
                        </Box>
                      )}
                      <Typography variant="body2" sx={{ color: "text.secondary", fontSize: 13 }}>
                        {item.position || "—"}
                      </Typography>
                      {item.listingKey && !item.linked ? (
                        <Typography variant="caption" component="div" sx={{ color: "warning.main", fontWeight: 550 }}>
                          No longer on the profile sheet
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="left" sx={{ minWidth: 160 }}>
                      {item.title || <Muted>—</Muted>}
                      {item.notes ? (
                        <Tooltip title={item.notes}>
                          <Typography variant="caption" color="textSecondary" component="div" sx={{ maxWidth: 260 }} noWrap>
                            {item.notes}
                          </Typography>
                        </Tooltip>
                      ) : null}
                    </TableCell>
                    <TableCell align="left">{item.profileTitle}</TableCell>
                    <TableCell align="left">
                      <Select
                        size="small"
                        variant="standard"
                        disableUnderline
                        value={item.status}
                        onChange={(event) =>
                          statusMutation.mutate({ id: item.id, status: event.target.value as InterviewStatus })
                        }
                        renderValue={(value) => <StatusChip status={value as InterviewStatus} />}
                        sx={{ "& .MuiSelect-select": { py: 0.25, display: "flex", alignItems: "center" } }}
                        inputProps={{ "aria-label": `Status of ${item.company} interview` }}
                      >
                        <MenuItem value="not-started">Not started</MenuItem>
                        <MenuItem value="finished">Finished</MenuItem>
                        <MenuItem value="cancelled">Cancelled</MenuItem>
                      </Select>
                      {item.needsOutcome ? (
                        <Typography variant="caption" component="div" sx={{ color: "warning.main", fontWeight: 550, mt: 0.25 }}>
                          Time passed
                        </Typography>
                      ) : null}
                      {item.rejection ? (
                        <Link
                          component="button"
                          type="button"
                          underline="hover"
                          onClick={() =>
                            setReading({
                              mailboxId: item.rejection!.mailboxId,
                              id: item.rejection!.messageId,
                              subject: item.rejection!.subject,
                              from: item.rejection!.from,
                            })
                          }
                          sx={{ display: "block", fontSize: 12, color: "error.main", fontWeight: 600, textAlign: "left", mt: 0.25 }}
                        >
                          Rejected {formatDateTime(item.rejection.receivedAt, timeZone)}
                        </Link>
                      ) : null}
                    </TableCell>
                    <TableCell align="left">
                      {item.source === "mail" && item.mailConnectionId ? (
                        <Link
                          component="button"
                          type="button"
                          underline="hover"
                          onClick={() => setReading({ mailboxId: item.mailConnectionId!, id: item.messageId })}
                          sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 13 }}
                        >
                          <Mail size={13} />
                          Mail
                        </Link>
                      ) : (
                        <Muted>Manual</Muted>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <RowActionsMenu
                        label={`Actions for ${item.company} interview`}
                        actions={[
                          { id: "edit", label: "Edit", icon: Pencil, onSelect: () => openEdit(item) },
                          { id: "delete", label: "Delete", icon: Trash2, danger: true, onSelect: () => setToDelete(item) },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DataTableFrame>
        )}
      </Box>

      {draft ? (
        <InterviewDialog
          draft={draft}
          profiles={board.profiles}
          timeZone={timeZone}
          onClose={() => setDraft(null)}
          onSaved={async (saved) => {
            setDraft(null);
            if (saved?.merged) {
              setNotice(
                `This interview was already on the list (${saved.company}${saved.title ? ` — ${saved.title}` : ""}), so it was merged into it instead of added twice.`,
              );
            }
            await refresh();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this interview?"
        description={
          <>
            {toDelete?.company}
            {toDelete?.title ? ` — ${toDelete.title}` : ""}. If it was finished, Financial stops counting it. To keep a
            record without counting it, set its status to Cancelled instead.
          </>
        }
        cancelLabel="Keep"
        confirmLabel="Delete interview"
        pending={deleteMutation.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
      />

      <MailReaderDrawer target={reading} onClose={() => setReading(null)} />
    </Stack>
  );
}

function SuggestionCard({
  suggestion,
  timeZone,
  busy,
  sameAs,
  onMerge,
  onAdd,
  onDismiss,
  onOpenMail,
}: {
  suggestion: InterviewSuggestion;
  timeZone: string;
  busy: boolean;
  sameAs: Interview | null;
  onMerge: (interviewId: string) => void;
  onAdd: (row: InterviewRowOption | null) => void;
  onDismiss: () => void;
  onOpenMail: () => void;
}) {
  const [choice, setChoice] = useState(suggestion.candidates.length > 0 ? suggestion.candidates[0].listingKey + "|" + suggestion.candidates[0].profileId : "");
  const chosen = suggestion.candidates.find((row) => row.listingKey + "|" + row.profileId === choice) ?? null;
  const facts = [
    suggestion.company,
    suggestion.position,
    suggestion.title,
    suggestion.scheduledAt ? formatDateTime(suggestion.scheduledAt, timeZone) : null,
  ].filter(Boolean);
  const theme = useTheme();
  const colors = statusColors("violet", theme.palette.mode);
  return (
    <Box
      sx={{
        position: "relative",
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: "10px",
        p: "14px 16px 14px 18px",
        overflow: "hidden",
        bgcolor: alpha(colors.solid, theme.palette.mode === "dark" ? 0.04 : 0.02),
        "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 3, bgcolor: colors.solid },
      }}
    >
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between" }}>
        <Box sx={{ minWidth: 0, flex: 1, display: "flex", gap: 1.5 }}>
          <Box sx={{ width: 30, height: 30, borderRadius: "8px", display: "grid", placeItems: "center", flexShrink: 0, color: colors.fg, bgcolor: colors.bg }}>
            <CalendarPlus size={16} />
          </Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="overline" component="div" sx={{ color: colors.fg, lineHeight: "16px", mb: 0.25 }}>
            Interview scheduled by mail
          </Typography>
          <Tooltip title={suggestion.subject}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
              {suggestion.subject || "(no subject)"}
            </Typography>
          </Tooltip>
          <Typography variant="body2" color="textSecondary" noWrap>
            {suggestion.from}
            {suggestion.receivedAt ? ` · received ${formatDateTime(suggestion.receivedAt, timeZone)}` : ""}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {!suggestion.read
              ? "Reading the mail…"
              : facts.length > 0
                ? facts.join(" · ")
                : "Flexis couldn't read the details; fill them in when you add it."}
          </Typography>
          {sameAs ? (
            <Alert severity="info" sx={{ mt: 1, py: 0 }}>
              Same role as your interview{sameAs.title ? ` “${sameAs.title}”` : ""}{" "}
              {sameAs.scheduledAt ? `on ${formatDateTime(sameAs.scheduledAt, timeZone)}` : "with no time yet"}
              {sameAs.status === "cancelled" ? " (cancelled)" : ""}. This mail most likely changes it — update that
              interview, or add it as another round.
            </Alert>
          ) : null}
          </Box>
        </Box>
        <Stack spacing={1} sx={{ minWidth: { md: 340 }, maxWidth: { md: 420 } }}>
          <FormControl size="small" fullWidth>
            <InputLabel id={`suggestion-${suggestion.id}`} shrink>
              Application
            </InputLabel>
            <Select
              labelId={`suggestion-${suggestion.id}`}
              label="Application"
              notched
              displayEmpty
              value={choice}
              onChange={(event) => setChoice(event.target.value)}
            >
              {suggestion.candidates.map((row) => (
                <MenuItem key={row.listingKey + "|" + row.profileId} value={row.listingKey + "|" + row.profileId}>
                  {rowLabel(row)}
                  {row.tab ? ` (${row.tab})` : ""} · {row.profileTitle}
                  {row.match === "close" ? " · similar name" : ""}
                </MenuItem>
              ))}
              <MenuItem value="">
                {suggestion.candidates.length === 0 ? "No matching row — choose in the next step" : "Choose in the next step"}
              </MenuItem>
            </Select>
          </FormControl>
          <Stack
            direction="row"
            sx={{ justifyContent: "flex-end", flexWrap: "wrap", gap: 1, "& .MuiButton-root": { whiteSpace: "nowrap" } }}
          >
            <Button size="small" variant="text" startIcon={<Mail size={14} />} onClick={onOpenMail}>
              Open mail
            </Button>
            <Button size="small" variant="text" color="inherit" disabled={busy} onClick={onDismiss}>
              Dismiss
            </Button>
            {sameAs ? (
              <>
                <Button size="small" variant="text" disabled={!suggestion.read} onClick={() => onAdd(chosen)}>
                  Add as another round
                </Button>
                <Button size="small" variant="contained" disabled={busy} onClick={() => onMerge(sameAs.id)}>
                  Update that interview
                </Button>
              </>
            ) : (
              <Button size="small" variant="contained" disabled={!suggestion.read} onClick={() => onAdd(chosen)}>
                Review &amp; add
              </Button>
            )}
          </Stack>
        </Stack>
      </Stack>
    </Box>
  );
}

function InterviewDialog({
  draft: initial,
  profiles,
  timeZone,
  onClose,
  onSaved,
}: {
  draft: Draft;
  profiles: { id: string; title: string }[];
  timeZone: string;
  onClose: () => void;
  onSaved: (saved?: Interview) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [rowQuery, setRowQuery] = useState("");
  const deferredRowQuery = useDeferredValue(rowQuery);
  const [error, setError] = useState<string | null>(null);
  const rowsQuery = useQuery({
    queryKey: ["job-interviews", "rows", deferredRowQuery, draft.profileId],
    queryFn: () => searchInterviewRows(deferredRowQuery, draft.profileId || null),
    enabled: !draft.manual,
    staleTime: 30_000,
  });
  const options = useMemo(() => {
    const list = rowsQuery.data ?? [];
    return draft.row && !list.some((row) => row.listingKey === draft.row!.listingKey && row.profileId === draft.row!.profileId)
      ? [draft.row, ...list]
      : list;
  }, [draft.row, rowsQuery.data]);

  const save = useMutation({
    mutationFn: () => {
      const scheduledAt = draft.when ? fromZonedInputValue(draft.when, timeZone) : null;
      if (draft.when && !scheduledAt) {
        throw new Error("Enter a valid date and time.");
      }
      const duration = Number(draft.duration);
      const request = {
        profileId: draft.profileId,
        listingKey: draft.manual ? null : (draft.row?.listingKey ?? null),
        company: draft.manual ? draft.company : null,
        position: draft.manual ? draft.position : null,
        link: draft.manual ? draft.link : null,
        title: draft.title,
        scheduledAt,
        durationMinutes: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 60,
        notes: draft.notes,
        status: draft.status,
        suggestionId: draft.suggestionId,
      };
      if (!draft.manual && !request.listingKey) {
        throw new Error("Pick the application, or switch on “Not on the profile sheet”.");
      }
      return draft.id ? updateInterview(draft.id, request) : createInterview(request);
    },
    onSuccess: (saved) => onSaved(saved),
    onError: (e) => setError(e instanceof ApiError ? (userFacingError(e) ?? e.message) : e instanceof Error ? e.message : "Couldn't save the interview."),
  });

  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogHeading
        icon={draft.id ? Pencil : CalendarPlus}
        title={draft.id ? "Edit interview" : draft.suggestionId ? "Add interview from mail" : "Add interview"}
        description="Only finished interviews count on Financial and invoices."
        onClose={onClose}
        closeDisabled={save.isPending}
      />
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1.5 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <FormControl size="small" fullWidth>
            <InputLabel id="interview-profile">Profile</InputLabel>
            <Select
              labelId="interview-profile"
              label="Profile"
              value={draft.profileId}
              onChange={(event) =>
                set({
                  profileId: event.target.value,
                  row: draft.row?.profileId === event.target.value ? draft.row : null,
                })
              }
            >
              {profiles.map((profile) => (
                <MenuItem key={profile.id} value={profile.id}>
                  {profile.title}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {draft.manual ? (
            <>
              <TextField size="small" label="Company" required value={draft.company} onChange={(e) => set({ company: e.target.value })} />
              <TextField size="small" label="Position" value={draft.position} onChange={(e) => set({ position: e.target.value })} />
              <TextField size="small" label="Job link" value={draft.link} onChange={(e) => set({ link: e.target.value })} />
            </>
          ) : (
            <Autocomplete
              size="small"
              options={options}
              value={draft.row}
              loading={rowsQuery.isFetching}
              filterOptions={(list) => list}
              isOptionEqualToValue={(a, b) => a.listingKey === b.listingKey && a.profileId === b.profileId}
              getOptionLabel={(row) => rowLabel(row)}
              getOptionKey={(row) => `${row.profileId}|${row.tab}|${row.listingKey}`}
              renderOption={(props, row) => (
                <li {...props} key={`${row.profileId}|${row.tab}|${row.listingKey}`}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {row.listingId ? `${row.listingId} · ` : ""}
                      {row.company}
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      {row.position || "—"}
                      {row.status ? ` · ${row.status}` : ""}
                      {row.tab ? ` · ${row.tab}` : ""}
                    </Typography>
                  </Box>
                </li>
              )}
              onInputChange={(_event, value, reason) => {
                if (reason === "input") {
                  setRowQuery(value);
                }
              }}
              onChange={(_event, row) => set({ row, profileId: row?.profileId ?? draft.profileId })}
              noOptionsText={rowQuery ? "No application matches" : "Type a job ID, company or position"}
              renderInput={(params) => (
                <TextField {...params} label="Application" placeholder="FX-00123, company or position" required />
              )}
            />
          )}
          <FormControlLabel
            control={<Switch checked={draft.manual} onChange={(e) => set({ manual: e.target.checked })} />}
            label="Not on the profile sheet"
          />
          <TextField
            size="small"
            label="Interview"
            placeholder="Phone screen, technical round, final…"
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              size="small"
              type="datetime-local"
              label="Date and time"
              value={draft.when}
              onChange={(e) => set({ when: e.target.value })}
              helperText={timeZone}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ flex: 2 }}
            />
            <TextField
              size="small"
              type="number"
              label="Length (min)"
              value={draft.duration}
              onChange={(e) => set({ duration: e.target.value })}
              slotProps={{ htmlInput: { min: 5, max: 1440, step: 5 } }}
              sx={{ flex: 1 }}
            />
          </Stack>
          <FormControl size="small" fullWidth>
            <InputLabel id="interview-status">Status</InputLabel>
            <Select
              labelId="interview-status"
              label="Status"
              value={draft.status}
              onChange={(e) => set({ status: e.target.value as InterviewStatus })}
            >
              <MenuItem value="not-started">Not started</MenuItem>
              <MenuItem value="finished">Finished — counted on Financial</MenuItem>
              <MenuItem value="cancelled">Cancelled — not counted</MenuItem>
            </Select>
          </FormControl>
          <TextField
            size="small"
            label="Notes"
            multiline
            minRows={2}
            value={draft.notes}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" loading={save.isPending} onClick={() => save.mutate()}>
          {draft.id ? "Save" : "Add interview"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
