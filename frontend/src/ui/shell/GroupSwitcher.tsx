import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useMemo, useState, type MouseEvent } from "react";
import { cssTransition } from "@/ui/motion";
import type { ShellGroup } from "@/ui/shell/types";

const avatarHues = [
  ["#4f46e5", "#7c3aed"],
  ["#0284c7", "#4f46e5"],
  ["#7c3aed", "#db2777"],
  ["#059669", "#0284c7"],
  ["#d97706", "#dc2626"],
  ["#4338ca", "#0ea5e9"],
];

function groupInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function hueFor(id: string): string[] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return avatarHues[hash % avatarHues.length];
}

export function GroupAvatar({ group, size = 28 }: { group: ShellGroup; size?: number }) {
  const [from, to] = hueFor(group.id);
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: `${Math.round(size * 0.28)}px`,
        display: "grid",
        placeItems: "center",
        color: "#fff",
        fontSize: Math.round(size * 0.4),
        fontWeight: 700,
        letterSpacing: "0.2px",
        background: `linear-gradient(135deg, ${from}, ${to})`,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)",
      }}
    >
      {groupInitials(group.name)}
    </Box>
  );
}

function MenuSectionLabel({ children }: { children: string }) {
  return (
    <Box sx={{ px: "10px", pt: "6px", pb: "4px", fontSize: 11, fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
    </Box>
  );
}

function RoleChip({ role }: { role: string }) {
  const theme = useTheme();
  return (
    <Box
      component="span"
      sx={{
        px: "6px",
        height: 18,
        display: "inline-flex",
        alignItems: "center",
        borderRadius: "5px",
        fontSize: 10.5,
        fontWeight: 650,
        letterSpacing: "0.2px",
        color: theme.palette.text.secondary,
        bgcolor: theme.palette.surface.subtle,
        border: `1px solid ${theme.palette.divider}`,
        flexShrink: 0,
      }}
    >
      {role}
    </Box>
  );
}

export type GroupSwitcherProps = {
  groups: ShellGroup[];
  activeGroupId: string | null;
  onSwitch: (groupId: string) => void;
  collapsed?: boolean;
  /** Render even with a single group (read-only label). Default false: hidden with ≤ 1 group. */
  alwaysShow?: boolean;
  disabled?: boolean;
  /** Extra section (e.g. Super Admin: groups you are not a member of). Makes the menu interactive. */
  otherGroups?: ShellGroup[];
  otherGroupsLabel?: string;
  otherGroupsLoading?: boolean;
  /** Called when the menu opens (lazy-load otherGroups). */
  onOpen?: () => void;
  /** Overline of the member groups section. */
  groupsLabel?: string;
};

/** Group switcher (ADR 061): avatar initials, name and role; searchable menu when more than 6 groups. */
export function GroupSwitcher({
  groups,
  activeGroupId,
  onSwitch,
  collapsed = false,
  alwaysShow = false,
  disabled,
  otherGroups,
  otherGroupsLabel = "Other groups",
  otherGroupsLoading = false,
  onOpen,
  groupsLabel = "Switch group",
}: GroupSwitcherProps) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const others = otherGroups ?? [];
  const active = groups.find((group) => group.id === activeGroupId) ?? others.find((group) => group.id === activeGroupId) ?? groups[0];
  const searchable = groups.length + others.length > 6;
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(() => (needle ? groups.filter((group) => group.name.toLowerCase().includes(needle)) : groups), [groups, needle]);
  const filteredOthers = useMemo(() => (needle ? others.filter((group) => group.name.toLowerCase().includes(needle)) : others), [others, needle]);
  const hasOtherSection = otherGroups !== undefined;

  if (!active || (groups.length < 2 && !alwaysShow && !hasOtherSection)) return null;
  const interactive = (groups.length > 1 || hasOtherSection) && !disabled;

  const open = (event: MouseEvent<HTMLElement>) => {
    if (!interactive) return;
    setQuery("");
    setAnchor(event.currentTarget);
    onOpen?.();
  };

  const renderItem = (group: ShellGroup) => {
    const selected = group.id === active.id;
    return (
      <MenuItem
        key={group.id}
        selected={selected}
        onClick={() => {
          setAnchor(null);
          if (!selected) onSwitch(group.id);
        }}
        sx={{ gap: "10px" }}
      >
        <GroupAvatar group={group} size={24} />
        <Box sx={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{group.name}</Box>
        {group.detail ? (
          <Box component="span" sx={{ fontSize: 12, color: "text.secondary", flexShrink: 0 }}>
            {group.detail}
          </Box>
        ) : group.role ? (
          <RoleChip role={group.role} />
        ) : null}
        <Box sx={{ width: 16, display: "grid", color: alpha(theme.palette.primary.main, 1) }}>{selected ? <Check size={15} strokeWidth={2.4} /> : null}</Box>
      </MenuItem>
    );
  };

  const trigger = (
    <ButtonBase
      onClick={open}
      disabled={!interactive}
      aria-haspopup={interactive ? "menu" : undefined}
      aria-expanded={anchor ? true : undefined}
      aria-label={`Group: ${active.name}${interactive ? ". Switch group" : ""}`}
      data-testid="group-switcher"
      sx={{
        width: "100%",
        height: collapsed ? 40 : 48,
        justifyContent: collapsed ? "center" : "flex-start",
        gap: "10px",
        px: collapsed ? 0 : "8px",
        borderRadius: "10px",
        border: `1px solid ${collapsed ? "transparent" : theme.palette.divider}`,
        bgcolor: collapsed ? "transparent" : theme.palette.background.paper,
        textAlign: "left",
        transition: cssTransition("instant", "background-color", "border-color"),
        "&:hover": { bgcolor: theme.palette.surface.subtle },
        "&.Mui-disabled": { color: "inherit" },
      }}
    >
      <GroupAvatar group={active} size={collapsed ? 30 : 30} />
      {collapsed ? null : (
        <>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ fontSize: 13.5, fontWeight: 650, lineHeight: "18px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "text.primary" }}>
              {active.name}
            </Box>
            <Box sx={{ fontSize: 11.5, lineHeight: "15px", color: "text.secondary", whiteSpace: "nowrap" }}>
              {active.role ?? "Member"}
              {groups.length > 1 ? ` · ${groups.length} groups` : ""}
            </Box>
          </Box>
          {interactive ? <ChevronsUpDown size={15} color={theme.palette.text.secondary} aria-hidden /> : null}
        </>
      )}
    </ButtonBase>
  );

  return (
    <>
      {collapsed ? (
        <Tooltip title={`${active.name}${active.role ? ` · ${active.role}` : ""}`} placement="right">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: collapsed ? "right" : "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { width: 260, mt: 0.5 } }, list: { "aria-label": "Switch group" } }}
      >
        <MenuSectionLabel>{groupsLabel}</MenuSectionLabel>
        {searchable ? (
          <Box
            sx={{ mx: "4px", mb: "4px", px: "8px", height: 32, display: "flex", alignItems: "center", gap: 1, borderRadius: "8px", bgcolor: theme.palette.surface.subtle }}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <Search size={14} color={theme.palette.text.secondary} aria-hidden />
            <InputBase
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a group…"
              inputProps={{ "aria-label": "Find a group" }}
              sx={{ flex: 1, fontSize: 13 }}
            />
          </Box>
        ) : null}
        {filtered.map((group) => renderItem(group))}
        {hasOtherSection && (filteredOthers.length > 0 || otherGroupsLoading) ? <Divider sx={{ my: "4px !important" }} /> : null}
        {hasOtherSection && (filteredOthers.length > 0 || otherGroupsLoading) ? <MenuSectionLabel>{otherGroupsLabel}</MenuSectionLabel> : null}
        {hasOtherSection && otherGroupsLoading && others.length === 0 ? (
          <Box sx={{ px: "10px", py: "8px", fontSize: 13, color: "text.secondary" }}>Loading groups…</Box>
        ) : null}
        {filteredOthers.map((group) => renderItem(group))}
        {filtered.length === 0 && filteredOthers.length === 0 && needle ? (
          <Box sx={{ px: "10px", py: "10px", fontSize: 13, color: "text.secondary" }}>No group matches “{query}”.</Box>
        ) : null}
      </Menu>
    </>
  );
}
