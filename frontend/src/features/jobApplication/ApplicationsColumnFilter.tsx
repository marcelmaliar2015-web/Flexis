import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import MenuList from "@mui/material/MenuList";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Filter } from "lucide-react";
import { useMemo, useState } from "react";

export const BLANK = "(Blanks)";

/** Filter on one column. Text columns use `text` + `values`; date columns use `from`/`to` + `presence`. */
export type ColumnFilter = {
  /** Allowed values; undefined = every value. */
  values?: string[];
  /** "Contains" text, case-insensitive. */
  text?: string;
  /** yyyy-mm-dd, inclusive, in the user's time zone. */
  from?: string;
  to?: string;
  presence?: "any" | "has" | "empty";
};

export type ColumnKind = "values" | "date";

export function isActive(filter: ColumnFilter | undefined): boolean {
  if (!filter) {
    return false;
  }

  return (
    filter.values !== undefined ||
    !!filter.text?.trim() ||
    !!filter.from ||
    !!filter.to ||
    (filter.presence !== undefined && filter.presence !== "any")
  );
}

/** Date part (yyyy-mm-dd) of an ISO time in a time zone. */
export function dayIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

export function matchesValue(value: string, filter: ColumnFilter | undefined): boolean {
  if (!filter) {
    return true;
  }

  const shown = value.trim() === "" ? BLANK : value;
  if (filter.values !== undefined && !filter.values.includes(shown)) {
    return false;
  }

  const text = filter.text?.trim().toLowerCase();
  return !text || value.toLowerCase().includes(text);
}

export function matchesDate(iso: string | null, filter: ColumnFilter | undefined, timeZone: string): boolean {
  if (!filter) {
    return true;
  }

  if (filter.presence === "has" && !iso) {
    return false;
  }

  if (filter.presence === "empty" && iso) {
    return false;
  }

  if (filter.from || filter.to) {
    if (!iso) {
      return false;
    }

    const day = dayIn(iso, timeZone);
    if ((filter.from && day < filter.from) || (filter.to && day > filter.to)) {
      return false;
    }
  }

  return true;
}

/** Short text for the active-filter chip. */
export function describe(filter: ColumnFilter, kind: ColumnKind): string {
  const parts: string[] = [];
  if (kind === "date") {
    if (filter.presence === "has") {
      parts.push("has a date");
    }
    if (filter.presence === "empty") {
      parts.push("empty");
    }
    if (filter.from && filter.to) {
      parts.push(filter.from === filter.to ? filter.from : `${filter.from} → ${filter.to}`);
    } else if (filter.from) {
      parts.push(`from ${filter.from}`);
    } else if (filter.to) {
      parts.push(`until ${filter.to}`);
    }
    return parts.join(", ");
  }

  if (filter.text?.trim()) {
    parts.push(`contains “${filter.text.trim()}”`);
  }
  if (filter.values !== undefined) {
    parts.push(
      filter.values.length === 0
        ? "nothing"
        : filter.values.length <= 2
          ? filter.values.join(", ")
          : `${filter.values.slice(0, 2).join(", ")} +${filter.values.length - 2}`,
    );
  }
  return parts.join(", ");
}

/**
 * Column header with a filter button. `options` are the values (with counts) left after the other
 * columns' filters, so the list only offers values that would still show rows.
 */
export function FilterHeader({
  label,
  kind,
  filter,
  options,
  timeZone,
  onChange,
}: {
  label: string;
  kind: ColumnKind;
  timeZone: string;
  filter: ColumnFilter | undefined;
  options?: { value: string; count: number }[];
  onChange: (filter: ColumnFilter | undefined) => void;
}) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const active = isActive(filter);

  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
      <Box component="span" sx={{ color: active ? "primary.main" : undefined }}>
        {label}
      </Box>
      <IconButton
        size="small"
        aria-label={`Filter ${label}`}
        aria-pressed={active}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          width: 22,
          height: 22,
          p: 0,
          borderRadius: "6px",
          color: active ? "primary.main" : "text.disabled",
          bgcolor: active ? `${theme.palette.primary.main}1f` : "transparent",
          "&:hover": { color: "primary.main" },
        }}
      >
        <Filter size={13} fill={active ? "currentColor" : "none"} strokeWidth={2.2} />
      </IconButton>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: -6, horizontal: "left" }}
        slotProps={{ paper: { sx: { width: 312, maxWidth: "calc(100vw - 24px)", p: 2 } } }}
      >
        <Typography sx={{ fontSize: 13, fontWeight: 650, mb: 1.5 }}>Filter {label.toLowerCase()}</Typography>
        {anchor ? (
          kind === "date" ? (
            <DateFilter filter={filter} timeZone={timeZone} onChange={onChange} />
          ) : (
            <ValueFilter filter={filter} options={options ?? []} onChange={onChange} />
          )
        ) : null}
        <Divider sx={{ my: 1.5, mx: -2 }} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button size="small" variant="text" color="inherit" disabled={!active} onClick={() => onChange(undefined)}>
            Clear filter
          </Button>
          <Button size="small" variant="contained" onClick={() => setAnchor(null)}>
            Done
          </Button>
        </Stack>
      </Popover>
    </Box>
  );
}

