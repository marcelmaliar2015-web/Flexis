import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Collapse from "@mui/material/Collapse";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Info, RefreshCw, Rows3, Table2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isQueryLoading } from "@/shared/api/queryState";
import {
  getJobFinancialBoard,
  getJobStatisticsBoard,
  jobFinancialQueryKey,
  jobStatisticsQueryKey,
  updateJobFinancialRates,
} from "@/shared/api/financial";
import {
  FinancialMetricCell,
  FinancialSummaryCards,
} from "@/features/jobApplication/FinancialSummaryCards";
import { FinancialPerformanceChart } from "@/features/jobApplication/FinancialPerformanceChart";
import { FinancialInvoicePanel } from "@/features/jobApplication/FinancialInvoicePanel";
import { formatFinancialMetrics, formatPrice, formatRate, parseRate } from "@/features/jobApplication/financialUi";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import type { JobFinancialRow } from "@/shared/types/jobApplication";
import { DataTableFrame, EmptyState, ErrorState, PrimaryCell, SectionCard, TableEmptyRow, TableSkeleton } from "@/ui/page";

function sumRows(rows: JobFinancialRow[], pick: (row: JobFinancialRow) => number): number {
  return rows.reduce((sum, row) => {
    const value = pick(row);
    return sum + (typeof value === "number" && Number.isFinite(value) ? value : 0);
  }, 0);
}

