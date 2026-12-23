import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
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
import { Building2, ExternalLink, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Note } from "@/features/automation/automationUi";
import { engineName } from "@/features/automation/fetch/fetchUi";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import {
  addFetchBoard,
  deleteFetchBoard,
  discoverFetchBoards,
  fetchErrorMessage,
  jobFetchBoardsQueryKey,
  jobFetchOverviewQueryKey,
  listFetchBoards,
  updateFetchBoard,
} from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import type { FetchBoard } from "@/shared/types/jobFetch";
import { DataTableFrame, ErrorState, NumericCell, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import type { StatusTone } from "@/ui/status";

const boardStatus: Record<string, { label: string; tone: StatusTone }> = {
  ok: { label: "OK", tone: "green" },
  "not-found": { label: "Not found", tone: "red" },
  error: { label: "Error", tone: "amber" },
  limited: { label: "Rate limited", tone: "amber" },
};

/** Greenhouse / Lever / Ashby boards the ATS engines read. Discovered from the user's sheets or added by URL. */
export function CompanyDirectory({ canEdit, timeZone }: { canEdit: boolean; timeZone: string }) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ severity: "success" | "error" | "info"; text: string } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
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

  const boards = useMemo(() => boardsQuery.data ?? [], [boardsQuery.data]);
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return boards
      .filter((board) => provider === "all" || board.provider === provider)
      .filter((board) => term === "" || board.companyName.toLowerCase().includes(term) || board.token.toLowerCase().includes(term))
      .sort((a, b) => a.companyName.localeCompare(b.companyName));
  }, [boards, provider, search]);
  const counts = (key: string) => boards.filter((board) => board.provider === key).length;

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
                <TableCell align="left">Company</TableCell>
                <TableCell align="left">Provider</TableCell>
                <TableCell align="left">Board</TableCell>
                <TableCell align="left">Origin</TableCell>
                <TableCell align="left">Last read</TableCell>
                <TableCell align="right">Open jobs</TableCell>
                <TableCell align="center">On</TableCell>
                <TableCell align="right" aria-label="Actions" />
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.length === 0 ? (
                <TableEmptyRow colSpan={8}>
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
                    <TableRow key={board.id} hover sx={{ opacity: board.enabled ? 1 : 0.6 }}>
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
                      <TableCell align="left" sx={{ color: "text.secondary" }}>
                        {board.origin === "discovered" ? "Discovered" : "Added by you"}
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
        Boards that answer &quot;not found&quot; three runs in a row turn themselves off. A removed discovered board can come
        back on the next discovery; turn it off instead to keep it out.
      </Note>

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