function ValueFilter({
  filter,
  options,
  onChange,
}: {
  filter: ColumnFilter | undefined;
  options: { value: string; count: number }[];
  onChange: (filter: ColumnFilter | undefined) => void;
}) {
  const theme = useTheme();
  const [find, setFind] = useState("");
  const selected = filter?.values;
  // Keep values that are selected but no longer offered (other filters hid them), so they stay visible.
  const all = useMemo(() => {
    const list = [...options];
    for (const value of selected ?? []) {
      if (!list.some((item) => item.value === value)) {
        list.push({ value, count: 0 });
      }
    }
    return list;
  }, [options, selected]);
  const needle = find.trim().toLowerCase();
  const visible = needle ? all.filter((item) => item.value.toLowerCase().includes(needle)) : all;

  function set(next: Partial<ColumnFilter>) {
    const merged = { ...filter, ...next };
    onChange(isActive(merged) ? merged : undefined);
  }

  function toggle(value: string) {
    const current = selected ?? all.map((item) => item.value);
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    set({ values: next.length === all.length ? undefined : next });
  }

  return (
    <Stack spacing={1}>
      <TextField
        size="small"
        label="Contains"
        value={filter?.text ?? ""}
        onChange={(event) => set({ text: event.target.value || undefined })}
        autoFocus
      />
      <Typography variant="overline" component="div" sx={{ color: "text.secondary", lineHeight: "16px", pt: 0.5 }}>
        Or pick values
      </Typography>
      <TextField
        size="small"
        placeholder={`Find in ${all.length} value${all.length === 1 ? "" : "s"}`}
        value={find}
        onChange={(event) => setFind(event.target.value)}
      />
      <Stack direction="row" spacing={0.5} sx={{ mx: -0.75 }}>
        <Button size="small" variant="text" onClick={() => set({ values: undefined })}>
          Select all
        </Button>
        <Button size="small" variant="text" onClick={() => set({ values: [] })}>
          Select none
        </Button>
        {needle && visible.length > 0 ? (
          <Button size="small" variant="text" onClick={() => set({ values: visible.map((item) => item.value) })}>
            Only these
          </Button>
        ) : null}
      </Stack>
      <MenuList dense disablePadding sx={{ maxHeight: 260, overflow: "auto", mx: -0.5, border: `1px solid ${theme.palette.divider}`, borderRadius: "8px", py: 0.5 }}>
        {visible.map((item) => (
          <MenuItem
            key={item.value}
            dense
            onClick={() => toggle(item.value)}
            role="menuitemcheckbox"
            aria-checked={selected === undefined || selected.includes(item.value)}
            sx={{ gap: 1, px: 1, mx: 0.5, minHeight: 32, borderRadius: "6px" }}
          >
            <Checkbox
              size="small"
              checked={selected === undefined || selected.includes(item.value)}
              sx={{ p: 0.25 }}
              tabIndex={-1}
            />
            <Typography
              variant="body2"
              sx={{
                flex: 1,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontStyle: item.value === BLANK ? "italic" : undefined,
                color: item.value === BLANK ? "text.secondary" : undefined,
              }}
              title={item.value}
            >
              {item.value}
            </Typography>
            <Typography variant="caption" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {item.count}
            </Typography>
          </MenuItem>
        ))}
        {visible.length === 0 ? (
          <Typography variant="body2" color="textSecondary" sx={{ px: 1, py: 0.5 }}>
            No values
          </Typography>
        ) : null}
      </MenuList>
    </Stack>
  );
}

function DateFilter({
  filter,
  timeZone,
  onChange,
}: {
  filter: ColumnFilter | undefined;
  timeZone: string;
  onChange: (filter: ColumnFilter | undefined) => void;
}) {
  function set(next: Partial<ColumnFilter>) {
    const merged = { ...filter, ...next };
    onChange(isActive(merged) ? merged : undefined);
  }

  // Presets follow the same time zone the dates are shown and filtered in.
  const daysAgo = (days: number) => dayIn(new Date(Date.now() - days * 86_400_000).toISOString(), timeZone);

  return (
    <Stack spacing={1.25}>
      <TextField
        select
        size="small"
        label="Show"
        value={filter?.presence ?? "any"}
        onChange={(event) => set({ presence: event.target.value as ColumnFilter["presence"] })}
      >
        <MenuItem value="any">All rows</MenuItem>
        <MenuItem value="has">Only rows with a date</MenuItem>
        <MenuItem value="empty">Only empty</MenuItem>
      </TextField>
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          type="date"
          label="From"
          value={filter?.from ?? ""}
          onChange={(event) => set({ from: event.target.value || undefined })}
          slotProps={{ inputLabel: { shrink: true } }}
          fullWidth
        />
        <TextField
          size="small"
          type="date"
          label="To"
          value={filter?.to ?? ""}
          onChange={(event) => set({ to: event.target.value || undefined })}
          slotProps={{ inputLabel: { shrink: true } }}
          fullWidth
        />
      </Stack>
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
        {[
          { label: "Today", from: daysAgo(0) },
          { label: "Yesterday", from: daysAgo(1), to: daysAgo(1) },
          { label: "Last 7 days", from: daysAgo(6) },
          { label: "Last 30 days", from: daysAgo(29) },
        ].map((preset) => (
          <Button
            key={preset.label}
            size="small"
            variant="outlined"
            onClick={() => set({ from: preset.from, to: preset.to ?? daysAgo(0) })}
            sx={{ textTransform: "none", minHeight: 28, px: 1.25 }}
          >
            {preset.label}
          </Button>
        ))}
      </Stack>
    </Stack>
  );
}
