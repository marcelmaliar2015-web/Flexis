import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, styled } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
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

const CHECK: Record<Exclude<ApplicationCheck, "none">, { label: string; color: string; hint: string }> = {
  confirmed: { label: "Confirmed", color: "#1e7a46", hint: "Status is Applied and an applied mail was received." },
  "no-mail": { label: "No mail", color: "#a15c00", hint: "Status is Applied, but no applied mail matches this row." },
  "not-marked": {
    label: "Not marked",
    color: "#1757ac",
    hint: "An applied mail matches this row, but its Status isn't Applied.",
  },
};

const UNMATCHED_REASON: Record<ApplicationUnmatchedMail["reason"], string> = {
  pending: "Reading company…",
  "no-company": "Mail names no company",
  "no-row": "No row for this company",
};

const Sheet = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.palette.background.paper,
  overflow: "auto",
  maxHeight: "calc(100vh - 290px)",
  minHeight: 240,
  "& table": { borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 13 },
  "& th, & td": {
    borderRight: `1px solid ${theme.palette.divider}`,
    borderBottom: `1px solid ${theme.palette.divider}`,
    padding: "6px 10px",
    textAlign: "left",
    verticalAlign: "top",
    whiteSpace: "nowrap",
  },
  "& th": {
    position: "sticky",
    top: 0,
    zIndex: 2,
    backgroundColor: theme.palette.mode === "light" ? "#f4f5f7" : theme.palette.background.default,
    fontWeight: 600,
    fontSize: 12,
    color: theme.palette.text.secondary,
  },
  "& td.gutter, & th.gutter": {
    position: "sticky",
    left: 0,
    zIndex: 1,
    width: 44,
    textAlign: "right",
    color: theme.palette.text.secondary,
    backgroundColor: theme.palette.mode === "light" ? "#f4f5f7" : theme.palette.background.default,
    fontVariantNumeric: "tabular-nums",
    fontSize: 12,
  },
  "& th.gutter": { zIndex: 3 },
  "& tbody tr:hover td:not(.gutter)": { backgroundColor: alpha(theme.palette.primary.main, 0.04) },
  "& .wrap": { whiteSpace: "normal", minWidth: 180, maxWidth: 300 },
  "& .num": { fontVariantNumeric: "tabular-nums" },
}));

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
  const [profileId, setProfileId] = useState<string | null>(() => searchParams.get("profile"));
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
  const views: { value: View; label: string }[] = [
    { value: "all", label: "All rows" },
    { value: "applied", label: "Applied" },
    { value: "confirmed", label: "Confirmed" },
    { value: "no-mail", label: "Applied, no mail" },
    { value: "not-marked", label: "Mail, not marked Applied" },
    { value: "rejected", label: "Rejected" },
    { value: "mails", label: "Mails with no row" },
  ];

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{ alignItems: { md: "flex-end" }, justifyContent: "space-between" }}
      >
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2">
            Applications
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Your profile sheet, checked against the “applied” mails Mail Check found.
            {board?.trackingSince
              ? ` Status changes are tracked since ${formatDateTime(board.trackingSince, timeZone)}.`
              : ""}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          {board && board.profiles.length > 1 ? (
            <TextField
              select
              size="small"
              label="Profile"
              value={board.profileId ?? ""}
              onChange={(event) => setProfileId(event.target.value)}
              sx={{ minWidth: 180 }}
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
            sx={{ width: 260 }}
          />
        </Stack>
      </Stack>

      <Stack
        direction={{ xs: "column", lg: "row" }}
        spacing={1.5}
        sx={{ alignItems: { lg: "center" }, justifyContent: "space-between" }}
      >
        <ToggleButtonGroup
          exclusive
          size="small"
          value={view}
          onChange={(_event, value: View | null) => value && setView(value)}
          sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { textTransform: "none", px: 1.75, gap: 1 } }}
        >
          {views.map((filter) => (
            <ToggleButton key={filter.value} value={filter.value}>
              {filter.label}
              <Box
                component="span"
                sx={{
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 700,
                  color:
                    filter.value === "confirmed"
                      ? CHECK.confirmed.color
                      : filter.value === "no-mail"
                        ? CHECK["no-mail"].color
                        : filter.value === "not-marked"
                          ? CHECK["not-marked"].color
                          : filter.value === "rejected"
                            ? "#b3261e"
                            : "text.primary",
                }}
              >
                {board ? counts[filter.value] : "–"}
              </Box>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
          {pending > 0 ? (
            <Typography variant="caption" color="text.secondary">
              Reading company and role from {pending} new mail{pending === 1 ? "" : "s"}…
            </Typography>
          ) : null}
          {view !== "mails" ? (
            <FormControlLabel
              control={<Switch size="small" checked={includeArchive} onChange={(event) => setIncludeArchive(event.target.checked)} />}
              label={<Typography variant="body2">Archived tabs</Typography>}
            />
          ) : null}
        </Stack>
      </Stack>

      {view !== "mails" && activeFilters.length > 0 ? (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <Typography variant="body2" color="text.secondary">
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
          <Button size="small" onClick={() => setFilters({})}>
            Clear all filters
          </Button>
        </Stack>
      ) : null}

      {pending > 0 ? (
        <Alert severity="info" variant="outlined">
          Reading the company and role from {pending} of {board?.summary.mails ?? pending} applied mails (about{" "}
          {Math.max(1, Math.ceil(pending / 25) * 2)} min). Until then, Applied rows without a matched mail show
          “Checking mails…”. This page updates by itself.
        </Alert>
      ) : null}

      {boardQuery.isPending ? (
        <Box>
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} height={34} />
          ))}
        </Box>
      ) : view === "mails" ? (
        <Sheet>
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
                  <td>{mail.company || <Muted>—</Muted>}</td>
                  <td className="wrap">{mail.role || <Muted>—</Muted>}</td>
                  <td className="wrap">{mail.subject}</td>
                  <td>
                    <Typography variant="body2" sx={{ fontSize: 13, color: mail.reason === "pending" ? "text.secondary" : "#a15c00" }}>
                      {UNMATCHED_REASON[mail.reason]}
                    </Typography>
                  </td>
                </tr>
              ))}
              {mails.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <Muted>Every applied mail matches a row.</Muted>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </Sheet>
      ) : (
        <Sheet>
          <table>
            <thead>
              <tr>
                <th className="gutter" />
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
                return (
                  <tr key={`${row.tab}:${row.rowNumber}`}>
                    <td className="gutter">{rowLabel(row)}</td>
                    <td className="num">
                      {row.listingId ? (
                        <Box component="span" sx={{ display: "inline-flex", gap: 1, alignItems: "baseline" }}>
                          <Box component="span" sx={{ fontWeight: 600 }}>
                            {row.listingId}
                          </Box>
                          {row.resumeUrl ? (
                            <Link href={row.resumeUrl} target="_blank" rel="noreferrer" underline="hover" sx={{ fontSize: 12 }}>
                              Resume
                            </Link>
                          ) : null}
                        </Box>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td className="wrap">
                      {row.link ? (
                        <Link href={row.link} target="_blank" rel="noreferrer" underline="hover" sx={{ fontWeight: 600, fontSize: 13 }}>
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
                    <td>{row.salaryRange || <Muted>—</Muted>}</td>
                    <td>
                      {row.rejection ? (
                        <Tooltip
                          title={`Rejected by mail on ${formatDateTime(row.rejection.receivedAt, timeZone)}${
                            row.status && displayStatus(row) !== row.status ? ` (the sheet says ${row.status})` : ""
                          }. Click to read the mail.`}
                        >
                          <Link
                            component="button"
                            underline="hover"
                            onClick={() => openMail(row.rejection!)}
                            sx={{ fontSize: 13, fontWeight: 600, color: "#b3261e", textAlign: "left" }}
                          >
                            Rejected
                          </Link>
                        </Tooltip>
                      ) : (
                        row.status || <Muted>—</Muted>
                      )}
                    </td>
                    <td className="num">
                      {row.markedAppliedAt ? (
                        <Box component="span" sx={{ display: "inline-flex", gap: 0.75, alignItems: "baseline" }}>
                          {formatDateTime(row.markedAppliedAt, timeZone)}
                          {addedToApplied(row) !== null ? (
                            <Tooltip title="Time from when the row was added to the sheet until its Status became Applied.">
                              <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, color: "#1757ac" }}>
                                ({durationText(addedToApplied(row)!)} after added)
                              </Typography>
                            </Tooltip>
                          ) : null}
                        </Box>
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
                          <Box component="span" sx={{ display: "inline-flex", gap: 0.75, alignItems: "baseline" }}>
                          <Link
                            component="button"
                            underline="hover"
                            onClick={() => openMail(row.mail!)}
                            sx={{ fontSize: 13, textAlign: "left" }}
                          >
                            {formatDateTime(row.mail.receivedAt, timeZone)}
                            {row.mailCount > 1 ? ` (+${row.mailCount - 1} more)` : ""}
                          </Link>
                          {gapLabel(row.markedAppliedAt, row.mail.receivedAt) ? (
                            <Tooltip
                              title={
                                new Date(row.mail.receivedAt) < new Date(row.markedAppliedAt!)
                                  ? "The mail arrived before Flexis saw the Status change to Applied (Flexis checks the sheet every 5 minutes)."
                                  : "Time from the Status change to Applied until the applied mail arrived."
                              }
                            >
                              <Typography
                                component="span"
                                sx={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color:
                                    new Date(row.mail.receivedAt) < new Date(row.markedAppliedAt!)
                                      ? "#a15c00"
                                      : "text.primary",
                                }}
                              >
                                {gapLabel(row.markedAppliedAt, row.mail.receivedAt)}
                              </Typography>
                            </Tooltip>
                          ) : null}
                          </Box>
                          {notes.map((note) => (
                            <Typography key={note} variant="caption" color="text.secondary" sx={{ lineHeight: 1.3 }}>
                              {note}
                            </Typography>
                          ))}
                        </Stack>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td>
                      {waiting ? (
                        <Tooltip title="Flexis is still reading the company and role from your applied mails. This row's mail may be one of them.">
                          <span>
                            <Muted>Checking mails…</Muted>
                          </span>
                        </Tooltip>
                      ) : check ? (
                        <Tooltip title={check.hint}>
                          <Box
                            component="span"
                            sx={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 0.75,
                              fontWeight: 600,
                              color: check.color,
                            }}
                          >
                            <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: check.color }} />
                            {check.label}
                          </Box>
                        </Tooltip>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td className="gutter" />
                  <td colSpan={COLUMNS.length}>
                    <Muted>{activeFilters.length > 0 ? "No rows match these filters." : "No rows here."}</Muted>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </Sheet>
      )}

      <MailReaderDrawer target={reading} onClose={() => setReading(null)} />
    </Stack>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return (
    <Box component="span" sx={{ color: "text.disabled" }}>
      {children}
    </Box>
  );
}
