import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import OutlinedInput from "@mui/material/OutlinedInput";
import Select from "@mui/material/Select";
import IconButton from "@mui/material/IconButton";
import { alpha, useTheme } from "@mui/material/styles";
import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { providerLabel } from "@/features/mailCheck/mailCheckUi";
import { cssTransition } from "@/ui/motion";
import type { StatusTone } from "@/ui/status";

/** Mail Check label → status tone (shared palette). Unknown and quiet labels are gray. */
const labelTones: Record<string, StatusTone> = {
  rejected: "red",
  applied: "indigo",
  schedule: "violet",
  scheduled: "violet",
  assessment: "violet",
  ai_interview: "violet",
  code: "violet",
  availability: "sky",
  success: "green",
  need_action: "amber",
};

export function mailLabelTone(slug: string | null | undefined): StatusTone {
  return (slug && labelTones[slug]) || "gray";
}

export type FilterPill<T extends string> = { value: T; label: string; count?: number };

/** Filter pills with counts (aria-pressed). Wraps on narrow screens. */
export function FilterPills<T extends string>({ items, value, onChange, label }: { items: FilterPill<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  const theme = useTheme();
  return (
    <Box role="group" aria-label={label} sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <ButtonBase
            key={item.value}
            aria-pressed={selected}
            onClick={() => onChange(item.value)}
            sx={{
              height: 30,
              px: 1.25,
              gap: 0.75,
              borderRadius: 99,
              fontSize: 13,
              fontWeight: selected ? 650 : 550,
              border: `1px solid ${selected ? alpha(theme.palette.primary.main, 0.5) : theme.palette.divider}`,
              color: selected ? "primary.main" : "text.secondary",
              bgcolor: selected ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.08) : "background.paper",
              transition: cssTransition("fast", "background-color", "border-color", "color"),
              "&:hover": { color: selected ? "primary.main" : "text.primary", borderColor: selected ? undefined : theme.palette.surface.strongDivider },
              "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
            }}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <Box component="span" sx={{ fontSize: 11.5, fontWeight: 650, fontVariantNumeric: "tabular-nums", color: selected ? "primary.main" : "text.secondary", opacity: selected ? 1 : 0.85 }}>
                {item.count.toLocaleString()}
              </Box>
            ) : null}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/** Search input with a leading icon and a clear button. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  onEnter,
  busy,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  onEnter?: () => void;
  busy?: ReactNode;
}) {
  return (
    <OutlinedInput
      size="small"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onEnter?.();
      }}
      placeholder={placeholder}
      inputProps={{ "aria-label": label }}
      startAdornment={
        <InputAdornment position="start">
          <Search size={16} />
        </InputAdornment>
      }
      endAdornment={
        busy || value ? (
          <InputAdornment position="end">
            {busy}
            {value ? (
              <IconButton size="small" aria-label="Clear search" onClick={() => onChange("")} edge="end">
                <X size={15} />
              </IconButton>
            ) : null}
          </InputAdornment>
        ) : null
      }
      sx={{ minWidth: { xs: 0, sm: 320 }, width: { xs: "100%", sm: "auto" }, flex: { xs: "1 1 100%", sm: "0 1 420px" } }}
    />
  );
}

/** Mailbox picker (only rendered when there is more than one mailbox). */
export function MailboxSelect({ mailboxes, value, onChange }: { mailboxes: { id: string; email: string; provider: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <Select size="small" value={value} onChange={(event) => onChange(event.target.value)} inputProps={{ "aria-label": "Mailbox" }} sx={{ minWidth: 220 }}>
      <MenuItem value="all">All mailboxes</MenuItem>
      {mailboxes.map((mailbox) => (
        <MenuItem key={mailbox.id} value={mailbox.id}>
          {providerLabel(mailbox.provider)} · {mailbox.email}
        </MenuItem>
      ))}
    </Select>
  );
}

/** Compact number block used in run summaries. */
export function MiniStat({ label, value, tone }: { label: string; value: number; tone?: "error" | "primary" }) {
  const theme = useTheme();
  const color = tone === "error" && value > 0 ? theme.palette.error.main : tone === "primary" && value > 0 ? theme.palette.primary.main : theme.palette.text.primary;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ fontSize: 12, fontWeight: 550, color: "text.secondary", whiteSpace: "nowrap" }}>{label}</Box>
      <Box sx={{ fontSize: 18, lineHeight: "26px", fontWeight: 700, fontVariantNumeric: "tabular-nums", color, transition: cssTransition("base", "color") }}>{value.toLocaleString()}</Box>
    </Box>
  );
}

export function MiniStatGrid({ children }: { children: ReactNode }) {
  return <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))" }}>{children}</Box>;
}
