import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, History, Printer, ReceiptText, RotateCcw, Wallet } from "lucide-react";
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
import { ConfirmDialog, DetailList, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { formatDateTime, formatFullDate } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobInvoice, JobInvoiceLine } from "@/shared/types/jobApplication";
import { Bone, DataTableFrame, EmptyState, ErrorState, NumericCell, PrimaryCell, SectionCard, StatusChip, TableSkeleton } from "@/ui/page";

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

function LineTable({ lines, total }: { lines: JobInvoiceLine[]; total: number }) {
  const theme = useTheme();
  return (
    <DataTableFrame>
      <Table size="small" sx={{ minWidth: 620 }}>
        <TableHead>
          <TableRow>
            <TableCell align="left">Profile</TableCell>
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
              <PrimaryCell sx={{ maxWidth: 260 }}>{line.profileTitle}</PrimaryCell>
              <NumericCell>
                {signed(line.applied)}
                <Box sx={{ fontSize: 12, color: "text.secondary" }}>{money(line.appliedAmount)}</Box>
              </NumericCell>
              <NumericCell sx={{ color: "text.secondary" }}>${formatRate(line.applyRate)}</NumericCell>
              <NumericCell>
                {signed(line.interviews)}
                <Box sx={{ fontSize: 12, color: "text.secondary" }}>{money(line.interviewAmount)}</Box>
              </NumericCell>
              <NumericCell sx={{ color: "text.secondary" }}>${formatRate(line.bonusRate)}</NumericCell>
              <NumericCell sx={{ fontWeight: 650 }}>{money(line.amount)}</NumericCell>
            </TableRow>
          ))}
          <TableRow sx={{ bgcolor: theme.palette.surface.subtle, "&:hover": { bgcolor: theme.palette.surface.subtle } }}>
            <TableCell align="left" colSpan={5} sx={{ fontWeight: 700, borderBottom: 0 }}>
              Total
            </TableCell>
            <NumericCell sx={{ fontWeight: 700, borderBottom: 0, fontSize: 15 }}>{money(total)}</NumericCell>
          </TableRow>
        </TableBody>
      </Table>
    </DataTableFrame>
  );
}

