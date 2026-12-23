import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { Inset } from "@/features/automation/automationUi";
import { EngineStatusIcon, engineName, engineStatusLabel, triggerLabel } from "@/features/automation/fetch/fetchUi";
import type { FetchEngineProgress, FetchRunProgress } from "@/shared/types/jobFetch";
import { StatusChip } from "@/ui/page";

/** Counts line shared by live progress and finished runs. Each count wraps as a whole, so the line never overflows. */
export function EngineCounts({ engine }: { engine: Pick<FetchEngineProgress, "read" | "added" | "skipped" | "filtered" | "checked"> }) {
  const parts = [
    `+${engine.added.toLocaleString()} added`,
    `${engine.read.toLocaleString()} read`,
    `${engine.skipped.toLocaleString()} already there`,
    `${engine.filtered.toLocaleString()} filtered`,
    ...(engine.checked > 0 ? [`${engine.checked.toLocaleString()} added before`] : []),
  ];
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        flexWrap: "wrap",
        columnGap: 0.75,
        rowGap: 0.25,
        minWidth: 0,
        maxWidth: "100%",
        fontSize: 12.5,
        color: "text.secondary",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {parts.map((part, index) => (
        <Box component="span" key={part} sx={{ whiteSpace: "nowrap" }}>
          {index > 0 ? (
            <Box component="span" aria-hidden sx={{ mr: 0.75, opacity: 0.6 }}>
              ·
            </Box>
          ) : null}
          {part}
        </Box>
      ))}
    </Box>
  );
}

/** One row per engine: status icon + label, name, note and counts. */
export function EngineRows({ engines }: { engines: FetchEngineProgress[] }) {
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.75 }}>
      {engines.map((engine) => (
        <Box
          component="li"
          key={engine.engine}
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "18px minmax(0, 1fr)", md: "18px 130px 110px minmax(0, 1fr)" },
            columnGap: 1,
            rowGap: 0.25,
            alignItems: "center",
            fontSize: 13,
          }}
        >
          <EngineStatusIcon status={engine.status} />
          <Box component="span" sx={{ fontWeight: 600 }}>
            {engineName(engine.engine)}
            <Box component="span" sx={{ display: { md: "none" }, fontWeight: 400, color: "text.secondary" }}>
              {" "}
              · {engineStatusLabel(engine.status)}
            </Box>
          </Box>
          <Box component="span" sx={{ display: { xs: "none", md: "inline" }, color: "text.secondary" }}>
            {engineStatusLabel(engine.status)}
          </Box>
          <Box sx={{ gridColumn: { xs: "2 / 3", md: "auto" }, minWidth: 0, display: "flex", flexWrap: "wrap", columnGap: 1.5 }}>
            {engine.status !== "waiting" && engine.status !== "skipped" ? <EngineCounts engine={engine} /> : null}
            {engine.note ? (
              <Box component="span" sx={{ fontSize: 12.5, minWidth: 0, overflowWrap: "anywhere", color: engine.status === "failed" ? "error.main" : "text.secondary" }}>
                {engine.note}
              </Box>
            ) : null}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** Live progress of a running feed (polled every few seconds). */
export function FeedProgress({ running, fallbackTarget }: { running: FetchRunProgress; fallbackTarget: number }) {
  const target = running.target > 0 ? running.target : fallbackTarget;
  const percent = target > 0 ? Math.min(100, (running.added / target) * 100) : 0;
  const preview = running.trigger === "preview";
  return (
    <Inset tone="info">
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {preview ? "Preview (writes nothing)" : `${triggerLabel(running.trigger)} run`}
          {running.currentEngine ? ` · ${engineName(running.currentEngine)}` : ""}
        </Typography>
        <Typography variant="body2" color="textSecondary" sx={{ flex: "1 1 220px", minWidth: 0 }}>
          {running.message}
        </Typography>
      </Box>
      <LinearProgress
        variant={running.added > 0 ? "determinate" : "indeterminate"}
        value={percent}
        aria-label={`${preview ? "Preview" : "Fetch"} progress: ${running.added} of ${target} new jobs`}
      />
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <StatusChip status={`${preview ? "Would add" : "New"} ${running.added} of ${target}`} tone="green" />
        <StatusChip plain status={`Read ${running.read}`} tone="gray" />
        <StatusChip plain status={`Already there ${running.skipped}`} tone="gray" />
        <StatusChip plain status={`Filtered out ${running.filtered}`} tone="gray" />
        {running.checked > 0 ? <StatusChip plain status={`Added before, row removed ${running.checked}`} tone="gray" /> : null}
      </Box>
      {running.engines.length > 0 ? <EngineRows engines={running.engines} /> : null}
    </Inset>
  );
}
