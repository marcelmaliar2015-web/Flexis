import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, PowerOff, Search, Trash2, Trophy } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { engineName } from "@/features/automation/fetch/fetchUi";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { TileGrid } from "@/features/statistics/StatisticsOverviewTab";
import { bulkFetchBoards, getFetchCompanyStatistics, jobFetchCompanyStatisticsQueryKey, jobFetchRootQueryKey } from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { FetchBoardActivity, FetchBoardBulkAction, FetchLookupStats } from "@/shared/types/jobFetch";
import { Bone, DataTableFrame, ErrorState, LoadMoreFooter, NumericCell, SectionCard, SegmentedControl, StatTile, StatusChip, TableEmptyRow } from "@/ui/page";
import type { StatusTone } from "@/ui/status";

type ActivityFilter = "all" | "active" | "open" | "quiet" | "never" | "unread" | "remove";

const ACTIVITY: Record<string, { label: string; tone: StatusTone; help: string; rank: number }> = {
  active: { label: "Actively posting", tone: "green", help: "A fitting job posted recently was open in the last 7 days, or this feed added one of its jobs in the last 7 days.", rank: 0 },
  open: { label: "Fitting jobs, nothing new", tone: "sky", help: "Fitting jobs are open now, but none of them is new (all older than the preset's posted window).", rank: 1 },
  quiet: { label: "Stopped posting", tone: "amber", help: "Had fitting jobs before; nothing open fits now.", rank: 2 },
  never: { label: "Never posted fitting jobs", tone: "red", help: "Read by this feed, but no open job has ever fitted the preset (location, role, words).", rank: 3 },
  unread: { label: "Not read yet", tone: "gray", help: "This feed has not read this board yet (new, turned off, or skipped as out of region before reading).", rank: 4 },
};

function activityOf(kind: string) {
  return ACTIVITY[kind] ?? { label: kind, tone: "gray" as StatusTone, help: "", rank: 9 };
}

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

function regionsText(codes: string[]): string {
  if (codes.length === 0) return "—";
  return codes
    .map((code) => (code === "WW" ? "Worldwide" : code === "?" ? "Remote (no country)" : regionNames?.of(code) ?? code))
    .join(", ");
}

