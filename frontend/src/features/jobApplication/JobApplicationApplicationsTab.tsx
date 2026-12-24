import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, styled, useTheme } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { FileText, Inbox, MailCheck, Search, SearchX, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import {
  applicationsQueryKey,
  getApplications,
  type ApplicationCheck,
  type ApplicationMail,
  type ApplicationRow,
  type ApplicationUnmatchedMail,
} from "@/shared/api/applications";
import { MailReaderDrawer, type MailReaderTarget } from "@/features/mailCheck/insights/MailReaderDrawer";
import { formatDateTime } from "@/shared/time/formatTime";
import { jobLinkInfo } from "@/features/jobApplication/jobPlatform";
import { addedToApplied, durationText } from "@/features/jobApplication/applicationTiming";
import {
  BLANK,
  FilterHeader,
  describe,
  isActive,
  matchesDate,
  matchesValue,
  type ColumnFilter,
  type ColumnKind,
} from "@/features/jobApplication/ApplicationsColumnFilter";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { userFacingError } from "@/shared/api/errors";
import { EmptyState, ErrorState, StatusChip, TableSkeleton } from "@/ui/page";
import { statusColors, type StatusTone } from "@/ui/status";
import { cssTransition } from "@/ui/motion";
import { readRememberedProfile, rememberProfile } from "@/features/jobApplication/rememberedProfile";

type View = "all" | "applied" | "confirmed" | "no-mail" | "not-marked" | "rejected" | "mails";

type ColumnKey = "id" | "company" | "position" | "platform" | "salary" | "status" | "marked" | "mail" | "check";

const COLUMNS: { key: ColumnKey; label: string; kind: ColumnKind }[] = [
  { key: "id", label: "ID", kind: "values" },
  { key: "company", label: "Company", kind: "values" },
  { key: "position", label: "Position", kind: "values" },
  { key: "platform", label: "Platform", kind: "values" },
  { key: "salary", label: "Salary range", kind: "values" },
  { key: "status", label: "Status", kind: "values" },
  { key: "marked", label: "Marked Applied", kind: "date" },
  { key: "mail", label: "Applied mail received", kind: "date" },
  { key: "check", label: "Check", kind: "values" },
];

type Filters = Partial<Record<ColumnKey, ColumnFilter>>;

const CHECK: Record<Exclude<ApplicationCheck, "none">, { label: string; tone: StatusTone; hint: string }> = {
  confirmed: { label: "Confirmed", tone: "green", hint: "Status is Applied and an applied mail was received." },
  "no-mail": { label: "No mail", tone: "amber", hint: "Status is Applied, but no applied mail matches this row." },
  "not-marked": {
    label: "Not marked",
    tone: "sky",
    hint: "An applied mail matches this row, but its Status isn't Applied.",
  },
};

const UNMATCHED_REASON: Record<ApplicationUnmatchedMail["reason"], string> = {
  pending: "Reading company…",
  "no-company": "Mail names no company",
  "no-row": "No row for this company",
};

/**
 * Sheet-like table in the DataTable style: sticky header on surface.subtle, 44 px rows, hover highlight,
 * sticky row-number gutter. Plain <table> on purpose: it renders every row of the sheet (hundreds), and the
 * ADR says sheet-like tables don't animate.
 */
const Sheet = styled(Box)(({ theme }) => ({
  overflow: "auto",
  maxHeight: "calc(100vh - 300px)",
  minHeight: 280,
  "& table": { borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 13, lineHeight: "18px" },
  "& th, & td": {
    borderBottom: `1px solid ${theme.palette.divider}`,
    padding: "11px 10px",
    textAlign: "left",
    verticalAlign: "top",
    whiteSpace: "nowrap",
  },
  "& th": {
    position: "sticky",
    top: 0,
    zIndex: 2,
    padding: "9px 10px",
    verticalAlign: "bottom",
    // Long labels ("Applied mail received") wrap instead of widening the column.
    whiteSpace: "normal",
    backgroundColor: theme.palette.surface.subtle,
    fontWeight: 600,
    fontSize: 12,
    color: theme.palette.text.secondary,
  },
  "& td.gutter, & th.gutter": {
    position: "sticky",
    left: 0,
    zIndex: 1,
    width: 48,
    textAlign: "right",
    color: theme.palette.surface.tertiaryText,
    backgroundColor: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    fontVariantNumeric: "tabular-nums",
    fontSize: 12,
  },
  "& th.gutter": { zIndex: 3, backgroundColor: theme.palette.surface.subtle },
  "& tbody tr td": { transition: cssTransition("instant", "background-color") },
  "& tbody tr:hover td": { backgroundColor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.07 : 0.035) },
  "& tbody tr:hover td.gutter": { backgroundColor: theme.palette.surface.subtle },
  "& tbody tr:last-of-type td": { borderBottom: 0 },
  "& .wrap": { whiteSpace: "normal", minWidth: 160, maxWidth: 300 },
  "& .wrap.company": { minWidth: 130, maxWidth: 220 },
  "& .wrap.narrow": { minWidth: 90, maxWidth: 140 },
  "& .num": { fontVariantNumeric: "tabular-nums" },
  "& td.chip": { paddingTop: 9, paddingBottom: 9 },
}));