export function JobApplicationFinancialTab() {
  const queryClient = useQueryClient();
  const boardQuery = useQuery({
    queryKey: jobFinancialQueryKey,
    queryFn: getJobFinancialBoard,
  });
  const statisticsQuery = useQuery({
    queryKey: jobStatisticsQueryKey,
    queryFn: getJobStatisticsBoard,
  });
  const [selected, setSelected] = useState<string[]>([]);

  const rows = boardQuery.data?.rows ?? [];
  const boardLoading = isQueryLoading(boardQuery.data, boardQuery.isPending);
  const selectedSet = useMemo(() => new Set(selected.filter((id) => rows.some((row) => row.entryId === id))), [rows, selected]);
  const selectedRows = rows.filter((row) => selectedSet.has(row.entryId));
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  const ratesMutation = useMutation({
    mutationFn: ({ entryId, applyRate, bonusRate }: { entryId: string; applyRate: number; bonusRate: number }) =>
      updateJobFinancialRates(entryId, { applyRate, bonusRate }),
    onSuccess: async () => {
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  function toggleAll() {
    setSelected(allSelected ? [] : rows.map((row) => row.entryId));
  }

  function toggleRow(entryId: string) {
    setSelected((current) =>
      current.includes(entryId) ? current.filter((id) => id !== entryId) : [...current, entryId],
    );
  }

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <FinancialIntro onRefresh={() => void boardQuery.refetch()} refreshing={boardQuery.isFetching} />

      <FinancialInvoicePanel />

      <Box component="section" aria-labelledby="financial-breakdown" sx={{ display: "grid", gap: 2 }}>
        <Typography id="financial-breakdown" variant="sectionTitle" component="h2" sx={{ m: 0 }}>
          Breakdown
        </Typography>

        {boardQuery.isError && !boardQuery.data ? (
          <Box sx={{ bgcolor: "background.paper", border: (theme) => `1px solid ${theme.palette.divider}`, borderRadius: "12px" }}>
            <ErrorState
              compact
              title="Couldn't load the breakdown"
              message="Prices per pipeline row are unavailable right now."
              detail={boardQuery.error instanceof Error ? boardQuery.error.message : undefined}
              onRetry={() => void boardQuery.refetch()}
              retrying={boardQuery.isFetching}
            />
          </Box>
        ) : (
          <>
            <FinancialSummaryCards
              loading={boardLoading}
              todayPrice={boardQuery.data?.todayAllPrice ?? 0}
              todayTotal={boardQuery.data?.todayAllTotal ?? 0}
              todayReady={boardQuery.data?.todayAllReady ?? 0}
              todayNotReady={boardQuery.data?.todayAllNotReady ?? 0}
              todayApplied={boardQuery.data?.todayAllApplied ?? 0}
              todayInterviews={boardQuery.data?.todayAllInterviews ?? 0}
              mainPrice={boardQuery.data?.allPrice ?? 0}
              mainTotal={boardQuery.data?.allTotal ?? 0}
              mainReady={boardQuery.data?.allReady ?? 0}
              mainNotReady={boardQuery.data?.allNotReady ?? 0}
              mainApplied={boardQuery.data?.allApplied ?? 0}
              mainInterviews={boardQuery.data?.allInterviews ?? 0}
              archivedPrice={boardQuery.data?.archivedAllPrice ?? 0}
              archivedTotal={boardQuery.data?.archivedAllTotal ?? 0}
              archivedReady={boardQuery.data?.archivedAllReady ?? 0}
              archivedNotReady={boardQuery.data?.archivedAllNotReady ?? 0}
              archivedApplied={boardQuery.data?.archivedAllApplied ?? 0}
              archivedInterviews={boardQuery.data?.archivedAllInterviews ?? 0}
              lifetimePrice={boardQuery.data?.lifetimeAllPrice ?? 0}
              lifetimeTotal={boardQuery.data?.lifetimeAllTotal ?? 0}
              lifetimeReady={boardQuery.data?.lifetimeAllReady ?? 0}
              lifetimeNotReady={boardQuery.data?.lifetimeAllNotReady ?? 0}
              lifetimeApplied={boardQuery.data?.lifetimeAllApplied ?? 0}
              lifetimeInterviews={boardQuery.data?.lifetimeAllInterviews ?? 0}
            />

            <FinancialPerformanceChart
              loading={isQueryLoading(statisticsQuery.data, statisticsQuery.isPending)}
              statistics={statisticsQuery.data}
            />

            <SectionCard
              icon={<Table2 size={17} />}
              title="Pipeline rows"
              description="Price per pipeline row. Select rows to price a subset; edit rates inline (saved when you leave the field)."
              flush
            >
              <SelectionSummary selectedRows={selectedRows} />
              <Box sx={{ p: { xs: 1.5, md: 2 } }}>
                <DataTableFrame maxHeight={560}>
                  <Table stickyHeader size="small" sx={{ minWidth: 1080 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell padding="checkbox" align="center">
                          <Checkbox
                            checked={allSelected}
                            indeterminate={someSelected}
                            disabled={rows.length === 0}
                            onChange={toggleAll}
                            slotProps={{ input: { "aria-label": "Select all pipeline rows" } }}
                          />
                        </TableCell>
                        <TableCell align="left">Profile</TableCell>
                        <TableCell align="left">Source</TableCell>
                        <TableCell align="right">Today</TableCell>
                        <TableCell align="right">Main</TableCell>
                        <TableCell align="right">Archived</TableCell>
                        <TableCell align="right">Lifetime</TableCell>
                        <TableCell align="right">Apply rate</TableCell>
                        <TableCell align="right">Bonus rate</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {boardLoading ? (
                        <TableEmptyRow colSpan={9}>
                          <Box sx={{ mx: -2, my: -1 }}>
                            <TableSkeleton rows={4} columns={7} />
                          </Box>
                        </TableEmptyRow>
                      ) : rows.length === 0 ? (
                        <TableEmptyRow colSpan={9}>
                          <EmptyState compact animated={false} icon={Rows3} title="No pipeline rows yet" description="Add pipeline rows on the Pipeline tab to price listings." />
                        </TableEmptyRow>
                      ) : (
                        rows.map((row) => (
                          <TableRow key={row.entryId} hover selected={selectedSet.has(row.entryId)}>
                            <TableCell padding="checkbox" align="center">
                              <Checkbox
                                checked={selectedSet.has(row.entryId)}
                                onChange={() => toggleRow(row.entryId)}
                                slotProps={{ input: { "aria-label": `Select ${row.profileTitle}` } }}
                              />
                            </TableCell>
                            <PrimaryCell sx={{ maxWidth: 220 }} title={row.profileTitle}>{row.profileTitle}</PrimaryCell>
                            <TableCell align="left" sx={{ color: "text.secondary", maxWidth: 200, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={row.sourceLabel}>
                              {row.sourceLabel}
                            </TableCell>
                            <TableCell align="right">
                              <FinancialMetricCell applied={row.todayApplied} interviews={row.todayInterviews} price={row.todayPrice} />
                            </TableCell>
                            <TableCell align="right">
                              <FinancialMetricCell applied={row.applied} interviews={row.interviews} price={row.price} />
                            </TableCell>
                            <TableCell align="right">
                              <FinancialMetricCell applied={row.archivedApplied} interviews={row.archivedInterviews} price={row.archivedPrice} />
                            </TableCell>
                            <TableCell align="right">
                              <FinancialMetricCell applied={row.lifetimeApplied} interviews={row.lifetimeInterviews} price={row.lifetimePrice} emphasize />
                            </TableCell>
                            <TableCell align="right">
                              <RateCell
                                value={row.applyRate}
                                disabled={ratesMutation.isPending}
                                ariaLabel={`Apply rate for ${row.profileTitle}`}
                                onCommit={(applyRate) =>
                                  ratesMutation.mutate({
                                    entryId: row.entryId,
                                    applyRate,
                                    bonusRate: row.bonusRate,
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell align="right">
                              <RateCell
                                value={row.bonusRate}
                                disabled={ratesMutation.isPending}
                                ariaLabel={`Bonus rate for ${row.profileTitle}`}
                                onCommit={(bonusRate) =>
                                  ratesMutation.mutate({
                                    entryId: row.entryId,
                                    applyRate: row.applyRate,
                                    bonusRate,
                                  })
                                }
                              />
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </DataTableFrame>
              </Box>
            </SectionCard>
          </>
        )}
      </Box>
    </Box>
  );
}

function FinancialIntro({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Typography variant="body1" color="textSecondary" sx={{ flex: "1 1 320px", minWidth: 0 }}>
          What you owe for Applied rows and finished interviews since your last payment, plus a price breakdown per pipeline row.
        </Typography>
        <Box sx={{ display: "flex", gap: 1 }}>
          <Button variant="text" size="small" color="inherit" startIcon={<Info size={15} />} endIcon={<ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms cubic-bezier(.2,.8,.2,1)" }} />} onClick={() => setOpen((value) => !value)} aria-expanded={open} sx={{ color: "text.secondary" }}>
            How it's counted
          </Button>
          <Button variant="outlined" size="small" startIcon={<RefreshCw size={15} />} onClick={onRefresh} disabled={refreshing}>
            Refresh
          </Button>
        </Box>
      </Box>
      <Collapse in={open} timeout={200}>
        <Box sx={{ mt: 1.5, p: 2, borderRadius: "12px", bgcolor: (theme) => theme.palette.surface.subtle, border: (theme) => `1px solid ${theme.palette.divider}`, fontSize: 13.5, color: "text.secondary", lineHeight: "20px" }}>
          The open invoice is what you owe for Applied rows and finished interviews (Job Application → Interviews; cancelled ones never count) since your last payment; Pay starts the
          next invoice from $0.00. Below, Today is since midnight: rows marked Applied today and interviews finished today (its
          row counts are rows your Update added today). Ready is Download filled. Not ready is blank
          Download and blank Status. Applied and blank Status count among ready rows only. Main is
          the full profile main sheet. Archived uses numbered sheets from Forward. Lifetime is main
          plus archived.
        </Box>
      </Collapse>
    </Box>
  );
}

function SelectionSummary({ selectedRows }: { selectedRows: JobFinancialRow[] }) {
  const theme = useTheme();
  const any = selectedRows.length > 0;
  const items: { label: string; value: string; detail?: string; strong?: boolean }[] = [
    {
      label: "Today",
      value: any ? formatPrice(sumRows(selectedRows, (row) => row.todayPrice)) : "—",
      detail: any
        ? formatFinancialMetrics(
            sumRows(selectedRows, (row) => row.todayApplied),
            sumRows(selectedRows, (row) => row.todayInterviews),
            sumRows(selectedRows, (row) => row.todayTotal),
            sumRows(selectedRows, (row) => row.todayReady),
            sumRows(selectedRows, (row) => row.todayNotReady),
          )
        : undefined,
    },
    {
      label: "Main",
      value: any ? formatPrice(sumRows(selectedRows, (row) => row.price)) : "—",
      detail: any
        ? formatFinancialMetrics(
            sumRows(selectedRows, (row) => row.applied),
            sumRows(selectedRows, (row) => row.interviews),
            sumRows(selectedRows, (row) => row.total),
            sumRows(selectedRows, (row) => row.ready),
            sumRows(selectedRows, (row) => row.notReady),
          )
        : undefined,
    },
    { label: "Archived", value: any ? formatPrice(sumRows(selectedRows, (row) => row.archivedPrice)) : "—" },
    { label: "Lifetime", value: any ? formatPrice(sumRows(selectedRows, (row) => row.lifetimePrice)) : "—", strong: true },
  ];
  return (
    <Box
      aria-live="polite"
      sx={{
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        gap: { xs: 1.5, md: 3 },
        alignItems: { md: "center" },
        px: { xs: 2, md: 2.5 },
        py: 1.75,
        borderBottom: `1px solid ${theme.palette.divider}`,
        bgcolor: any ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.08 : 0.04) : "transparent",
        transition: "background-color 140ms cubic-bezier(.2,.8,.2,1)",
      }}
    >
      <Box sx={{ minWidth: 160 }}>
        <Box sx={{ fontSize: 13.5, fontWeight: 650 }}>Selected rows</Box>
        <Box sx={{ fontSize: 13, color: "text.secondary" }}>{any ? `${selectedRows.length} selected` : "Select rows to price a subset."}</Box>
      </Box>
      <Box sx={{ display: "grid", gap: { xs: 1.5, md: 3 }, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, auto)" }, flex: 1, justifyContent: { md: "end" } }}>
        {items.map((item) => (
          <Box key={item.label} sx={{ minWidth: 0, textAlign: { md: "right" } }}>
            <Box sx={{ fontSize: 12, fontWeight: 550, color: "text.secondary" }}>{item.label}</Box>
            <Box sx={{ fontSize: 15, fontWeight: item.strong ? 700 : 650, fontVariantNumeric: "tabular-nums" }}>{item.value}</Box>
            {item.detail ? <Box sx={{ fontSize: 11.5, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{item.detail}</Box> : null}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function RateCell({
  value,
  disabled,
  ariaLabel,
  onCommit,
}: {
  value: number;
  disabled: boolean;
  ariaLabel: string;
  onCommit: (next: number) => void;
}) {
  const [text, setText] = useState(() => formatRate(value));

  useEffect(() => {
    setText(formatRate(value));
  }, [value]);

  return (
    <TextField
      size="small"
      sx={{ width: 104, "& input": { textAlign: "right", fontVariantNumeric: "tabular-nums" } }}
      value={text}
      disabled={disabled}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        const parsed = parseRate(text);
        if (parsed === null) {
          setText(formatRate(value));
          return;
        }

        setText(formatRate(parsed));
        if (parsed !== Number(value.toFixed(4))) {
          onCommit(parsed);
        }
      }}
      slotProps={{
        htmlInput: {
          "aria-label": ariaLabel,
          inputMode: "decimal",
          step: "0.0001",
          min: "0",
        },
      }}
    />
  );
}
