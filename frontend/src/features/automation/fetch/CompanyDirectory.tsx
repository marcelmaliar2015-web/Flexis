import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, Plus, Power, PowerOff, Search, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Note } from "@/features/automation/automationUi";
import { engineName } from "@/features/automation/fetch/fetchUi";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import {
  addFetchBoard,
  bulkFetchBoards,
  deleteFetchBoard,
  discoverFetchBoards,
  fetchErrorMessage,
  jobFetchBoardsQueryKey,
  jobFetchOverviewQueryKey,
  listFetchBoards,
  updateFetchBoard,
} from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import type { FetchBoard, FetchBoardBulkAction } from "@/shared/types/jobFetch";
import { DataTableFrame, ErrorState, NumericCell, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import type { StatusTone } from "@/ui/status";

const boardStatus: Record<string, { label: string; tone: StatusTone }> = {
  ok: { label: "OK", tone: "green" },
  "not-found": { label: "Not found", tone: "red" },
  error: { label: "Error", tone: "amber" },
  limited: { label: "Rate limited", tone: "amber" },
};

const originLabels: Record<string, string> = {
  discovered: "From my sheets",
  learned: "From a run",
  himalayas: "Via Himalayas",
  jobright: "Via jobright",
  manual: "Added by you",
};

/** "Brazil, Mexico +3" / "Worldwide" / "No remote jobs" from a board's remote regions. */
function regionsLabel(board: FetchBoard): { short: string; full: string } {
  if (!board.lastCheckedAt) return { short: "—", full: "Not read yet" };
  const regions = board.remoteRegions ?? [];
  if (regions.length === 0) return { short: "No remote jobs", full: "No remote jobs at the last read" };
  const names = regions.map((code) => (code === "WW" ? "Worldwide" : code === "?" ? "Remote (no country named)" : countryName(code)));
  const short = names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
  return { short, full: names.join(", ") };
}

const regionNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
function countryName(code: string): string {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Greenhouse / Lever / Ashby boards the ATS engines read: from the user's sheets, learned from runs, found via
 * Himalayas, or added by URL. Feeds skip boards whose remote jobs are all outside their locations (rechecked daily).
 */
export function CompanyDirectory({ canEdit, timeZone }: { canEdit: boolean; timeZone: string }) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ severity: "success" | "error" | "info"; text: string } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmRemove, setConfirmRemove] = useState(false);
  const boardsQuery = useQuery({ queryKey: jobFetchBoardsQueryKey, queryFn: listFetchBoards });

  function store(next: FetchBoard[]) {
    queryClient.setQueryData(jobFetchBoardsQueryKey, next);
    void queryClient.invalidateQueries({ queryKey: jobFetchOverviewQueryKey });
  }

  const discoverMutation = useMutation({
    mutationFn: discoverFetchBoards,
    onSuccess: (result) => {
      store(result.boards);
      setNotice({
        severity: result.added > 0 ? "success" : "info",
        text: `Found ${result.found.toLocaleString()} company board${result.found === 1 ? "" : "s"} in your sheets; added ${result.added.toLocaleString()} new.`,
      });
    },
    onError: (failure) => setNotice({ severity: "error", text: fetchErrorMessage(failure, "Could not discover boards.") }),
  });
  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => updateFetchBoard(id, enabled),
    onSuccess: (board) => store((boardsQuery.data ?? []).map((item) => (item.id === board.id ? board : item))),
    onError: (failure) => setNotice({ severity: "error", text: fetchErrorMessage(failure, "Could not update the board.") }),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFetchBoard(id),
    onSuccess: (_result, id) => store((boardsQuery.data ?? []).filter((item) => item.id !== id)),
    onError: (failure) => setNotice({ severity: "error", text: fetchErrorMessage(failure, "Could not remove the board.") }),
  });

  const bulkMutation = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: FetchBoardBulkAction }) => bulkFetchBoards(ids, action),
    onSuccess: (result, { action }) => {
      store(result.boards);
      setSelected(new Set());
      setConfirmRemove(false);
      const verb = action === "delete" ? "Removed" : action === "enable" ? "Turned on" : "Turned off";
      setNotice({ severity: "success", text: `${verb} ${result.changed.toLocaleString()} board${result.changed === 1 ? "" : "s"}.` });
    },
    onError: (failure) => setNotice({ severity: "error", text: fetchErrorMessage(failure, "Could not update the boards.") }),
  });

  const boards = useMemo(() => boardsQuery.data ?? [], [boardsQuery.data]);
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return boards
      .filter((board) => provider === "all" || board.provider === provider)
      .filter(
        (board) =>
          term === "" ||
          board.companyName.toLowerCase().includes(term) ||
          board.token.toLowerCase().includes(term) ||
          regionsLabel(board).full.toLowerCase().includes(term),
      )
      .sort((a, b) => a.companyName.localeCompare(b.companyName));
  }, [boards, provider, search]);
  const counts = (key: string) => boards.filter((board) => board.provider === key).length;
  // Selection only counts boards that still exist (a removed or re-fetched board drops out).
  const selectedIds = useMemo(() => boards.filter((board) => selected.has(board.id)).map((board) => board.id), [boards, selected]);
  const shownSelected = shown.filter((board) => selected.has(board.id)).length;
  const allShownSelected = shown.length > 0 && shownSelected === shown.length;
  const busy = bulkMutation.isPending;

  function toggleOne(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleShown(on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const board of shown) {
        if (on) next.add(board.id);
        else next.delete(board.id);
      }
      return next;
    });
  }

  function runBulk(action: FetchBoardBulkAction) {
    if (selectedIds.length > 0) bulkMutation.mutate({ ids: selectedIds, action });
  }

  return (
    <Box sx={{ display: "grid", gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <TextField select size="small" label="Provider" value={provider} onChange={(event) => setProvider(event.target.value)} sx={{ minWidth: 170 }}>
          <MenuItem value="all">All ({boards.length})</MenuItem>
          {["greenhouse", "lever", "ashby"].map((key) => (
            <MenuItem key={key} value={key}>
              {engineName(key)} ({counts(key)})
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Search"
          placeholder="Company or token"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          sx={{ flex: "1 1 200px", maxWidth: 320 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={15} aria-hidden /></InputAdornment> } }}
        />
        <Box sx={{ flex: 1 }} />
        <Button
          size="small"
          variant="outlined"
          startIcon={<Sparkles size={15} />}
          disabled={!canEdit || discoverMutation.isPending}
          loading={discoverMutation.isPending}
          onClick={() => discoverMutation.mutate()}
        >
          Discover from my sheets
        </Button>
        <Button size="small" startIcon={<Plus size={15} />} disabled={!canEdit} onClick={() => setAddOpen(true)}>
          Add company board
        </Button>
      </Box>
      {canEdit && selectedIds.length > 0 ? (
        <Box
          role="toolbar"
          aria-label="Selected boards"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            flexWrap: "wrap",
            px: 1.5,
            py: 0.75,
            borderRadius: 2,
            border: 1,
            borderColor: "primary.main",
            bgcolor: (theme) => theme.palette.action.selected,
          }}
        >
          <Box sx={{ fontSize: 13, fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>
            {selectedIds.length.toLocaleString()} selected
          </Box>
          {selectedIds.length < boards.length ? (
            <Button size="small" variant="text" onClick={() => setSelected(new Set(boards.map((board) => board.id)))} disabled={busy}>
              Select all {boards.length.toLocaleString()}
            </Button>
          ) : null}
          <Box sx={{ flex: 1 }} />
          <Button size="small" variant="outlined" startIcon={<Power size={14} />} disabled={busy} onClick={() => runBulk("enable")}>
            Turn on
          </Button>
          <Button size="small" variant="outlined" startIcon={<PowerOff size={14} />} disabled={busy} onClick={() => runBulk("disable")}>
            Turn off
          </Button>
          <Button size="small" variant="outlined" color="error" startIcon={<Trash2 size={14} />} disabled={busy} onClick={() => setConfirmRemove(true)}>
            Remove
          </Button>
          <Tooltip title="Clear selection">
            <IconButton size="small" aria-label="Clear selection" onClick={() => setSelected(new Set())} disabled={busy}>
              <X size={15} />
            </IconButton>
          </Tooltip>
        </Box>
      ) : null}
      {notice ? (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      {boardsQuery.isPending ? (
        <TableSkeleton rows={4} columns={6} />
      ) : boardsQuery.isError ? (
        <ErrorState compact message="Could not load the company directory." onRetry={() => void boardsQuery.refetch()} retrying={boardsQuery.isFetching} />
      ) : (
        <DataTableFrame maxHeight={420}>
          <Table size="small" stickyHeader sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                {canEdit ? (
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      checked={allShownSelected}
                      indeterminate={shownSelected > 0 && !allShownSelected}
                      disabled={shown.length === 0 || busy}
                      onChange={(event) => toggleShown(event.target.checked)}
                      slotProps={{ input: { "aria-label": allShownSelected ? "Unselect the boards shown" : "Select the boards shown" } }}
                    />
                  </TableCell>
                ) : null}
                <TableCell align="left">Company</TableCell>
                <TableCell align="left">Provider</TableCell>
                <TableCell align="left">Board</TableCell>
                <TableCell align="left">Hires remotely in</TableCell>
                <TableCell align="left">Origin</TableCell>
                <TableCell align="left">Last read</TableCell>
                <TableCell align="right">Open jobs</TableCell>
                <TableCell align="center">On</TableCell>
                <TableCell align="right" aria-label="Actions" />
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.length === 0 ? (
                <TableEmptyRow colSpan={canEdit ? 10 : 9}>
                  <Box sx={{ py: 3, fontSize: 13, color: "text.secondary" }}>
                    {boards.length === 0
                      ? "No company boards yet. Discover them from the links in your sheets, or add one by URL."
                      : "No boards match the filter."}
                  </Box>
                </TableEmptyRow>
              ) : (
                shown.map((board) => {
                  const status = boardStatus[board.lastStatus];
                  return (
                    <TableRow key={board.id} hover selected={selected.has(board.id)} sx={{ opacity: board.enabled ? 1 : 0.6 }}>
                      {canEdit ? (
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            checked={selected.has(board.id)}
                            disabled={busy}
                            onChange={(event) => toggleOne(board.id, event.target.checked)}
                            slotProps={{ input: { "aria-label": `Select ${board.companyName || board.token}` } }}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell align="left" sx={{ fontWeight: 600, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {board.companyName || board.token}
                      </TableCell>
                      <TableCell align="left">{engineName(board.provider)}</TableCell>
                      <TableCell align="left">
                        <Link href={board.url} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 13 }}>
                          {board.token}
                          <ExternalLink size={12} aria-hidden />
                        </Link>
                      </TableCell>
                      <TableCell align="left" sx={{ maxWidth: 200, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: 13 }}>
                        <Tooltip title={regionsLabel(board).full}>
                          <span>{regionsLabel(board).short}</span>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="left" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                        {originLabels[board.origin] ?? board.origin}
                      </TableCell>
                      <TableCell align="left">
                        {board.lastCheckedAt ? (
                          <Tooltip title={formatDateTime(board.lastCheckedAt, timeZone)}>
                            <span>{status ? <StatusChip status={status.label} tone={status.tone} /> : board.lastStatus}</span>
                          </Tooltip>
                        ) : (
                          <Box component="span" sx={{ color: "text.secondary", fontSize: 13 }}>
                            Not read yet
                          </Box>
                        )}
                      </TableCell>
                      <NumericCell>{board.lastCheckedAt ? board.lastJobCount.toLocaleString() : "—"}</NumericCell>
                      <TableCell align="center">
                        <Switch
                          size="small"
                          checked={board.enabled}
                          disabled={!canEdit || toggleMutation.isPending}
                          onChange={(event) => toggleMutation.mutate({ id: board.id, enabled: event.target.checked })}
                          slotProps={{ input: { "aria-label": `Read ${board.companyName || board.token}` } }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Remove">
                          <span>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`Remove ${board.companyName || board.token}`}
                              disabled={!canEdit || deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(board.id)}
                            >
                              <Trash2 size={15} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </DataTableFrame>
      )}
      <Note>
        Feeds can add companies on their own when you turn it on per feed (Edit feed → Company directory): from Greenhouse,
        Lever and Ashby links in a run&apos;s accepted jobs, and by looking up Himalayas companies that post jobs your preset
        wants. A feed skips companies whose remote jobs are all outside its
        locations (and ones with no open jobs), and checks them again once a day, so US companies don&apos;t slow down the
        Brazil feed. Search works on countries too (e.g. &quot;Brazil&quot;). Boards that answer &quot;not found&quot; three runs in
        a row turn themselves off. A removed board can come back on a later discovery; turn it off instead to keep it out.
      </Note>

      <Dialog open={confirmRemove} onClose={busy ? undefined : () => setConfirmRemove(false)} maxWidth="xs" fullWidth>
        <DialogHeading
          icon={Trash2}
          title={`Remove ${selectedIds.length.toLocaleString()} board${selectedIds.length === 1 ? "" : "s"}?`}
          onClose={() => setConfirmRemove(false)}
          closeDisabled={busy}
        />
        <DialogContent>
          <DialogContentText sx={{ fontSize: 14 }}>
            Their jobs stop being fetched. Boards found from your sheets can come back on the next &quot;Discover from my sheets&quot;
            {" "}— to keep them out for good, turn them off instead.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={() => setConfirmRemove(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="outlined" onClick={() => runBulk("disable")} disabled={busy}>
            Turn off instead
          </Button>
          <Button color="error" loading={busy} disabled={busy} onClick={() => runBulk("delete")}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>

      <AddBoardDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(board) => {
          const rest = boards.filter((item) => item.id !== board.id);
          store([...rest, board]);
          setNotice({ severity: "success", text: `Added ${board.companyName || board.token} (${engineName(board.provider)}, ${board.lastJobCount} open jobs).` });
          setAddOpen(false);
        }}
      />
    </Box>
  );
}

function AddBoardDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (board: FetchBoard) => void }) {
  const [url, setUrl] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => addFetchBoard(url.trim(), company.trim() || null),
    onSuccess: (board) => {
      setUrl("");
      setCompany("");
      setError(null);
      onAdded(board);
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not add the board.")),
  });

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogHeading icon={Building2} title="Add company board" description="Paste a Greenhouse, Lever or Ashby careers link. Flexis reads it once to check it." onClose={onClose} closeDisabled={mutation.isPending} />
      <DialogContent>
        <Box component="form" noValidate onSubmit={(event) => { event.preventDefault(); if (url.trim()) mutation.mutate(); }} sx={{ display: "grid", gap: 2, pt: 0.5 }}>
          <TextField
            label="Board URL"
            placeholder="https://job-boards.greenhouse.io/acme"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            autoFocus
            fullWidth
            helperText="For example jobs.lever.co/acme or jobs.ashbyhq.com/acme. A job link from the board works too."
          />
          <TextField label="Company name" value={company} onChange={(event) => setCompany(event.target.value)} fullWidth helperText="Optional. Blank = the name the board reports." />
          {error ? <Alert severity="error">{error}</Alert> : null}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button disabled={url.trim().length === 0 || mutation.isPending} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Add board
        </Button>
      </DialogActions>
    </Dialog>
  );
}
