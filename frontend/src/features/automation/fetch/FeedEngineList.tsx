import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck } from "lucide-react";
import { engineName } from "@/features/automation/fetch/fetchUi";
import { WordListField } from "@/features/automation/fetch/WordListField";
import type { FetchEngineInfo } from "@/shared/types/jobFetch";

/** One engine row while editing a feed. `limit` is the raw text of the per-engine limit ("" = up to the feed amount). */
export type EngineDraft = {
  engine: string;
  enabled: boolean;
  limit: string;
  keywords: string[];
  /** Himalayas and jobright: "off" | "all" | "matching". */
  lookup: string;
};

/** Engines that can add the companies they see to the company directory. */
export const lookupEngines = ["himalayas", "jobright"];

export function engineLimitValid(limit: string, max: number): boolean {
  if (limit.trim() === "") return true;
  const value = Number(limit);
  return Number.isInteger(value) && value >= 1 && value <= max;
}

/** Ordered engine list of a feed: enable, reorder, per-engine limit, Himalayas search terms. */
export function FeedEngineList({
  engines,
  info,
  maxLimit,
  jobrightTakenBy,
  disabled,
  onChange,
}: {
  engines: EngineDraft[];
  info: FetchEngineInfo[];
  maxLimit: number;
  /** Name of another feed that already uses jobright, if any. */
  jobrightTakenBy: string | null;
  disabled: boolean;
  onChange: (next: EngineDraft[]) => void;
}) {
  const theme = useTheme();

  function patch(index: number, change: Partial<EngineDraft>) {
    onChange(engines.map((item, position) => (position === index ? { ...item, ...change } : item)));
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= engines.length) return;
    const next = [...engines];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <Box component="ol" aria-label="Engines, in run order" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
      {engines.map((item, index) => {
        const details = info.find((engine) => engine.key === item.engine);
        const name = details?.name ?? engineName(item.engine);
        const limitOk = engineLimitValid(item.limit, maxLimit);
        const jobrightClash = item.engine === "jobright" && item.enabled && jobrightTakenBy !== null;
        return (
          <Box
            component="li"
            key={item.engine}
            sx={{
              border: 1,
              borderColor: item.enabled ? alpha(theme.palette.primary.main, 0.35) : "divider",
              bgcolor: item.enabled ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.06 : 0.025) : "transparent",
              borderRadius: "10px",
              p: 1.25,
              display: "grid",
              gap: 1,
            }}
          >
            <Box
              sx={{
                display: "grid",
                alignItems: "center",
                gap: 1.25,
                gridTemplateColumns: { xs: "auto minmax(0, 1fr) auto", md: "28px auto minmax(0, 1fr) 150px auto" },
              }}
            >
              <Box
                aria-hidden
                sx={{ display: { xs: "none", md: "grid" }, placeItems: "center", width: 24, height: 24, borderRadius: "6px", fontSize: 12, fontWeight: 700, color: "text.secondary", bgcolor: "surface.subtle", border: 1, borderColor: "divider" }}
              >
                {index + 1}
              </Box>
              <Switch
                checked={item.enabled}
                disabled={disabled}
                onChange={(event) => patch(index, { enabled: event.target.checked })}
                slotProps={{ input: { "aria-label": `Use ${name}` } }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 650 }}>{name}</Typography>
                {details ? (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, fontSize: 12.5, color: details.ready ? "text.secondary" : "warning.main", minWidth: 0 }}>
                    <Box component="span" sx={{ display: "inline-flex", color: details.ready ? "success.main" : "warning.main", flexShrink: 0 }}>
                      {details.ready ? <CircleCheck size={13} aria-label="Ready" /> : <CircleAlert size={13} aria-label="Not ready" />}
                    </Box>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {details.status}
                    </Box>
                  </Box>
                ) : null}
              </Box>
              <TextField
                size="small"
                type="number"
                label="Limit"
                placeholder="All"
                value={item.limit}
                disabled={disabled || !item.enabled}
                onChange={(event) => patch(index, { limit: event.target.value })}
                error={!limitOk}
                helperText={limitOk ? undefined : `1 to ${maxLimit}`}
                slotProps={{ htmlInput: { min: 1, max: maxLimit, step: 1, "aria-label": `${name} limit (blank = up to the feed amount)` } }}
                sx={{ gridColumn: { xs: "2 / 3", md: "auto" }, gridRow: { xs: 2, md: "auto" }, maxWidth: { xs: 160, md: "none" } }}
              />
              <Box sx={{ display: "flex", gap: 0.25, gridColumn: { xs: 3, md: "auto" }, gridRow: { xs: 1, md: "auto" } }}>
                <Tooltip title="Move up">
                  <span>
                    <IconButton size="small" aria-label={`Move ${name} up`} disabled={disabled || index === 0} onClick={() => move(index, -1)}>
                      <ArrowUp size={16} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Move down">
                  <span>
                    <IconButton size="small" aria-label={`Move ${name} down`} disabled={disabled || index === engines.length - 1} onClick={() => move(index, 1)}>
                      <ArrowDown size={16} />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
            {item.engine === "himalayas" && item.enabled ? (
              <Box sx={{ pl: { md: "48px" } }}>
                <WordListField
                  size="small"
                  label="Search terms"
                  helper="Optional. Each term is searched newest first; empty = the whole newest-first feed. Up to 20 terms"
                  value={item.keywords}
                  onChange={(next) => patch(index, { keywords: next })}
                  disabled={disabled}
                  placeholder="For example: .NET developer"
                />
              </Box>
            ) : null}
            {lookupEngines.includes(item.engine) && item.enabled ? (
              <Box sx={{ pl: { md: "48px" }, display: "grid", gap: 0.5 }}>
                <TextField
                  select
                  size="small"
                  label="Add companies to the directory"
                  value={item.lookup}
                  disabled={disabled}
                  onChange={(event) => patch(index, { lookup: event.target.value })}
                  sx={{ maxWidth: 420 }}
                >
                  <MenuItem value="off">Off</MenuItem>
                  <MenuItem value="all">From every fetched job (raw, before filters)</MenuItem>
                  <MenuItem value="matching">Only from jobs that fit the preset</MenuItem>
                </TextField>
                {item.lookup !== "off" ? (
                  <Typography sx={{ fontSize: 12.5, color: "text.secondary" }}>
                    Every company {name} returns is used, with no limit. Jobs that link straight to Greenhouse, Lever or Ashby add the
                    company at once; the others wait in a background queue that checks about one company per second on those three
                    sites and adds the board only when one of the same job titles is open there. Duplicates are skipped; a company with no
                    board is tried again after 30 days.
                  </Typography>
                ) : null}
              </Box>
            ) : null}
            {jobrightClash ? (
              <Typography sx={{ fontSize: 12.5, color: "warning.main", pl: { md: "48px" } }}>
                jobright is already on in &quot;{jobrightTakenBy}&quot;. jobright has one Recommended feed per account, so
                only one feed can use it.
              </Typography>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
