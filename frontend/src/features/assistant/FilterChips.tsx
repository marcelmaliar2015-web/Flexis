import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, X } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { cssTransition } from "@/ui/motion";
import { assistantKeys, getAssistantMeta } from "@/features/assistant/api";
import { setSearchFilters } from "@/features/assistant/store";
import { useAssistantTokens } from "@/features/assistant/theme";
import type { AssistantFilters, AssistantSource } from "@/features/assistant/types";

type Option = { value: string; label: string };

const sourceOptions: Option[] = [
  { value: "profile", label: "Profiles" },
  { value: "archive", label: "Archives" },
  { value: "search-base", label: "Search base" },
];

/** Profile ▾ · Status ▾ · Source ▾ — chips instead of form fields (ADR 062). */
export function FilterChips({ filters }: { filters: AssistantFilters }) {
  const meta = useQuery({ queryKey: assistantKeys.meta, queryFn: getAssistantMeta, staleTime: 5 * 60_000 });
  const profiles: Option[] = (meta.data?.profiles ?? []).map((title) => ({ value: title, label: title }));
  const statuses: Option[] = [
    ...(meta.data?.statuses ?? ["Applied", "Interview", "Banned", "Invalid", "Expired", "Other"]).map((status) => ({ value: status, label: status })),
    { value: "none", label: "Not applied" },
  ];

  return (
    <Box role="group" aria-label="Filters" sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
      <Chip
        label="Profile"
        value={filters.profile}
        options={profiles}
        emptyText={meta.isLoading ? "Loading…" : "No profiles yet"}
        onChange={(profile) => setSearchFilters({ profile })}
      />
      <Chip label="Status" value={filters.status} options={statuses} onChange={(status) => setSearchFilters({ status })} />
      <Chip
        label="Source"
        value={filters.source}
        options={sourceOptions}
        onChange={(source) => setSearchFilters({ source: source as AssistantSource | null })}
      />
    </Box>
  );
}

function Chip({
  label,
  value,
  options,
  onChange,
  emptyText = "Nothing to pick",
}: {
  label: string;
  value: string | null;
  options: Option[];
  onChange: (value: string | null) => void;
  emptyText?: string;
}) {
  const t = useAssistantTokens();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const active = value !== null;
  const selected = options.find((option) => option.value === value);

  return (
    <>
      <ButtonBase
        aria-haspopup="listbox"
        aria-expanded={anchor ? true : undefined}
        aria-label={active ? `${label}: ${selected?.label ?? value}. Change filter` : `Filter by ${label.toLowerCase()}`}
        onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
        sx={{
          height: 28,
          pl: 1.25,
          pr: active ? 0.5 : 0.875,
          gap: 0.5,
          borderRadius: `${t.radius.pill}px`,
          fontFamily: "inherit",
          fontSize: 12.5,
          fontWeight: 600,
          color: active ? t.primaryStrong : t.textSecondary,
          bgcolor: active ? t.primarySoft : t.paper,
          border: `1px solid ${active ? "transparent" : t.divider}`,
          transition: cssTransition("fast", "background-color", "color", "border-color"),
          "&:hover": { bgcolor: active ? t.primarySoft : t.subtle, color: active ? t.primary : t.text },
          "&.Mui-focusVisible": { outline: `2px solid ${t.focusRing}`, outlineOffset: 1 },
        }}
      >
        <Box component="span" sx={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {active ? selected?.label ?? value : label}
        </Box>
        {active ? (
          <Box
            component="span"
            role="button"
            aria-label={`Clear ${label.toLowerCase()} filter`}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              onChange(null);
            }}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 20,
              height: 20,
              borderRadius: "50%",
              "&:hover": { bgcolor: "rgba(79, 70, 229, 0.14)" },
            }}
          >
            <X size={13} />
          </Box>
        ) : (
          <ChevronDown size={14} />
        )}
      </ButtonBase>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              minWidth: 180,
              maxHeight: 320,
              borderRadius: `${t.radius.card}px`,
              boxShadow: t.menuShadow,
              border: `1px solid ${t.divider}`,
            },
          },
          list: { dense: true, "aria-label": label } as object,
        }}
        sx={{ zIndex: 1500 }}
      >
        {options.length === 0 ? (
          <MenuItem disabled sx={{ fontSize: 13 }}>{emptyText}</MenuItem>
        ) : (
          options.map((option) => (
            <MenuItem
              key={option.value}
              selected={option.value === value}
              onClick={() => {
                onChange(option.value === value ? null : option.value);
                setAnchor(null);
              }}
              sx={{ fontSize: 13, gap: 1, minHeight: 34 }}
            >
              <Box component="span" sx={{ flex: 1 }}>{option.label}</Box>
              {option.value === value ? <Check size={14} /> : null}
            </MenuItem>
          ))
        )}
      </Menu>
    </>
  );
}