/** Bordered frame around the sheet with an optional footer. */
function SheetFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  return (
    <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", bgcolor: "background.paper", overflow: "hidden" }}>
      <Sheet>{children}</Sheet>
      {footer ? (
        <Box sx={{ borderTop: `1px solid ${theme.palette.divider}`, px: 2, py: 1.25, fontSize: 13, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
          {footer}
        </Box>
      ) : null}
    </Box>
  );
}

/** Segmented filter: one pill per view with its count; the selected one gets the primary tint. */
export function ViewChips<T extends string>({
  items,
  value,
  onChange,
  label = "Rows to show",
}: {
  label?: string;
  items: { value: T; label: string; count: ReactNode; tone?: StatusTone }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const mode = theme.palette.mode;
  return (
    <Box role="radiogroup" aria-label={label} sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
      {items.map((item) => {
        const selected = item.value === value;
        const tone = item.tone ? statusColors(item.tone, mode) : null;
        return (
          <ButtonBase
            key={item.value}
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(item.value)}
            sx={{
              height: 32,
              px: 1.25,
              gap: 1,
              borderRadius: "8px",
              fontSize: 13,
              fontWeight: selected ? 650 : 550,
              whiteSpace: "nowrap",
              color: selected ? "primary.main" : "text.secondary",
              bgcolor: selected ? alpha(theme.palette.primary.main, mode === "dark" ? 0.16 : 0.08) : "background.paper",
              border: `1px solid ${selected ? alpha(theme.palette.primary.main, 0.4) : theme.palette.divider}`,
              transition: cssTransition("fast", "background-color", "border-color", "color"),
              "&:hover": { color: selected ? "primary.main" : "text.primary", borderColor: selected ? undefined : theme.palette.surface.strongDivider },
              "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 2 },
            }}
          >
            {tone ? <Box component="span" aria-hidden sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: tone.solid }} /> : null}
            {item.label}
            <Box
              component="span"
              sx={{
                minWidth: 20,
                height: 18,
                px: "6px",
                borderRadius: 99,
                display: "inline-grid",
                placeItems: "center",
                fontSize: 11.5,
                fontWeight: 650,
                fontVariantNumeric: "tabular-nums",
                color: selected ? "primary.main" : "text.secondary",
                bgcolor: selected ? alpha(theme.palette.primary.main, 0.14) : theme.palette.surface.subtle,
              }}
            >
              {item.count}
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function matchNote(mail: ApplicationMail): string[] {
  const notes: string[] = [];
  if (mail.companySource === "sender") {
    notes.push("Company from sender's address");
  } else if (mail.companyMatch === "close") {
    notes.push(`Mail says “${mail.company}”`);
  }

  if (mail.roleMatch === "missing") {
    notes.push("No role in mail");
  } else if (mail.roleMatch === "different") {
    notes.push(`Role in mail: “${mail.role}”`);
  } else if (mail.roleMatch === "similar") {
    notes.push(`Similar role: “${mail.role}”`);
  }

  if (mail.tiedRows > 0) {
    notes.push(`${mail.tiedRows + 1} rows at this company fit; check`);
  }

  return notes;
}

/** "(5 min after)" / "(2 h 10 min before)": mail time relative to when Status became Applied. */
function gapLabel(markedAt: string | null, receivedAt: string): string | null {
  if (!markedAt) {
    return null;
  }

  const minutes = Math.round((new Date(receivedAt).getTime() - new Date(markedAt).getTime()) / 60_000);
  const size = Math.abs(minutes);
  let text: string;
  if (size < 1) {
    text = "same minute";
    return `(${text})`;
  } else if (size < 60) {
    text = `${size} min`;
  } else if (size < 24 * 60) {
    const hours = Math.floor(size / 60);
    const rest = size % 60;
    text = rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
  } else {
    const days = Math.floor(size / (24 * 60));
    const hours = Math.floor((size % (24 * 60)) / 60);
    text = hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  }

  return `(${text} ${minutes >= 0 ? "after" : "before"})`;
}

/** Status as the table shows it: "Rejected" once a rejection mail matches the row (the sheet is not changed). */
function displayStatus(row: ApplicationRow): string {
  return row.rejection ? "Rejected" : row.status;
}

/** The text a value column filters on (what the cell shows). */
function cellText(row: ApplicationRow, key: ColumnKey, waiting: boolean): string {
  switch (key) {
    case "id":
      return row.listingId;
    case "company":
      return row.company;
    case "position":
      return row.position;
    case "platform":
      return row.link ? (jobLinkInfo(row.link)?.platform ?? "") : "";
    case "salary":
      return row.salaryRange;
    case "status":
      return displayStatus(row);
    case "check":
      if (waiting && row.check === "no-mail") {
        return "Checking mails…";
      }
      return row.check === "none" ? "" : CHECK[row.check].label;
    default:
      return "";
  }
}

function rowLabel(row: ApplicationRow): string {
  return row.tab ? `${row.tab}·${row.rowNumber}` : String(row.rowNumber);
}

export function JobApplicationApplicationsTab() {
  const timeZone = useTimeZone();
  const [searchParams, setSearchParams] = useSearchParams();
  const [profileId, setProfileId] = useState<string | null>(() => searchParams.get("profile") ?? readRememberedProfile());
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  // Links (for example from the mail reader) open this tab on one application: ?q=FX-00123&profile=<id>.
  const linkedQuery = searchParams.get("q");
  const linkedProfile = searchParams.get("profile");
  useEffect(() => {
    if (linkedQuery === null && linkedProfile === null) {
      return;
    }
    if (linkedQuery !== null) {
      setSearch(linkedQuery);
    }
    if (linkedProfile !== null) {
      setProfileId(linkedProfile);
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("q");
      next.delete("profile");
      return next;
    }, { replace: true });
  }, [linkedQuery, linkedProfile, setSearchParams]);
  const [includeArchive, setIncludeArchive] = useState(false);
  const [reading, setReading] = useState<MailReaderTarget | null>(null);
  const [filters, setFilters] = useState<Filters>({});
  const query = useDeferredValue(search.trim().toLowerCase());

  const boardQuery = useQuery({
    queryKey: applicationsQueryKey(profileId),
    queryFn: () => getApplications(profileId),
    refetchInterval: (state) => ((state.state.data?.summary.mailsPending ?? 0) > 0 ? 30_000 : 120_000),
  });
  const board = boardQuery.data;

  const scoped = useMemo(
    () => (board?.rows ?? []).filter((row) => includeArchive || row.tab === ""),
    [board, includeArchive],
  );
  const pendingMails = board?.summary.mailsPending ?? 0;
  const passes = useMemo(() => {
    return (row: ApplicationRow, skip?: ColumnKey) =>
      COLUMNS.every(({ key, kind }) => {
        if (key === skip) {
          return true;
        }
        const filter = filters[key];
        if (!filter) {
          return true;
        }
        if (kind === "date") {
          const at = key === "marked" ? row.markedAppliedAt : (row.mail?.receivedAt ?? null);
          return matchesDate(at, filter, timeZone);
        }
        return matchesValue(cellText(row, key, pendingMails > 0), filter);
      });
  }, [filters, timeZone, pendingMails]);
  const columnFiltered = useMemo(() => scoped.filter((row) => passes(row)), [scoped, passes]);
  const activeFilters = COLUMNS.filter((column) => isActive(filters[column.key]));

  const counts = useMemo(
    () => ({
      all: columnFiltered.length,
      applied: columnFiltered.filter((row) => row.check === "confirmed" || row.check === "no-mail").length,
      confirmed: columnFiltered.filter((row) => row.check === "confirmed").length,
      "no-mail": (board?.summary.mailsPending ?? 0) > 0 ? 0 : columnFiltered.filter((row) => row.check === "no-mail").length,
      "not-marked": columnFiltered.filter((row) => row.check === "not-marked").length,
      rejected: columnFiltered.filter((row) => row.rejection).length,
      mails: board?.mailsWithoutRow.filter((mail) => mail.reason !== "pending").length ?? 0,
    }),
    [columnFiltered, board],
  );

  const inView = useMemo(
    () =>
      view === "all" || view === "mails"
        ? scoped
        : view === "applied"
          ? scoped.filter((row) => row.check === "confirmed" || row.check === "no-mail")
          : view === "rejected"
            ? scoped.filter((row) => row.rejection)
            : scoped.filter((row) => row.check === view),
    [scoped, view],
  );

  // Each column's value list: values left after the view and the *other* columns' filters, with counts.
  const options = useMemo(() => {
    const result = {} as Record<ColumnKey, { value: string; count: number }[]>;
    for (const { key, kind } of COLUMNS) {
      if (kind !== "values") {
        continue;
      }
      const tally = new Map<string, number>();
      for (const row of inView) {
        if (!passes(row, key)) {
          continue;
        }
        const text = cellText(row, key, pendingMails > 0).trim() || BLANK;
        tally.set(text, (tally.get(text) ?? 0) + 1);
      }
      result[key] = [...tally.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) =>
          a.value === BLANK ? 1 : b.value === BLANK ? -1 : a.value.localeCompare(b.value, undefined, { sensitivity: "base" }),
        );
    }
    return result;
  }, [inView, passes, pendingMails]);

  const rows = useMemo(() => {
    const filtered = inView.filter((row) => passes(row));
    if (!query) {
      return filtered;
    }

    return filtered.filter((row) =>
      [row.listingId, row.company, row.position, displayStatus(row), row.link, jobLinkInfo(row.link)?.platform ?? "", row.mail?.company ?? "", row.mail?.subject ?? ""].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [inView, passes, query]);

  const mails = useMemo(() => {
    const list = board?.mailsWithoutRow ?? [];
    if (!query) {
      return list;
    }

    return list.filter((mail) =>
      [mail.company, mail.role, mail.subject, mail.from].some((value) => value.toLowerCase().includes(query)),
    );
  }, [board, query]);

  function openMail(mail: { mailboxId: string; messageId: string; subject: string; from: string }) {
    setReading({ mailboxId: mail.mailboxId, id: mail.messageId, subject: mail.subject, from: mail.from });
  }

  const pending = board?.summary.mailsPending ?? 0;
  const views: { value: View; label: string; tone?: StatusTone }[] = [
    { value: "all", label: "All rows" },
    { value: "applied", label: "Applied", tone: "indigo" },
    { value: "confirmed", label: "Confirmed", tone: CHECK.confirmed.tone },
    { value: "no-mail", label: "Applied, no mail", tone: CHECK["no-mail"].tone },
    { value: "not-marked", label: "Mail, not marked Applied", tone: CHECK["not-marked"].tone },
    { value: "rejected", label: "Rejected", tone: "red" },
    { value: "mails", label: "Mails with no row", tone: "gray" },
  ];

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box sx={{ flex: "1 1 360px", minWidth: 0 }}>
          <Typography variant="sectionTitle" component="h2" sx={{ m: 0 }}>
            Applications
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
            Your profile sheet, checked against the “applied” mails Mail Check found.
            {board?.trackingSince
              ? ` Status changes are tracked since ${formatDateTime(board.trackingSince, timeZone)}.`
              : ""}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center", width: { xs: "100%", sm: "auto" } }}>
          {board && board.profiles.length > 1 ? (
            <TextField
              select
              size="small"
              label="Profile"
              value={board.profileId ?? ""}
              onChange={(event) => {
                setProfileId(event.target.value);
                rememberProfile(event.target.value);
              }}
              sx={{ minWidth: 180, flex: { xs: "1 1 100%", sm: "0 0 auto" } }}
            >
              {board.profiles.map((profile) => (
                <MenuItem key={profile.id} value={profile.id}>
                  {profile.title}
                </MenuItem>
              ))}
            </TextField>
          ) : null}
          <TextField
            size="small"
            placeholder="Search ID, company, role, mail…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ width: { xs: "100%", sm: 280 } }}
            slotProps={{
              htmlInput: { "aria-label": "Search applications" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} />
                  </InputAdornment>
                ),
                endAdornment: search ? (
                  <InputAdornment position="end">
                    <Box
                      component="button"
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                      sx={{ display: "grid", placeItems: "center", p: 0.25, border: 0, bgcolor: "transparent", color: "text.secondary", cursor: "pointer", borderRadius: "4px", "&:hover": { color: "text.primary" } }}
                    >
                      <X size={14} />
                    </Box>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
        </Box>
      </Box>

      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <ViewChips
          items={views.map((item) => ({ ...item, count: board ? counts[item.value] : "–" }))}
          value={view}
          onChange={setView}
        />
        <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
          {pending > 0 ? (
            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 12.5, color: "text.secondary" }}>
              <CircularProgress size={12} thickness={5} color="inherit" />
              Reading {pending} new mail{pending === 1 ? "" : "s"}…
            </Box>
          ) : null}
          {view !== "mails" ? (
            <FormControlLabel
              sx={{ mr: 0 }}
              control={<Switch size="small" checked={includeArchive} onChange={(event) => setIncludeArchive(event.target.checked)} />}
              label={<Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>Archived tabs</Typography>}
            />
          ) : null}
        </Box>
      </Box>

      {view !== "mails" && activeFilters.length > 0 ? (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <Typography variant="body2" sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
            Showing {rows.length} of {inView.length} rows
          </Typography>
          {activeFilters.map((column) => (
            <Chip
              key={column.key}
              size="small"
              color="primary"
              variant="outlined"
              label={`${column.label}: ${describe(filters[column.key]!, column.kind)}`}
              onDelete={() => setFilters((current) => ({ ...current, [column.key]: undefined }))}
              sx={{ maxWidth: 360 }}
            />
          ))}
          <Button size="small" variant="text" onClick={() => setFilters({})}>
            Clear all filters
          </Button>
        </Stack>
      ) : null}

      {pending > 0 ? (
        <Alert severity="info">
          Reading the company and role from {pending} of {board?.summary.mails ?? pending} applied mails (about{" "}
          {Math.max(1, Math.ceil(pending / 25) * 2)} min). Until then, Applied rows without a matched mail show
          “Checking mails…”. This page updates by itself.
        </Alert>
      ) : null}

      {boardQuery.isPending ? (
        <SheetFrame>
          <TableSkeleton rows={8} columns={7} />
        </SheetFrame>
      ) : boardQuery.isError && !board ? (
        <SheetFrame>
          <ErrorState
            message="The applications couldn't be loaded."
            detail={userFacingError(boardQuery.error) ?? undefined}
            onRetry={() => void boardQuery.refetch()}
            retrying={boardQuery.isFetching}
            compact
          />
        </SheetFrame>
      ) : view === "mails" ? (
        <SheetFrame footer={mails.length > 0 ? `${mails.length.toLocaleString()} mail${mails.length === 1 ? "" : "s"}` : undefined}>
          <table>
            <thead>
              <tr>
                <th>Mail received</th>
                <th>Company in mail</th>
                <th>Role in mail</th>
                <th>Subject</th>
                <th>Why it has no row</th>
              </tr>
            </thead>
            <tbody>
              {mails.map((mail) => (
                <tr key={`${mail.mailboxId}:${mail.messageId}`}>
                  <td className="num">
                    <Link component="button" underline="hover" onClick={() => openMail(mail)} sx={{ fontSize: 13 }}>
                      {formatDateTime(mail.receivedAt, timeZone)}
                    </Link>
                  </td>
                  <td>{mail.company ? <Box component="span" sx={{ fontWeight: 600 }}>{mail.company}</Box> : <Muted>—</Muted>}</td>
                  <td className="wrap">{mail.role || <Muted>—</Muted>}</td>
                  <td className="wrap">{mail.subject}</td>
                  <td className="chip">
                    <StatusChip status={UNMATCHED_REASON[mail.reason]} tone={mail.reason === "pending" ? "gray" : "amber"} plain={mail.reason === "pending"} />
                  </td>
                </tr>
              ))}
              {mails.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ whiteSpace: "normal" }}>
                    <EmptyState
                      compact
                      animated={false}
                      icon={query ? SearchX : MailCheck}
                      title={query ? "No mails match your search" : "Every applied mail matches a row"}
                      description={query ? "Try a different company, role or subject." : "Nothing to reconcile right now."}
                    />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </SheetFrame>
      ) : (
        <SheetFrame
          footer={
            rows.length > 0
              ? rows.length === inView.length
                ? `${rows.length.toLocaleString()} row${rows.length === 1 ? "" : "s"}`
                : `Showing ${rows.length.toLocaleString()} of ${inView.length.toLocaleString()} rows`
              : undefined
          }
        >
          <table>
            <thead>
              <tr>
                <th className="gutter" aria-label="Sheet row" />
                {COLUMNS.map((column) => (
                  <th key={column.key}>
                    <FilterHeader
                      label={column.label}
                      kind={column.kind}
                      filter={filters[column.key]}
                      options={options[column.key]}
                      timeZone={timeZone}
                      onChange={(next) => setFilters((current) => ({ ...current, [column.key]: next }))}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const waiting = pending > 0 && row.check === "no-mail";
                const check = row.check === "none" || waiting ? null : CHECK[row.check];
                const notes = row.mail ? matchNote(row.mail) : [];
                const linkInfo = row.link ? jobLinkInfo(row.link) : null;
                const mailEarly = row.mail && row.markedAppliedAt ? new Date(row.mail.receivedAt) < new Date(row.markedAppliedAt) : false;
                return (
                  <tr key={`${row.tab}:${row.rowNumber}`}>
                    <td className="gutter">{rowLabel(row)}</td>
                    <td className="num">
                      {row.listingId ? (
                        <Box component="span" sx={{ display: "inline-flex", flexDirection: "column", gap: 0.25, alignItems: "flex-start" }}>
                          <Box component="span" sx={{ fontWeight: 600 }}>
                            {row.listingId}
                          </Box>
                          {row.resumeUrl ? (
                            <Tooltip title="Open resume">
                              <Link
                                href={row.resumeUrl}
                                target="_blank"
                                rel="noreferrer"
                                underline="none"
                                aria-label={`Resume for ${row.listingId}`}
                                sx={{ display: "inline-flex", alignItems: "center", gap: 0.4, fontSize: 12, fontWeight: 550 }}
                              >
                                <FileText size={13} />
                                Resume
                              </Link>
                            </Tooltip>
                          ) : null}
                        </Box>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="wrap company">
                      {row.link ? (
                        <Link href={row.link} target="_blank" rel="noreferrer" underline="hover" sx={{ fontWeight: 600, fontSize: 13, color: "text.primary" }}>
                          {row.company}
                        </Link>
                      ) : (
                        <Box component="span" sx={{ fontWeight: 600 }}>
                          {row.company}
                        </Box>
                      )}
                    </td>
                    <td className="wrap">{row.position}</td>
                    <td>
                      {linkInfo ? (
                        linkInfo.known ? (
                          linkInfo.platform
                        ) : (
                          <Box component="span" sx={{ color: "text.secondary" }}>
                            {linkInfo.platform}
                          </Box>
                        )
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="num wrap narrow">{row.salaryRange || <Muted>—</Muted>}</td>
                    <td className="chip">
                      {row.rejection ? (
                        <Tooltip
                          title={`Rejected by mail on ${formatDateTime(row.rejection.receivedAt, timeZone)}${
                            row.status && displayStatus(row) !== row.status ? ` (the sheet says ${row.status})` : ""
                          }. Click to read the mail.`}
                        >
                          <ButtonBase
                            onClick={() => openMail(row.rejection!)}
                            aria-label="Rejected, read the rejection mail"
                            sx={{ borderRadius: "6px", "&:hover": { filter: "brightness(0.97)" } }}
                          >
                            <StatusChip status="Rejected" />
                          </ButtonBase>
                        </Tooltip>
                      ) : row.status ? (
                        <StatusChip status={row.status} />
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="num">
                      {row.markedAppliedAt ? (
                        <Stack spacing={0.25}>
                          <span>{formatDateTime(row.markedAppliedAt, timeZone)}</span>
                          {addedToApplied(row) !== null ? (
                            <Tooltip title="Time from when the row was added to the sheet until its Status became Applied.">
                              <Typography component="span" sx={{ fontSize: 12, fontWeight: 550, color: "primary.main", width: "fit-content", whiteSpace: "normal", maxWidth: 170 }}>
                                {durationText(addedToApplied(row)!)} after added
                              </Typography>
                            </Tooltip>
                          ) : null}
                        </Stack>
                      ) : row.appliedBeforeTracking ? (
                        <Tooltip title="This row was already Applied when Flexis started tracking Status changes.">
                          <span>
                            <Muted>Before tracking</Muted>
                          </span>
                        </Tooltip>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="num">
                      {row.mail ? (
                        <Stack spacing={0.25}>
                          <Link
                            component="button"
                            underline="hover"
                            onClick={() => openMail(row.mail!)}
                            sx={{ fontSize: 13, textAlign: "left", width: "fit-content" }}
                          >
                            {formatDateTime(row.mail.receivedAt, timeZone)}
                          </Link>
                          {row.mailCount > 1 ? (
                            <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
                              +{row.mailCount - 1} more mail{row.mailCount > 2 ? "s" : ""}
                            </Typography>
                          ) : null}
                          {gapLabel(row.markedAppliedAt, row.mail.receivedAt) ? (
                            <Tooltip
                              title={
                                mailEarly
                                  ? "The mail arrived before Flexis saw the Status change to Applied (Flexis checks the sheet every 5 minutes)."
                                  : "Time from the Status change to Applied until the applied mail arrived."
                              }
                            >
                              <Typography
                                component="span"
                                sx={{ fontSize: 12, fontWeight: 550, width: "fit-content", whiteSpace: "normal", maxWidth: 170, color: mailEarly ? "warning.main" : "text.secondary" }}
                              >
                                {gapLabel(row.markedAppliedAt, row.mail.receivedAt)}
                              </Typography>
                            </Tooltip>
                          ) : null}
                          {notes.map((note) => (
                            <Typography key={note} variant="caption" sx={{ color: "text.secondary", lineHeight: 1.35, maxWidth: 180, whiteSpace: "normal" }}>
                              {note}
                            </Typography>
                          ))}
                        </Stack>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="chip">
                      {waiting ? (
                        <Tooltip title="Flexis is still reading the company and role from your applied mails. This row's mail may be one of them.">
                          <span>
                            <StatusChip status="Checking mails…" tone="gray" plain />
                          </span>
                        </Tooltip>
                      ) : check ? (
                        <Tooltip title={check.hint}>
                          <span>
                            <StatusChip status={check.label} tone={check.tone} />
                          </span>
                        </Tooltip>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td className="gutter" />
                  <td colSpan={COLUMNS.length} style={{ whiteSpace: "normal" }}>
                    <Box sx={{ position: "sticky", left: 48, width: "min(100%, calc(100vw - 120px))" }}>
                      <EmptyState
                        compact
                        animated={false}
                        icon={activeFilters.length > 0 || query ? SearchX : Inbox}
                        title={activeFilters.length > 0 || query ? "No rows match" : "No rows here"}
                        description={
                          activeFilters.length > 0
                            ? "No rows match these filters. Clear a filter to see more."
                            : query
                              ? "Try a different ID, company, role or mail."
                              : "Rows from your profile sheet show up here."
                        }
                        action={
                          activeFilters.length > 0 ? (
                            <Button variant="outlined" size="small" onClick={() => setFilters({})}>
                              Clear all filters
                            </Button>
                          ) : undefined
                        }
                      />
                    </Box>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </SheetFrame>
      )}

      <MailReaderDrawer target={reading} onClose={() => setReading(null)} />
    </Stack>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ color: "text.disabled" }}>
      {children}
    </Box>
  );
}