function InvoiceStatus({ invoice }: { invoice: JobInvoice }) {
  return invoice.voidedAt ? <StatusChip status="Undone" tone="gray" /> : <StatusChip status="Paid" tone="green" />;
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
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#0f1222;margin:48px;}h1{margin:0;font-size:28px}
.muted{color:#5b6078}table{width:100%;border-collapse:collapse;margin-top:28px}th,td{padding:10px 8px;border-bottom:1px solid #e6e8f0;text-align:left}
th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#5b6078}.n{text-align:right}.total td{font-weight:700;font-size:18px;border-bottom:0}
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
          <DialogHeading
            icon={ReceiptText}
            title={
              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
                Invoice #{invoice.number}
                <InvoiceStatus invoice={invoice} />
              </Box>
            }
            description={periodLabel(invoice.periodStart, invoice.paidAt, timeZone)}
            onClose={onClose}
          />
          <DialogContent>
            <Box sx={{ display: "grid", gap: 2.5 }}>
              <DetailList
                columns={3}
                items={[
                  {
                    label: "Amount",
                    value: (
                      <Box component="span" sx={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", textDecoration: invoice.voidedAt ? "line-through" : undefined }}>
                        {money(invoice.amount)}
                      </Box>
                    ),
                  },
                  { label: "Period", value: periodLabel(invoice.periodStart, invoice.paidAt, timeZone) },
                  {
                    label: "Paid",
                    value: (
                      <>
                        {formatDateTime(invoice.paidAt, timeZone)}
                        {invoice.voidedAt ? (
                          <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>Undone {formatDateTime(invoice.voidedAt, timeZone)}</Box>
                        ) : null}
                      </>
                    ),
                  },
                ]}
              />
              <LineTable lines={invoice.lines} total={invoice.amount} />
              {invoice.note ? (
                <Typography variant="body2" color="textSecondary">
                  Note: {invoice.note}
                </Typography>
              ) : null}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" startIcon={<Printer size={16} />} onClick={() => printInvoice(invoice, timeZone)}>
              Print / Save PDF
            </Button>
            <Button onClick={onClose}>Close</Button>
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
    <Box sx={{ display: "grid", gap: 3 }}>
      <OpenInvoiceCard
        draft={draft}
        loading={draftQuery.isPending}
        error={draftQuery.isError && !draft ? errorText(draftQuery.error) : null}
        onRetry={() => void draftQuery.refetch()}
        retrying={draftQuery.isFetching}
        hasNew={hasNew}
        hasNegative={hasNegative}
        paying={payMutation.isPending}
        timeZone={timeZone}
        justPaid={justPaid}
        onDismissPaid={() => setJustPaid(null)}
        onUndoPaid={(invoice) => setUndoTarget(invoice)}
        onPay={() => {
          setPayError(null);
          setPayOpen(true);
        }}
      />

      <SectionCard
        icon={<History size={17} />}
        title="Invoice history"
        description="Every paid invoice. Open one to see its lines or print it. The latest can be undone."
        flush
      >
        {historyQuery.isPending ? (
          <TableSkeleton rows={3} columns={6} />
        ) : historyQuery.isError ? (
          <ErrorState compact title="Couldn't load invoices" message="The invoice history is unavailable right now." detail={errorText(historyQuery.error)} onRetry={() => void historyQuery.refetch()} retrying={historyQuery.isFetching} />
        ) : invoices.length === 0 ? (
          <EmptyState compact animated={false} icon={ReceiptText} title="No invoices yet" description="When you pay the open invoice, it shows up here." />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Invoice</TableCell>
                  <TableCell align="left">Period</TableCell>
                  <TableCell align="left">Paid</TableCell>
                  <TableCell align="right">Applied</TableCell>
                  <TableCell align="right">Interviews</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="right" sx={{ width: 96 }}>
                    <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Actions</Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow
                    key={invoice.id}
                    hover
                    onClick={() => setViewing(invoice)}
                    sx={{ cursor: "pointer", "& td": { color: invoice.voidedAt ? "text.secondary" : undefined } }}
                  >
                    <TableCell align="left">
                      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                        <Box component="span" sx={{ fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>#{invoice.number}</Box>
                        <InvoiceStatus invoice={invoice} />
                      </Box>
                    </TableCell>
                    <TableCell align="left" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                      {periodLabel(invoice.periodStart, invoice.paidAt, timeZone)}
                    </TableCell>
                    <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>{formatDateTime(invoice.paidAt, timeZone)}</TableCell>
                    <NumericCell>{signed(invoice.applied)}</NumericCell>
                    <NumericCell>{signed(invoice.interviews)}</NumericCell>
                    <NumericCell sx={{ fontWeight: 650, textDecoration: invoice.voidedAt ? "line-through" : undefined }}>{money(invoice.amount)}</NumericCell>
                    <TableCell align="right" onClick={(event) => event.stopPropagation()} sx={{ whiteSpace: "nowrap" }}>
                      <Tooltip title="View invoice">
                        <Button variant="text" size="small" onClick={() => setViewing(invoice)} startIcon={<Eye size={15} />} sx={{ minWidth: 0 }}>
                          View
                        </Button>
                      </Tooltip>
                      {invoice.canUndo ? (
                        <Button variant="text" size="small" color="warning" onClick={() => setUndoTarget(invoice)} startIcon={<RotateCcw size={15} />} sx={{ minWidth: 0, ml: 0.5 }}>
                          Undo
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </SectionCard>

      <Dialog open={payOpen} onClose={() => !payMutation.isPending && setPayOpen(false)} maxWidth="xs" fullWidth>
        <DialogHeading
          icon={Wallet}
          title={`Pay invoice #${draft?.number ?? ""}`}
          description="Records the invoice as paid and starts a new one from $0.00."
          onClose={() => setPayOpen(false)}
          closeDisabled={payMutation.isPending}
        />
        <DialogContent>
          <Box sx={{ display: "grid", gap: 2 }}>
            <PayAmount amount={draft?.total ?? 0} detail={`${signed(draft?.applied ?? 0)} applied · ${signed(draft?.interviews ?? 0)} interviews`} />
            {payError ? <Alert severity="warning">{payError}</Alert> : null}
            <TextField
              label="Note (optional)"
              placeholder="e.g. PayPal reference"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              size="small"
              fullWidth
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <Typography variant="body2" color="textSecondary">
              If it was a mistake, you can undo it from Invoice history.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={() => setPayOpen(false)} disabled={payMutation.isPending}>
            Cancel
          </Button>
          <Button onClick={() => payMutation.mutate()} loading={payMutation.isPending} disabled={!hasNew}>
            {`Mark ${money(draft?.total ?? 0)} as paid`}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={undoTarget !== null}
        icon={RotateCcw}
        title={`Undo invoice #${undoTarget?.number ?? ""}?`}
        description={`Its ${money(undoTarget?.amount ?? 0)} goes back on the open invoice. The invoice stays in the history, marked Undone.`}
        confirmLabel="Undo payment"
        cancelLabel="Keep it"
        pending={undoMutation.isPending}
        onClose={() => setUndoTarget(null)}
        onConfirm={() => undoTarget && undoMutation.mutate(undoTarget)}
      >
        {undoMutation.isError ? <Alert severity="error">{errorText(undoMutation.error)}</Alert> : null}
      </ConfirmDialog>

      <InvoiceDialog invoice={viewing} onClose={() => setViewing(null)} timeZone={timeZone} />
    </Box>
  );
}

function PayAmount({ amount, detail }: { amount: number; detail: string }) {
  const theme = useTheme();
  return (
    <Box sx={{ textAlign: "center", py: 2, borderRadius: "12px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}` }}>
      <Box sx={{ fontSize: 30, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{money(amount)}</Box>
      <Box sx={{ fontSize: 13, color: "text.secondary", mt: 0.5, fontVariantNumeric: "tabular-nums" }}>{detail}</Box>
    </Box>
  );
}

type InvoiceDraft = NonNullable<Awaited<ReturnType<typeof getJobInvoiceDraft>>>;

function OpenInvoiceCard({
  draft,
  loading,
  error,
  onRetry,
  retrying,
  hasNew,
  hasNegative,
  paying,
  timeZone,
  justPaid,
  onDismissPaid,
  onUndoPaid,
  onPay,
}: {
  draft: InvoiceDraft | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  retrying: boolean;
  hasNew: boolean;
  hasNegative: boolean;
  paying: boolean;
  timeZone: string;
  justPaid: JobInvoice | null;
  onDismissPaid: () => void;
  onUndoPaid: (invoice: JobInvoice) => void;
  onPay: () => void;
}) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const pill = (label: string, key: string) => (
    <Box key={key} component="span" sx={{ display: "inline-flex", alignItems: "center", height: 24, px: 1, borderRadius: "6px", fontSize: 12.5, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "text.secondary", bgcolor: dark ? alpha("#fff", 0.06) : alpha(theme.palette.primary.main, 0.06), border: `1px solid ${theme.palette.divider}` }}>
      {label}
    </Box>
  );
  if (error) {
    return (
      <Box component="section" aria-label="Open invoice" sx={{ bgcolor: "background.paper", border: `1px solid ${theme.palette.divider}`, borderRadius: "12px" }}>
        <ErrorState compact title="Couldn't load the open invoice" message="The amount due could not be calculated right now." detail={error} onRetry={onRetry} retrying={retrying} />
      </Box>
    );
  }
  return (
    <Box component="section" aria-label="Open invoice" sx={{ bgcolor: "background.paper", border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", overflow: "hidden" }}>
      <Box
        sx={{
          px: { xs: 2.5, md: 3 },
          py: { xs: 2.5, md: 3 },
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 2.5,
          alignItems: { md: "center" },
          justifyContent: "space-between",
          background: `radial-gradient(120% 140% at 100% 0%, ${alpha(theme.palette.secondary.main, dark ? 0.14 : 0.07)} 0%, transparent 55%), linear-gradient(180deg, ${alpha(theme.palette.primary.main, dark ? 0.08 : 0.04)} 0%, transparent 100%)`,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Box sx={{ minWidth: 0, display: "grid", gap: 0.75 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box sx={{ width: 28, height: 28, borderRadius: "8px", display: "grid", placeItems: "center", color: "primary.main", bgcolor: alpha(theme.palette.primary.main, dark ? 0.16 : 0.1) }}>
              <ReceiptText size={15} />
            </Box>
            <Typography variant="overline" color="textSecondary" sx={{ lineHeight: 1.2 }}>
              {draft ? `Open invoice #${draft.number}` : "Open invoice"}
            </Typography>
          </Box>
          {loading ? (
            <Bone width={200} height={40} radius={8} />
          ) : (
            <Box component="p" sx={{ m: 0, fontSize: { xs: 32, md: 38 }, lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {money(draft?.total ?? 0)}
            </Box>
          )}
          <Typography variant="body2" color="textSecondary" sx={{ maxWidth: 640 }}>
            {draft
              ? draft.periodStart
                ? `Amount due for work since ${formatDateTime(draft.periodStart, timeZone)}, when invoice #${draft.number - 1} was paid.`
                : "Amount due for all work so far. No invoice has been paid yet."
              : "Loading what you owe…"}
          </Typography>
          {draft ? (
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", pt: 0.5 }}>
              {pill(`${signed(draft.applied)} applied`, "applied")}
              {pill(`${signed(draft.interviews)} interview${Math.abs(draft.interviews) === 1 ? "" : "s"}`, "interviews")}
              {draft.paidCount > 0 ? pill(`Paid so far ${money(draft.paidTotal)} · ${draft.paidCount} invoice${draft.paidCount === 1 ? "" : "s"}`, "paid") : null}
            </Box>
          ) : null}
        </Box>
        <Box sx={{ display: "grid", gap: 0.75, justifyItems: { md: "end" }, flexShrink: 0 }}>
          <Button
            size="large"
            startIcon={<Wallet size={18} />}
            disabled={!draft || !hasNew || paying}
            onClick={onPay}
            sx={{ minWidth: 200 }}
          >
            {draft && hasNew ? `Pay ${money(draft.total)}` : "Nothing to pay"}
          </Button>
          {draft?.lastPaidAt ? (
            <Typography variant="caption" color="textSecondary">
              Last paid {money(draft.lastPaidAmount)} on {formatFullDate(draft.lastPaidAt, timeZone)}
            </Typography>
          ) : null}
        </Box>
      </Box>

      {justPaid ? (
        <Alert
          severity="success"
          sx={{ borderRadius: 0, border: 0, borderBottom: `1px solid ${theme.palette.divider}` }}
          onClose={onDismissPaid}
          action={
            <Button variant="text" color="inherit" size="small" onClick={() => onUndoPaid(justPaid)}>
              Undo
            </Button>
          }
        >
          Invoice #{justPaid.number} paid ({money(justPaid.amount)}). The new invoice starts from $0.00.
        </Alert>
      ) : null}

      {draft && draft.lines.length > 0 ? (
        <Box sx={{ p: { xs: 2, md: 2.5 } }}>
          <LineTable lines={draft.lines} total={draft.total} />
          {hasNegative ? (
            <Typography variant="caption" color="textSecondary" sx={{ display: "block", pt: 1.25 }}>
              A negative number means something already billed changed since (an Applied Status was cleared, or a
              finished interview was cancelled or deleted). It is taken off this invoice.
            </Typography>
          ) : null}
        </Box>
      ) : draft ? (
        <EmptyState compact animated={false} icon={ReceiptText} title="No profiles in the pipeline yet" description="Add pipeline rows to start billing applied rows and interviews." />
      ) : null}
    </Box>
  );
}
