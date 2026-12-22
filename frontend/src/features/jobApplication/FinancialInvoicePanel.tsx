import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  getJobInvoiceDraft,
  jobFinancialQueryKey,
  jobInvoiceQueryKey,
  jobInvoicesQueryKey,
  listJobInvoices,
  payJobInvoice,
  undoJobInvoice,
} from "@/shared/api/financial";
import { formatCount, formatPrice, formatRate } from "@/features/jobApplication/financialUi";
import { formatDateTime, formatFullDate } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobInvoice, JobInvoiceLine } from "@/shared/types/jobApplication";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  overflow: "hidden",
}));

const AmountBand = styled(Box)(({ theme }) => ({
  padding: theme.spacing(2.5, 3),
  borderBottom: `1px solid ${theme.palette.divider}`,
  background: `linear-gradient(180deg, ${theme.palette.action.hover} 0%, transparent 100%)`,
}));

function money(value: number): string {
  return `${value < 0 ? "−" : ""}$${formatPrice(Math.abs(value))}`;
}

function signed(value: number): string {
  return value < 0 ? `−${formatCount(Math.abs(value))}` : formatCount(value);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function periodLabel(periodStart: string | null, end: string | null, timeZone: string): string {
  const to = end ? formatDateTime(end, timeZone) : "now";
  return periodStart ? `${formatDateTime(periodStart, timeZone)} – ${to}` : `Start – ${to}`;
}

function LineTable({ lines, total, dense }: { lines: JobInvoiceLine[]; total: number; dense?: boolean }) {
  return (
    <TableContainer>
      <Table size="small" sx={dense ? undefined : { "& td, & th": { py: 1.1 } }}>
        <TableHead>
          <TableRow>
            <TableCell>Profile</TableCell>
            <TableCell align="right">Applied</TableCell>
            <TableCell align="right">Rate</TableCell>
            <TableCell align="right">Interviews</TableCell>
            <TableCell align="right">Bonus</TableCell>
            <TableCell align="right">Amount</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {lines.map((line) => (
            <TableRow key={line.profileId} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {line.profileTitle}
                </Typography>
              </TableCell>
              <TableCell align="right">
                {signed(line.applied)}
                <Typography component="div" variant="caption" color="text.secondary">
                  {money(line.appliedAmount)}
                </Typography>
              </TableCell>
              <TableCell align="right">${formatRate(line.applyRate)}</TableCell>
              <TableCell align="right">
                {signed(line.interviews)}
                <Typography component="div" variant="caption" color="text.secondary">
                  {money(line.interviewAmount)}
                </Typography>
              </TableCell>
              <TableCell align="right">${formatRate(line.bonusRate)}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>
                {money(line.amount)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell colSpan={5} sx={{ fontWeight: 700, borderBottom: 0 }}>
              Total
            </TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, borderBottom: 0, fontSize: "1rem" }}>
              {money(total)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function printInvoice(invoice: JobInvoice, timeZone: string) {
  const rows = invoice.lines
    .map(
      (line) => `<tr><td>${escapeHtml(line.profileTitle)}</td><td class="n">${signed(line.applied)} × $${formatRate(line.applyRate)}</td><td class="n">${signed(line.interviews)} × $${formatRate(line.bonusRate)}</td><td class="n">${money(line.amount)}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice #${invoice.number}</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#0E2744;margin:48px;}h1{margin:0;font-size:28px}
.muted{color:#5b6b7f}table{width:100%;border-collapse:collapse;margin-top:28px}th,td{padding:10px 8px;border-bottom:1px solid #e3e6ea;text-align:left}
th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#5b6b7f}.n{text-align:right}.total td{font-weight:700;font-size:18px;border-bottom:0}
.badge{display:inline-block;padding:4px 10px;border-radius:12px;background:${invoice.voidedAt ? "#fdecea;color:#a12622" : "#e7f4ec;color:#1e6b3a"};font-weight:600;font-size:12px}</style></head>
<body><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><h1>Invoice #${invoice.number}</h1>
<div class="muted">Period: ${escapeHtml(periodLabel(invoice.periodStart, invoice.paidAt, timeZone))}</div>
<div class="muted">Paid: ${escapeHtml(formatDateTime(invoice.paidAt, timeZone))}</div></div>
<span class="badge">${invoice.voidedAt ? "Undone" : "Paid"}</span></div>
<table><thead><tr><th>Profile</th><th class="n">Applied × rate</th><th class="n">Interviews × bonus</th><th class="n">Amount</th></tr></thead>
<tbody>${rows}<tr class="total"><td colspan="3">Total</td><td class="n">${money(invoice.amount)}</td></tr></tbody></table>
${invoice.note ? `<p class="muted" style="margin-top:24px">Note: ${escapeHtml(invoice.note)}</p>` : ""}
<script>window.onload=function(){window.print()}</script></body></html>`;
  const win = window.open("", "_blank", "width=860,height=900");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

function InvoiceDialog({
  invoice,
  onClose,
  timeZone,
}: {
  invoice: JobInvoice | null;
  onClose: () => void;
  timeZone: string;
}) {
  return (
    <Dialog open={invoice !== null} onClose={onClose} maxWidth="md" fullWidth>
      {invoice ? (
        <>
          <DialogTitle>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <span>Invoice #{invoice.number}</span>
              <Chip
                size="small"
                color={invoice.voidedAt ? "default" : "success"}
                variant={invoice.voidedAt ? "outlined" : "filled"}
                label={invoice.voidedAt ? "Undone" : "Paid"}
              />
            </Stack>
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={4}>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Amount
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {money(invoice.amount)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Period
                  </Typography>
                  <Typography variant="body2">{periodLabel(invoice.periodStart, invoice.paidAt, timeZone)}</Typography>
                </Box>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Paid
                  </Typography>
                  <Typography variant="body2">{formatDateTime(invoice.paidAt, timeZone)}</Typography>
                  {invoice.voidedAt ? (
                    <Typography variant="caption" color="text.secondary">
                      Undone {formatDateTime(invoice.voidedAt, timeZone)}
                    </Typography>
                  ) : null}
                </Box>
              </Stack>
              <LineTable lines={invoice.lines} total={invoice.amount} dense />
              {invoice.note ? (
                <Typography variant="body2" color="text.secondary">
                  Note: {invoice.note}
                </Typography>
              ) : null}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => printInvoice(invoice, timeZone)}>Print / Save PDF</Button>
            <Button variant="contained" onClick={onClose}>
              Close
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

export function FinancialInvoicePanel() {
  const queryClient = useQueryClient();
  const timeZone = useTimeZone();
  const draftQuery = useQuery({ queryKey: jobInvoiceQueryKey, queryFn: getJobInvoiceDraft });
  const historyQuery = useQuery({ queryKey: jobInvoicesQueryKey, queryFn: listJobInvoices });
  const [payOpen, setPayOpen] = useState(false);
  const [note, setNote] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState<JobInvoice | null>(null);
  const [viewing, setViewing] = useState<JobInvoice | null>(null);
  const [undoTarget, setUndoTarget] = useState<JobInvoice | null>(null);

  const draft = draftQuery.data;
  const invoices = historyQuery.data ?? [];
  const hasNew = (draft?.lines ?? []).some((line) => line.applied !== 0 || line.interviews !== 0);
  const hasNegative = (draft?.lines ?? []).some((line) => line.applied < 0 || line.interviews < 0);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: jobFinancialQueryKey });
  }

  const payMutation = useMutation({
    mutationFn: () => payJobInvoice(draft?.total ?? 0, note),
    onSuccess: async (invoice) => {
      setPayOpen(false);
      setNote("");
      setPayError(null);
      setJustPaid(invoice);
      await refresh();
    },
    onError: async (error) => {
      setPayError(errorText(error));
      await draftQuery.refetch();
    },
  });

  const undoMutation = useMutation({
    mutationFn: (invoice: JobInvoice) => undoJobInvoice(invoice.id),
    onSuccess: async () => {
      setUndoTarget(null);
      setJustPaid(null);
      await refresh();
    },
  });

  return (
    <Stack spacing={2}>
      <Panel>
        <AmountBand>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            sx={{ alignItems: { md: "center" }, justifyContent: "space-between" }}
          >
            <Stack spacing={0.5}>
              <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.2 }}>
                {draft ? `Open invoice #${draft.number}` : "Open invoice"}
              </Typography>
              {draftQuery.isPending ? (
                <Skeleton width={180} height={52} />
              ) : (
                <Typography variant="h3" component="p" sx={{ fontWeight: 700, letterSpacing: "-0.02em" }}>
                  {money(draft?.total ?? 0)}
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary">
                {draft
                  ? draft.periodStart
                    ? `Amount due for work since ${formatDateTime(draft.periodStart, timeZone)}, when invoice #${draft.number - 1} was paid.`
                    : "Amount due for all work so far. No invoice has been paid yet."
                  : "Loading what you owe…"}
              </Typography>
              {draft ? (
                <Stack direction="row" spacing={1} sx={{ pt: 0.5, flexWrap: "wrap", rowGap: 1 }}>
                  <Chip size="small" label={`${signed(draft.applied)} applied`} />
                  <Chip size="small" label={`${signed(draft.interviews)} interview${Math.abs(draft.interviews) === 1 ? "" : "s"}`} />
                  {draft.paidCount > 0 ? (
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`Paid so far ${money(draft.paidTotal)} · ${draft.paidCount} invoice${draft.paidCount === 1 ? "" : "s"}`}
                    />
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
            <Stack spacing={0.75} sx={{ alignItems: { md: "flex-end" } }}>
              <Button
                variant="contained"
                size="large"
                disabled={!draft || !hasNew || payMutation.isPending}
                onClick={() => {
                  setPayError(null);
                  setPayOpen(true);
                }}
                sx={{ minWidth: 200, py: 1.25 }}
              >
                {draft && hasNew ? `Pay ${money(draft.total)}` : "Nothing to pay"}
              </Button>
              {draft?.lastPaidAt ? (
                <Typography variant="caption" color="text.secondary">
                  Last paid {money(draft.lastPaidAmount)} on {formatFullDate(draft.lastPaidAt, timeZone)}
                </Typography>
              ) : null}
            </Stack>
          </Stack>
        </AmountBand>

        {justPaid ? (
          <Alert
            severity="success"
            sx={{ borderRadius: 0 }}
            onClose={() => setJustPaid(null)}
            action={
              <Button color="inherit" size="small" onClick={() => setUndoTarget(justPaid)}>
                Undo
              </Button>
            }
          >
            Invoice #{justPaid.number} paid ({money(justPaid.amount)}). The new invoice starts from $0.00.
          </Alert>
        ) : null}

        {draft && draft.lines.length > 0 ? (
          <Box sx={{ px: 1, pb: 1 }}>
            <LineTable lines={draft.lines} total={draft.total} />
            {hasNegative ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 1, pt: 1 }}>
                A negative number means something already billed changed since (an Applied Status was cleared, or a
                finished interview was cancelled or deleted). It is taken off this invoice.
              </Typography>
            ) : null}
          </Box>
        ) : draft ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 3 }}>
            No profiles in the pipeline yet.
          </Typography>
        ) : null}
      </Panel>

      <Panel>
        <Stack
          direction="row"
          sx={{ px: 2.5, py: 1.75, alignItems: "center", justifyContent: "space-between" }}
        >
          <Stack spacing={0.25}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Invoice history
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Every paid invoice. Open one to see its lines or print it. The latest can be undone.
            </Typography>
          </Stack>
        </Stack>
        <Divider />
        {historyQuery.isPending ? (
          <Box sx={{ p: 2 }}>
            <Skeleton height={36} />
            <Skeleton height={36} />
          </Box>
        ) : invoices.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
            No invoices yet. When you pay the open invoice, it shows up here.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Invoice</TableCell>
                  <TableCell>Period</TableCell>
                  <TableCell>Paid</TableCell>
                  <TableCell align="right">Applied</TableCell>
                  <TableCell align="right">Interviews</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow
                    key={invoice.id}
                    hover
                    onClick={() => setViewing(invoice)}
                    sx={{ cursor: "pointer", opacity: invoice.voidedAt ? 0.6 : 1 }}
                  >
                    <TableCell>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          #{invoice.number}
                        </Typography>
                        <Chip
                          size="small"
                          color={invoice.voidedAt ? "default" : "success"}
                          variant={invoice.voidedAt ? "outlined" : "filled"}
                          label={invoice.voidedAt ? "Undone" : "Paid"}
                        />
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {periodLabel(invoice.periodStart, invoice.paidAt, timeZone)}
                      </Typography>
                    </TableCell>
                    <TableCell>{formatDateTime(invoice.paidAt, timeZone)}</TableCell>
                    <TableCell align="right">{signed(invoice.applied)}</TableCell>
                    <TableCell align="right">{signed(invoice.interviews)}</TableCell>
                    <TableCell
                      align="right"
                      sx={{ fontWeight: 600, textDecoration: invoice.voidedAt ? "line-through" : undefined }}
                    >
                      {money(invoice.amount)}
                    </TableCell>
                    <TableCell align="right" onClick={(event) => event.stopPropagation()}>
                      <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                        <Button size="small" onClick={() => setViewing(invoice)}>
                          View
                        </Button>
                        {invoice.canUndo ? (
                          <Button size="small" color="warning" onClick={() => setUndoTarget(invoice)}>
                            Undo
                          </Button>
                        ) : null}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>

      <Dialog open={payOpen} onClose={() => !payMutation.isPending && setPayOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Pay invoice #{draft?.number}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Box sx={{ textAlign: "center", py: 1 }}>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>
                {money(draft?.total ?? 0)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {signed(draft?.applied ?? 0)} applied · {signed(draft?.interviews ?? 0)} interviews
              </Typography>
            </Box>
            {payError ? <Alert severity="warning">{payError}</Alert> : null}
            <TextField
              label="Note (optional)"
              placeholder="e.g. PayPal reference"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              size="small"
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <Typography variant="body2" color="text.secondary">
              This records the invoice as paid and starts a new one from $0.00. If it was a mistake, you can undo it
              from Invoice history.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayOpen(false)} disabled={payMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => payMutation.mutate()}
            disabled={payMutation.isPending || !hasNew}
          >
            {payMutation.isPending ? "Paying…" : `Mark ${money(draft?.total ?? 0)} as paid`}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={undoTarget !== null} onClose={() => !undoMutation.isPending && setUndoTarget(null)} maxWidth="xs">
        <DialogTitle>Undo invoice #{undoTarget?.number}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Its {money(undoTarget?.amount ?? 0)} goes back on the open invoice. The invoice stays in the history,
            marked Undone.
          </Typography>
          {undoMutation.isError ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {errorText(undoMutation.error)}
            </Alert>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUndoTarget(null)} disabled={undoMutation.isPending}>
            Keep it
          </Button>
          <Button
            color="warning"
            variant="contained"
            disabled={undoMutation.isPending}
            onClick={() => undoTarget && undoMutation.mutate(undoTarget)}
          >
            Undo payment
          </Button>
        </DialogActions>
      </Dialog>

      <InvoiceDialog invoice={viewing} onClose={() => setViewing(null)} timeZone={timeZone} />
    </Stack>
  );
}