/** Statistics → Job fetch → Companies: per feed, which company boards are actively posting fitting jobs. */
export function StatisticsCompaniesView() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: jobFetchCompanyStatisticsQueryKey, queryFn: getFetchCompanyStatistics });
  const data = query.data;
  const feeds = data?.feeds ?? [];
  const [feedChoice, setFeedChoice] = useState<string | null>(null);
  const feedId = feedChoice && feeds.some((feed) => feed.id === feedChoice) ? feedChoice : (feeds.find((feed) => feed.readsBoards) ?? feeds[0])?.id ?? null;
  const feed = feeds.find((item) => item.id === feedId) ?? null;
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(100);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const when = (iso: string | null) => (iso ? formatDateTime(iso, timeZone) : "—");

  const feedBoards = useMemo(() => (data?.boards ?? []).filter((board) => board.feedId === feedId), [data, feedId]);
  const counts = useMemo(() => {
    const result: Record<string, number> = { active: 0, open: 0, quiet: 0, never: 0, unread: 0 };
    for (const board of feedBoards) result[board.activity] = (result[board.activity] ?? 0) + 1;
    return result;
  }, [feedBoards]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return feedBoards
      .filter((board) =>
        filter === "all" ? true : filter === "remove" ? board.activity === "quiet" || board.activity === "never" : board.activity === filter,
      )
      .filter((board) => term === "" || board.company.toLowerCase().includes(term) || board.token.toLowerCase().includes(term) || regionsText(board.remoteRegions).toLowerCase().includes(term))
      .sort(
        (a, b) =>
          activityOf(a.activity).rank - activityOf(b.activity).rank ||
          b.added30 - a.added30 ||
          b.matching - a.matching ||
          a.company.localeCompare(b.company),
      );
  }, [feedBoards, filter, search]);

  const visible = rows.slice(0, shown);
  const selectedIds = [...selected].filter((id) => feedBoards.some((board) => board.boardId === id));
  const allVisibleSelected = visible.length > 0 && visible.every((board) => selected.has(board.boardId));

  const mutation = useMutation({
    mutationFn: (action: FetchBoardBulkAction) => bulkFetchBoards(selectedIds, action),
    onSuccess: (result, action) => {
      setSelected(new Set());
      setConfirmRemove(false);
      setMessage({ severity: "success", text: `${result.changed.toLocaleString()} board${result.changed === 1 ? "" : "s"} ${action === "delete" ? "removed" : "turned off"}.` });
      void queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
    },
    onError: (error: Error) => setMessage({ severity: "error", text: error.message || "The change could not be saved." }),
  });

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const board of visible) {
        if (allVisibleSelected) next.delete(board.boardId);
        else next.add(board.boardId);
      }
      return next;
    });
  }

  if (query.isError && !data) {
    return (
      <SectionCard>
        <ErrorState title="Company statistics could not be loaded" message="Something went wrong while reading the company history." onRetry={() => void query.refetch()} retrying={query.isFetching} compact />
      </SectionCard>
    );
  }

  const loading = query.isPending;
  const toRemove = (counts.quiet ?? 0) + (counts.never ?? 0);
  const filterOptions: { value: ActivityFilter; label: string }[] = [
    { value: "all", label: `All ${feedBoards.length.toLocaleString()}` },
    { value: "active", label: `Actively posting ${counts.active.toLocaleString()}` },
    { value: "open", label: `Nothing new ${counts.open.toLocaleString()}` },
    { value: "quiet", label: `Stopped ${counts.quiet.toLocaleString()}` },
    { value: "never", label: `Never fits ${counts.never.toLocaleString()}` },
    { value: "unread", label: `Not read ${counts.unread.toLocaleString()}` },
  ];

  const feedCompanies = (data?.companies ?? []).filter((item) => item.feedId === feedId).sort((a, b) => b.added - a.added || b.added30 - a.added30).slice(0, 25);

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      {feeds.length > 1 ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
            Feed
          </Box>
          <SegmentedControl
            aria-label="Feed"
            value={feedId ?? ""}
            onChange={(value) => {
              setFeedChoice(value);
              setSelected(new Set());
              setShown(100);
            }}
            options={feeds.map((item) => ({ value: item.id, label: item.name }))}
          />
        </Box>
      ) : null}

      <SectionCard
        icon={<Building2 size={17} />}
        title={`Greenhouse, Lever and Ashby companies${feed ? ` · ${feed.name}` : ""}`}
        description={
          feed
            ? `How each directory company does for this feed. "Fitting" = an open job that passes the preset "${feed.presetName}" (location, role, words), ignoring age; "new" = also within the preset's posted window. Counts are from the feed's last read of each board.${feed.readsBoards ? "" : " This feed has Greenhouse, Lever and Ashby turned off, so it does not read boards."}`
            : "No feeds yet."
        }
      >
        <Box sx={{ display: "grid", gap: 2 }}>
          {loading ? (
            <Bone height={96} radius={10} />
          ) : (
            <TileGrid min={170}>
              <StatTile label="Actively posting" value={counts.active} tone="green" hint="Fitting job new in the last 7 days" />
              <StatTile label="Fitting, nothing new" value={counts.open} tone="sky" hint="Old fitting jobs still open" />
              <StatTile label="Stopped posting" value={counts.quiet} tone="amber" hint="Fitted before, nothing now" />
              <StatTile label="Never fits" value={counts.never} tone="amber" hint="No fitting job ever seen" />
              <StatTile label="Not read yet" value={counts.unread} tone="violet" hint="This feed hasn't read them" />
            </TileGrid>
          )}

          {toRemove > 0 ? (
            <Alert
              severity="warning"
              action={
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => {
                    setFilter("remove");
                    setSelected(new Set(feedBoards.filter((board) => board.activity === "quiet" || board.activity === "never").map((board) => board.boardId)));
                  }}
                >
                  Select them
                </Button>
              }
            >
              {toRemove.toLocaleString()} compan{toRemove === 1 ? "y is" : "ies are"} not posting jobs that fit this feed ({counts.quiet} stopped,{" "}
              {counts.never} never). They are candidates to turn off or remove. Boards are shared by all feeds; check another feed
              before removing one it still uses.
            </Alert>
          ) : null}

          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            <SegmentedControl
              aria-label="Activity"
              value={filter === "remove" ? "all" : filter}
              onChange={(value) => {
                setFilter(value);
                setShown(100);
              }}
              options={filterOptions}
            />
            <Box
              component="label"
              sx={{ display: "flex", alignItems: "center", gap: 0.75, border: 1, borderColor: "divider", borderRadius: "8px", px: 1, height: 32, ml: { md: "auto" }, color: "text.secondary" }}
            >
              <Search size={14} aria-hidden />
              <Box
                component="input"
                value={search}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
                placeholder="Company or country"
                aria-label="Search companies"
                sx={{ border: 0, outline: 0, bgcolor: "transparent", color: "text.primary", font: "inherit", fontSize: 13, width: 170 }}
              />
            </Box>
          </Box>
          {filter === "remove" ? (
            <Box sx={{ fontSize: 13, color: "text.secondary" }}>
              Showing companies that stopped posting or never fit.{" "}
              <Link component="button" onClick={() => setFilter("all")} sx={{ fontSize: 13, verticalAlign: "baseline" }}>
                Show all
              </Link>
            </Box>
          ) : null}

          {selectedIds.length > 0 ? (
            <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap", p: 1, borderRadius: "10px", bgcolor: "surface.subtle" }}>
              <Box sx={{ fontSize: 13, fontWeight: 600, mr: 1 }}>{selectedIds.length.toLocaleString()} selected</Box>
              <Button size="small" variant="outlined" startIcon={<PowerOff size={14} />} loading={mutation.isPending && mutation.variables === "disable"} disabled={mutation.isPending} onClick={() => mutation.mutate("disable")}>
                Turn off
              </Button>
              <Button size="small" variant="outlined" color="error" startIcon={<Trash2 size={14} />} disabled={mutation.isPending} onClick={() => setConfirmRemove(true)}>
                Remove
              </Button>
              <Button size="small" variant="text" color="inherit" disabled={mutation.isPending} onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </Box>
          ) : null}
          {message ? (
            <Alert severity={message.severity} onClose={() => setMessage(null)}>
              {message.text}
            </Alert>
          ) : null}

          <DataTableFrame maxHeight={620} footer={<LoadMoreFooter shown={visible.length} total={rows.length} onLoadMore={() => setShown((value) => value + 100)} />}>
            <Table size="small" stickyHeader aria-label="Company activity for this feed">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox size="small" checked={allVisibleSelected} indeterminate={!allVisibleSelected && visible.some((board) => selected.has(board.boardId))} onChange={toggleVisible} slotProps={{ input: { "aria-label": "Select shown companies" } }} />
                  </TableCell>
                  <TableCell>Company</TableCell>
                  <TableCell>Activity</TableCell>
                  <TableCell>Hires remotely in</TableCell>
                  <NumericCell>
                    <Tooltip title="Open jobs at the last read">
                      <span>Open</span>
                    </Tooltip>
                  </NumericCell>
                  <NumericCell>
                    <Tooltip title="Open jobs that fit the preset, ignoring age">
                      <span>Fitting</span>
                    </Tooltip>
                  </NumericCell>
                  <NumericCell>
                    <Tooltip title="Fitting jobs within the preset's posted window">
                      <span>New</span>
                    </Tooltip>
                  </NumericCell>
                  <TableCell>Last new fitting job</TableCell>
                  <NumericCell>
                    <Tooltip title="Jobs this feed added from this company: last 30 days / all time">
                      <span>Added 30d / all</span>
                    </Tooltip>
                  </NumericCell>
                  <TableCell>Last read</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableEmptyRow colSpan={10}>Loading…</TableEmptyRow>
                ) : visible.length === 0 ? (
                  <TableEmptyRow colSpan={10}>{feedBoards.length === 0 ? "The company directory is empty." : "No companies match."}</TableEmptyRow>
                ) : (
                  visible.map((board) => <ActivityRow key={board.boardId} board={board} checked={selected.has(board.boardId)} onToggle={() => toggle(board.boardId)} when={when} />)
                )}
              </TableBody>
            </Table>
          </DataTableFrame>
        </Box>
      </SectionCard>

      <SectionCard
        icon={<Trophy size={17} />}
        title={`Jobs added per company${feed ? ` · ${feed.name}` : ""}`}
        description="Top 25 companies by jobs this feed added, from every engine. Kept for a year, so it outlasts the run history."
        flush
      >
        <Table size="small" aria-label="Jobs added per company">
          <TableHead>
            <TableRow>
              <TableCell>Company</TableCell>
              <TableCell>Engine</TableCell>
              <NumericCell>Last 30 days</NumericCell>
              <NumericCell>All</NumericCell>
              <TableCell>Last added</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableEmptyRow colSpan={5}>Loading…</TableEmptyRow>
            ) : feedCompanies.length === 0 ? (
              <TableEmptyRow colSpan={5}>No jobs recorded yet. Jobs added from now on are counted here.</TableEmptyRow>
            ) : (
              feedCompanies.map((item) => (
                <TableRow key={`${item.engine}|${item.company}`} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{item.company || "—"}</TableCell>
                  <TableCell>
                    {engineName(item.engine)}
                    {item.boardProvider && item.boardProvider !== item.engine ? (
                      <Box component="span" sx={{ color: "text.secondary" }}>
                        {" "}· links to {engineName(item.boardProvider)}
                      </Box>
                    ) : null}
                  </TableCell>
                  <NumericCell>{item.added30.toLocaleString()}</NumericCell>
                  <NumericCell>{item.added.toLocaleString()}</NumericCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{when(item.lastAddedAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </SectionCard>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" } }}>
        {(["himalayas", "jobright"] as const).map((source) => (
          <LookupCard key={source} source={source} stats={data?.lookups.find((item) => item.source === source) ?? null} loading={loading} when={when} />
        ))}
      </Box>

      <Dialog open={confirmRemove} onClose={mutation.isPending ? undefined : () => setConfirmRemove(false)} maxWidth="xs" fullWidth>
        <DialogHeading icon={Trash2} tone="error" title={`Remove ${selectedIds.length.toLocaleString()} compan${selectedIds.length === 1 ? "y" : "ies"}?`} onClose={() => setConfirmRemove(false)} closeDisabled={mutation.isPending} />
        <DialogContent>
          <DialogContentText sx={{ fontSize: 14 }}>
            They leave the company directory for every feed. A removed company can come back if Himalayas or jobright sees it again;
            turn it off instead to keep it out for good.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={() => setConfirmRemove(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button variant="outlined" onClick={() => mutation.mutate("disable")} disabled={mutation.isPending}>
            Turn off instead
          </Button>
          <Button color="error" loading={mutation.isPending && mutation.variables === "delete"} disabled={mutation.isPending} onClick={() => mutation.mutate("delete")}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function ActivityRow({ board, checked, onToggle, when }: { board: FetchBoardActivity; checked: boolean; onToggle: () => void; when: (iso: string | null) => string }) {
  const meta = activityOf(board.activity);
  const regions = regionsText(board.remoteRegions);
  return (
    <TableRow hover selected={checked} sx={{ opacity: board.enabled ? 1 : 0.6 }}>
      <TableCell padding="checkbox">
        <Checkbox size="small" checked={checked} onChange={onToggle} slotProps={{ input: { "aria-label": `Select ${board.company}` } }} />
      </TableCell>
      <TableCell sx={{ fontWeight: 600, maxWidth: 240 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {board.company}
          </Box>
          <Link href={board.url} target="_blank" rel="noreferrer" aria-label={`Open ${board.company} on ${engineName(board.provider)}`} sx={{ display: "inline-flex", color: "text.secondary", flexShrink: 0 }}>
            <ExternalLink size={13} />
          </Link>
        </Box>
        <Box sx={{ fontSize: 12, fontWeight: 400, color: "text.secondary" }}>
          {engineName(board.provider)}
          {board.enabled ? "" : " · off"}
        </Box>
      </TableCell>
      <TableCell>
        <Tooltip title={meta.help}>
          <span>
            <StatusChip status={meta.label} tone={meta.tone} />
          </span>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ maxWidth: 200 }}>
        <Tooltip title={regions}>
          <Box sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13 }}>{regions}</Box>
        </Tooltip>
      </TableCell>
      <NumericCell>{board.reads === 0 ? "—" : board.open.toLocaleString()}</NumericCell>
      <NumericCell>{board.reads === 0 ? "—" : board.matching.toLocaleString()}</NumericCell>
      <NumericCell>{board.reads === 0 ? "—" : board.fresh.toLocaleString()}</NumericCell>
      <TableCell sx={{ whiteSpace: "nowrap", fontSize: 13 }}>{when(board.lastFreshAt)}</TableCell>
      <NumericCell>
        {board.added30.toLocaleString()} / {board.addedTotal.toLocaleString()}
      </NumericCell>
      <TableCell sx={{ whiteSpace: "nowrap", fontSize: 13 }}>{when(board.lastReadAt)}</TableCell>
    </TableRow>
  );
}

function LookupCard({ source, stats, loading, when }: { source: "himalayas" | "jobright"; stats: FetchLookupStats | null; loading: boolean; when: (iso: string | null) => string }) {
  const name = engineName(source);
  const hitRate = stats && stats.checked > 0 ? `${Math.round((stats.found / stats.checked) * 100)}%` : "—";
  const recent = stats?.recent ?? [];
  return (
    <SectionCard
      icon={<Search size={17} />}
      title={`Companies from ${name}`}
      description={`Companies seen in ${name} jobs: direct Greenhouse/Lever/Ashby links are added at once; the rest are looked up in the background (about one per second).`}
    >
      {loading ? (
        <Bone height={160} radius={10} />
      ) : (
        <Box sx={{ display: "grid", gap: 2 }}>
          <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>
            <Mini label="Waiting for lookup" value={stats?.queued ?? 0} />
            <Mini label="Looked up" value={stats?.checked ?? 0} />
            <Mini label="Board found" value={stats?.found ?? 0} hint={`Hit rate ${hitRate}`} />
            <Mini label="In directory" value={stats?.boardsInDirectory ?? 0} hint={`${(stats?.boardsEnabled ?? 0).toLocaleString()} on`} />
            <Mini label="Open jobs on them" value={stats?.openJobs ?? 0} />
            <Mini label="Jobs added from them" value={stats?.jobsAdded ?? 0} />
          </Box>
          {recent.length === 0 ? (
            <Box sx={{ fontSize: 13, color: "text.secondary" }}>
              Nothing yet. Turn on &quot;Add companies to the directory&quot; for {name} in a feed&apos;s engines.
            </Box>
          ) : (
            <DataTableFrame maxHeight={280}>
              <Table size="small" stickyHeader aria-label={`Recent ${name} lookups`}>
                <TableHead>
                  <TableRow>
                    <TableCell>Company</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>When</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recent.map((item) => (
                    <TableRow key={`${item.company}|${item.queuedAt}`} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{item.company}</TableCell>
                      <TableCell>
                        {item.pending ? (
                          <StatusChip status="Waiting" tone="gray" />
                        ) : item.found ? (
                          <StatusChip status={`Found on ${engineName(item.provider)}`} tone="green" />
                        ) : (
                          <StatusChip status="No board" tone="amber" />
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap", fontSize: 13 }}>{when(item.checkedAt ?? item.queuedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </DataTableFrame>
          )}
        </Box>
      )}
    </SectionCard>
  );
}

function Mini({ label, value, hint }: { label: string; value: number; hint?: ReactNode }) {
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: "10px", px: 1.25, py: 1 }}>
      <Box sx={{ fontSize: 12, color: "text.secondary" }}>{label}</Box>
      <Box sx={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value.toLocaleString()}</Box>
      {hint ? <Box sx={{ fontSize: 12, color: "text.secondary" }}>{hint}</Box> : null}
    </Box>
  );
}
