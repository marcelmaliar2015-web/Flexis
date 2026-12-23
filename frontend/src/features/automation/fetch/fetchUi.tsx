import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import { Ban, CircleAlert, CircleCheck, CircleDashed, CircleX, Clock3, Gauge } from "lucide-react";
import type { FetchEngineRunStatus, FetchLocationOption, FetchPresetFilters, FetchRunStatus, FetchTrigger } from "@/shared/types/jobFetch";
import type { StatusTone } from "@/ui/status";

export const engineNames: Record<string, string> = {
  jobright: "jobright.ai",
  himalayas: "Himalayas",
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
};

export function engineName(key: string): string {
  return engineNames[key] ?? key;
}

export const boardEngines = new Set(["greenhouse", "lever", "ashby"]);

export function scheduleLabel(hours: number): string {
  if (hours === 0) return "Off (Run now only)";
  return hours === 1 ? "Every hour" : `Every ${hours} hours`;
}

export function postedLabel(hours: number): string {
  if (hours === 0) return "Any time";
  if (hours < 24) return `Last ${hours} hours`;
  if (hours === 24) return "Last 24 hours";
  const days = hours / 24;
  return days === 7 ? "Last 7 days" : `Last ${days} days`;
}

export function triggerLabel(trigger: FetchTrigger): string {
  if (trigger === "schedule" || trigger === "scheduled") return "Scheduled";
  if (trigger === "preview") return "Preview";
  return "Manual";
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? word : many}`;
}

/** Outcome of a finished run, for chips. */
export function runStatusMeta(status: FetchRunStatus, added: number, trigger?: FetchTrigger): { label: string; tone: StatusTone } {
  switch (status) {
    case "ok":
      if (trigger === "preview") return { label: "Preview", tone: "violet" };
      return added > 0 ? { label: "OK", tone: "green" } : { label: "No new jobs", tone: "sky" };
    case "partial":
      return { label: "Partly done", tone: "amber" };
    case "expired":
      return { label: "Session expired", tone: "amber" };
    case "failed":
      return { label: "Failed", tone: "red" };
    case "cancelled":
      return { label: "Stopped", tone: "gray" };
    default:
      return { label: status, tone: "gray" };
  }
}

export function runSeverity(status: FetchRunStatus, added: number): "success" | "info" | "warning" | "error" {
  if (status === "ok") return added > 0 ? "success" : "info";
  if (status === "cancelled") return "info";
  return status === "failed" ? "error" : "warning";
}

const engineStatusText: Record<string, string> = {
  waiting: "Waiting",
  running: "Running",
  ok: "Done",
  skipped: "Skipped",
  failed: "Failed",
  expired: "Session expired",
  limited: "Rate limited",
  cancelled: "Stopped",
};

export function engineStatusLabel(status: FetchEngineRunStatus): string {
  return engineStatusText[status] ?? status;
}

/** Icon for one engine's state in a run (label always next to it, never color alone). */
export function EngineStatusIcon({ status }: { status: FetchEngineRunStatus }) {
  const label = engineStatusLabel(status);
  const common = { size: 16, "aria-label": label } as const;
  let icon;
  let color = "text.secondary";
  switch (status) {
    case "running":
      return <CircularProgress size={14} thickness={5} aria-label={label} sx={{ flexShrink: 0 }} />;
    case "ok":
      icon = <CircleCheck {...common} />;
      color = "success.main";
      break;
    case "failed":
      icon = <CircleX {...common} />;
      color = "error.main";
      break;
    case "expired":
      icon = <CircleAlert {...common} />;
      color = "warning.main";
      break;
    case "limited":
      icon = <Gauge {...common} />;
      color = "warning.main";
      break;
    case "skipped":
      icon = <Ban {...common} />;
      break;
    case "waiting":
      icon = <Clock3 {...common} />;
      break;
    default:
      icon = <CircleDashed {...common} />;
  }
  return (
    <Box component="span" sx={{ display: "inline-flex", color, flexShrink: 0 }}>
      {icon}
    </Box>
  );
}

/** Short facts of a preset for list rows. */
export function presetFacts(filters: FetchPresetFilters, locations: FetchLocationOption[]): string[] {
  const facts: string[] = [];
  facts.push(filters.postedWithinHours === 0 ? "Any age" : `Posted ${postedLabel(filters.postedWithinHours).toLowerCase()}`);
  facts.push(filters.remoteOnly ? "Remote only" : "Remote or not");
  if (filters.locations.length > 0) {
    const names = filters.locations.map((key) => locations.find((item) => item.key === key)?.label ?? key);
    const extra = [filters.acceptWorldwide ? "worldwide" : null, filters.acceptUnspecifiedLocation ? "unspecified" : null].filter(Boolean);
    facts.push(`${names.join(", ")}${extra.length > 0 ? ` + ${extra.join(", ")}` : ""}`);
  } else {
    facts.push("Any location");
  }
  if (filters.englishOnly) facts.push("English only");
  if ((filters.roleKeywords?.length ?? 0) > 0) facts.push(`${filters.roleKeywords.length} role keywords`);
  const visa = [
    filters.skipNoH1b ? "no-H1B" : null,
    filters.skipCitizenOnly ? "citizen-only" : null,
    filters.skipClearanceRequired ? "clearance" : null,
    filters.skipWorkAuthRequired ? "work-auth" : null,
  ].filter(Boolean);
  if (visa.length > 0) facts.push(`Skips ${visa.join(", ")}`);
  if (filters.advancedEnabled && filters.onePerCompany) facts.push("One per company");
  return facts;
}
