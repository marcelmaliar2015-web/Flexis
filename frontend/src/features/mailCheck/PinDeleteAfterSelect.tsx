import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import { Timer } from "lucide-react";
import { useEffect, useState } from "react";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MAX_SECONDS = 365 * DAY;

const presets: { seconds: number; label: string }[] = [
  { seconds: 0, label: "Never" },
  { seconds: 30 * MINUTE, label: "30 minutes" },
  { seconds: HOUR, label: "1 hour" },
  { seconds: 6 * HOUR, label: "6 hours" },
  { seconds: 12 * HOUR, label: "12 hours" },
  { seconds: DAY, label: "1 day" },
  { seconds: 3 * DAY, label: "3 days" },
  { seconds: 7 * DAY, label: "7 days" },
  { seconds: 14 * DAY, label: "14 days" },
  { seconds: 30 * DAY, label: "30 days" },
  { seconds: 90 * DAY, label: "90 days" },
];

const CUSTOM = -1;

type Parts = { d: string; h: string; m: string; s: string };

const FIELDS: { key: keyof Parts; label: string; max: number }[] = [
  { key: "d", label: "days", max: 365 },
  { key: "h", label: "hours", max: 23 },
  { key: "m", label: "min", max: 59 },
  { key: "s", label: "sec", max: 59 },
];

function isPreset(seconds: number) {
  return presets.some((item) => item.seconds === seconds);
}

function split(total: number): Parts {
  const d = Math.floor(total / DAY);
  const h = Math.floor((total % DAY) / HOUR);
  const m = Math.floor((total % HOUR) / MINUTE);
  const s = total % MINUTE;
  return { d: String(d), h: String(h), m: String(m), s: String(s) };
}

function join(parts: Parts): number | null {
  const values = [parts.d, parts.h, parts.m, parts.s].map((value) => (value.trim() === "" ? 0 : Number(value)));
  if (values.some((value) => !Number.isInteger(value) || value < 0)) {
    return null;
  }
  const [d, h, m, s] = values;
  return d * DAY + h * HOUR + m * MINUTE + s;
}

/** "1 day 6 hours 30 min 15 sec" */
export function describeSeconds(total: number): string {
  if (total <= 0) {
    return "Never";
  }
  const p = split(total);
  return [
    [p.d, "day"],
    [p.h, "hour"],
    [p.m, "min"],
    [p.s, "sec"],
  ]
    .filter(([value]) => value !== "0")
    .map(([value, unit]) => `${value} ${unit}${unit === "day" || unit === "hour" ? (value === "1" ? "" : "s") : ""}`)
    .join(" ");
}

/** "Never", a preset, or a custom days/hours/minutes/seconds time. Reports seconds (0 = never). */
export function PinDeleteAfterSelect({
  seconds,
  disabled,
  onChange,
}: {
  seconds: number;
  disabled?: boolean;
  onChange: (seconds: number) => void;
}) {
  const [custom, setCustom] = useState(() => !isPreset(seconds));
  const [parts, setParts] = useState<Parts>(() => split(seconds));

  // Follow outside changes (load, save, reset to defaults).
  useEffect(() => {
    if (!isPreset(seconds)) {
      setCustom(true);
      setParts(split(seconds));
    } else if (seconds === 0) {
      setCustom(false);
    }
  }, [seconds]);

  const total = join(parts);
  const error =
    total === null ? "Whole numbers only" : total === 0 ? "Enter a time above 0" : total > MAX_SECONDS ? "Max 365 days" : null;

  function update(key: keyof Parts, value: string) {
    const next = { ...parts, [key]: value };
    setParts(next);
    const nextTotal = join(next);
    if (nextTotal !== null && nextTotal > 0) {
      onChange(Math.min(nextTotal, MAX_SECONDS));
    }
  }

  return (
    <Box sx={{ display: "grid", gap: 0.5, minWidth: 0 }}>
      <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", flexWrap: "wrap" }}>
        <Select
          size="small"
          value={custom ? CUSTOM : seconds}
          disabled={disabled}
          inputProps={{ "aria-label": "Delete pinned mail after" }}
          startAdornment={
            <InputAdornment position="start" sx={{ mr: 0.5 }}>
              <Timer size={14} />
            </InputAdornment>
          }
          sx={{ minWidth: 150 }}
          renderValue={(value) => (Number(value) === CUSTOM ? "Custom" : Number(value) === 0 ? "Never delete" : `After ${presets.find((item) => item.seconds === Number(value))?.label ?? ""}`)}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (value === CUSTOM) {
              const start = seconds > 0 ? seconds : 7 * DAY;
              setCustom(true);
              setParts(split(start));
              onChange(start);
              return;
            }
            setCustom(false);
            onChange(value);
          }}
        >
          {presets.map((item) => (
            <MenuItem key={item.seconds} value={item.seconds}>
              {item.label}
            </MenuItem>
          ))}
          <MenuItem value={CUSTOM}>Custom…</MenuItem>
        </Select>
        {custom
          ? FIELDS.map((field) => (
              <TextField
                key={field.key}
                size="small"
                type="number"
                value={parts[field.key]}
                disabled={disabled}
                error={error !== null}
                onChange={(event) => update(field.key, event.target.value)}
                slotProps={{
                  htmlInput: { min: 0, max: field.max, step: 1, "aria-label": field.label, style: { textAlign: "right", fontVariantNumeric: "tabular-nums" } },
                  input: { endAdornment: <InputAdornment position="end" sx={{ ml: 0.25, "& p": { fontSize: 11.5 } }}>{field.key}</InputAdornment> },
                }}
                sx={{
                  width: field.key === "d" ? 78 : 70,
                  "& .MuiInputBase-root": { pr: 1 },
                  "& .MuiInputBase-input": { pl: 1, pr: 0.25, MozAppearance: "textfield" },
                  "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button": { WebkitAppearance: "none", m: 0 },
                }}
              />
            ))
          : null}
      </Box>
      {custom ? (
        <Box sx={{ fontSize: 12, color: error ? "error.main" : "text.secondary" }} role={error ? "alert" : undefined}>
          {error ?? `Deleted ${describeSeconds(total ?? 0)} after it was received`}
        </Box>
      ) : null}
    </Box>
  );
}
