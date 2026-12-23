import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { ChevronRight, CornerDownRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { accessTones, useAccessToggleSx } from "@/features/settings/adminUi";
import { cssTransition } from "@/ui/motion";
import { StatusChip } from "@/ui/page";
import { statusColors } from "@/ui/status";
import {
  minAccess,
  permissionAreaHints,
  type AccessLevel,
  type PermissionArea,
  type PermissionCatalog,
  type Permissions,
  type TabLevels,
} from "@/shared/types/groups";

/**
 * Permission editor (ADR 066): one row per area with Hidden / View / Edit, expandable to the area's tabs.
 *
 * - "role" mode edits a custom role: tab choices are Same as page / View / Hidden (a tab can only narrow its page).
 * - "member" mode edits one member's overrides on top of their role: areas and tabs show what the role gives and
 *   mark what is changed; a tab can follow the role, be opened up to the page level, or be narrowed.
 */
export type PermissionMatrixProps = {
  catalog: PermissionCatalog;
  mode: "role" | "member";
  /** Area levels being edited (role mode: the role's; member mode: role level or the member's override). */
  areas: Permissions;
  /** Role mode: the role's tab caps. Member mode: the member's tab overrides. */
  tabs: TabLevels;
  /** Member mode: the role's own levels, to show what is inherited and what is changed. */
  baseAreas?: Permissions;
  /** Member mode: the role's tab caps. */
  baseTabs?: TabLevels;
  onAreaChange: (area: PermissionArea, level: AccessLevel) => void;
  /** null removes the tab entry (role: same as page; member: follow the role). */
  onTabChange: (tabId: string, level: AccessLevel | null) => void;
  disabled?: boolean;
};

const levels: AccessLevel[] = ["Hidden", "View", "Edit"];

export function PermissionMatrix({ catalog, mode, areas, tabs, baseAreas, baseTabs, onAreaChange, onTabChange, disabled = false }: PermissionMatrixProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<Partial<Record<PermissionArea, boolean>>>(() =>
    Object.fromEntries(catalog.areas.map((info) => [info.area, info.tabs.some((tab) => tabs[tab.id] !== undefined)])),
  );

  return (
    <Box
      data-testid="permission-matrix"
      role="table"
      aria-label="Permissions by area and tab"
      sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", overflow: "hidden" }}
    >
      <Box
        role="row"
        sx={{
          display: { xs: "none", sm: "grid" },
          gridTemplateColumns: "minmax(0, 1fr) auto",
          gap: 2,
          px: 2,
          py: 1,
          bgcolor: theme.palette.surface.subtle,
          borderBottom: `1px solid ${theme.palette.divider}`,
          fontSize: 11.5,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: "text.secondary",
        }}
      >
        <Box role="columnheader">Area and tabs</Box>
        <Box role="columnheader" sx={{ textAlign: "right" }}>
          Access
        </Box>
      </Box>
      {catalog.areas.map((info, index) => {
        const level = areas[info.area] ?? "Hidden";
        const base = baseAreas?.[info.area];
        const areaChanged = mode === "member" && base !== undefined && base !== level;
        const restricted = info.tabs.filter((tab) => {
          const cap = tabs[tab.id] ?? (mode === "member" ? baseTabs?.[tab.id] : undefined);
          return cap !== undefined && minAccess(level, cap) !== level;
        }).length;
        const tabEdits = info.tabs.filter((tab) => tabs[tab.id] !== undefined).length;
        const expanded = Boolean(open[info.area]);
        return (
          <Box key={info.area} sx={{ borderTop: index === 0 ? 0 : `1px solid ${theme.palette.divider}` }}>
            <Box
              role="row"
              sx={{
                position: "relative",
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) auto" },
                alignItems: "center",
                gap: { xs: 1, sm: 2 },
                px: 2,
                py: 1.5,
                "&::before": areaChanged
                  ? { content: '""', position: "absolute", left: 0, top: 8, bottom: 8, width: 3, borderRadius: 2, bgcolor: "primary.main" }
                  : undefined,
              }}
            >
              <Box role="cell" sx={{ display: "flex", alignItems: "flex-start", gap: 1, minWidth: 0 }}>
                {info.tabs.length > 0 ? (
                  <IconButton
                    size="small"
                    aria-label={`${expanded ? "Hide" : "Show"} ${info.label} tabs`}
                    aria-expanded={expanded}
                    onClick={() => setOpen((current) => ({ ...current, [info.area]: !expanded }))}
                    sx={{ mt: "-3px", ml: -0.75 }}
                  >
                    <Box component="span" sx={{ display: "inline-flex", transition: cssTransition("fast", "transform"), transform: expanded ? "rotate(90deg)" : "none" }}>
                      <ChevronRight size={16} />
                    </Box>
                  </IconButton>
                ) : (
                  <Box sx={{ width: 28, flexShrink: 0 }} />
                )}
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <ButtonBase
                      disableRipple
                      disabled={info.tabs.length === 0}
                      onClick={() => setOpen((current) => ({ ...current, [info.area]: !expanded }))}
                      sx={{ fontSize: 13.5, fontWeight: 600, color: "text.primary", borderRadius: 1, textAlign: "left" }}
                    >
                      {info.label}
                    </ButtonBase>
                    {areaChanged ? <StatusChip status={`Changed from ${base}`} tone="violet" plain /> : null}
                    {level !== "Hidden" && restricted > 0 ? (
                      <StatusChip status={`${restricted} tab${restricted === 1 ? "" : "s"} limited`} tone="amber" plain />
                    ) : null}
                  </Box>
                  <Typography sx={{ fontSize: 12.5, color: "text.secondary", mt: "2px" }}>
                    {permissionAreaHints[info.area]}
                    {info.tabs.length > 0 ? ` · ${info.tabs.length} tabs` : ""}
                    {tabEdits > 0 && !expanded ? ` · ${tabEdits} set` : ""}
                  </Typography>
                </Box>
              </Box>
              <Box role="cell" sx={{ justifySelf: { xs: "start", sm: "end" }, pl: { xs: 4.5, sm: 0 } }}>
                <AreaToggle area={info.label} value={level} disabled={disabled} onChange={(next) => onAreaChange(info.area, next)} />
              </Box>
            </Box>
            {info.tabs.length > 0 ? (
              <Collapse in={expanded} timeout={180} unmountOnExit>
                <Box sx={{ bgcolor: alpha(theme.palette.text.primary, theme.palette.mode === "dark" ? 0.03 : 0.018), borderTop: `1px dashed ${theme.palette.divider}`, py: 0.5 }}>
                  {level === "Hidden" ? (
                    <Typography sx={{ fontSize: 12.5, color: "text.secondary", px: 2, pl: 6.5, py: 1.25 }}>
                      {info.label} is hidden, so all of its tabs are hidden. Give the page View or Edit to set tabs.
                    </Typography>
                  ) : (
                    info.tabs.map((tab) => (
                      <TabRow
                        key={tab.id}
                        mode={mode}
                        label={tab.label}
                        description={tab.description}
                        areaLevel={level}
                        value={tabs[tab.id]}
                        roleCap={mode === "member" ? baseTabs?.[tab.id] : undefined}
                        disabled={disabled}
                        onChange={(next) => onTabChange(tab.id, next)}
                      />
                    ))
                  )}
                </Box>
              </Collapse>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}

function AreaToggle({ area, value, disabled, onChange }: { area: string; value: AccessLevel; disabled: boolean; onChange: (level: AccessLevel) => void }) {
  const toggleSx = useAccessToggleSx();
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      disabled={disabled}
      onChange={(_event, next: AccessLevel | null) => {
        if (next) {
          onChange(next);
        }
      }}
      aria-label={`${area} access`}
    >
      {levels.map((level) => (
        <ToggleButton key={level} value={level} sx={toggleSx(level)}>
          {level}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

type TabChoice = "inherit" | "page" | "View" | "Hidden";

function TabRow({
  mode,
  label,
  description,
  areaLevel,
  value,
  roleCap,
  disabled,
  onChange,
}: {
  mode: "role" | "member";
  label: string;
  description: string;
  areaLevel: AccessLevel;
  /** The explicit entry being edited (role cap or member override). */
  value: AccessLevel | undefined;
  /** Member mode: the role's cap for this tab. */
  roleCap: AccessLevel | undefined;
  disabled: boolean;
  onChange: (level: AccessLevel | null) => void;
}) {
  const theme = useTheme();
  const toggleSx = useAccessToggleSx();
  const cap = value ?? roleCap;
  const effective = cap ? minAccess(areaLevel, cap) : areaLevel;
  const explicit = value !== undefined;
  const choice: TabChoice =
    mode === "member" && !explicit ? "inherit" : !cap || cap === "Edit" ? "page" : cap === "View" ? "View" : "Hidden";
  const roleDefault = roleCap ? minAccess(areaLevel, roleCap) : areaLevel;
  const effectiveColors = statusColors(accessTones[effective], theme.palette.mode);

  const options: { value: TabChoice; label: string; hint: string }[] = [
    ...(mode === "member"
      ? [{ value: "inherit" as const, label: "Role", hint: `Follow the role (${roleDefault})` }]
      : []),
    { value: "page", label: "Page", hint: `Same as the page (${areaLevel})` },
    { value: "View", label: "View", hint: "Can look, cannot change" },
    { value: "Hidden", label: "Hidden", hint: "Tab is not shown" },
  ];

  function select(next: TabChoice | null) {
    if (!next || next === choice) {
      return;
    }
    if (next === "inherit") {
      onChange(null);
    } else if (next === "page") {
      // Role: no entry. Member: an explicit Edit cap lifts a narrower role cap back to the page level.
      onChange(mode === "role" || !roleCap || roleCap === "Edit" ? null : "Edit");
    } else {
      onChange(next);
    }
  }

  return (
    <Box
      role="row"
      sx={{
        position: "relative",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) auto" },
        alignItems: "center",
        gap: { xs: 0.75, sm: 2 },
        px: 2,
        py: 1,
        pl: { xs: 4, sm: 6.5 },
        transition: cssTransition("fast", "background-color"),
        "&:hover": { bgcolor: alpha(theme.palette.text.primary, 0.025) },
        "&::before": explicit
          ? { content: '""', position: "absolute", left: { xs: 20, sm: 36 }, top: 10, bottom: 10, width: 2, borderRadius: 2, bgcolor: "primary.main" }
          : undefined,
      }}
    >
      <Box role="cell" sx={{ minWidth: 0, display: "flex", gap: 1, alignItems: "flex-start" }}>
        <Box sx={{ color: "text.disabled", mt: "1px", flexShrink: 0 }}>
          <CornerDownRight size={14} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{label}</Typography>
            <Tooltip title={explicit ? "Set here" : mode === "member" && roleCap ? "From the role" : "Same as the page"}>
              <Box
                component="span"
                aria-label={`Effective: ${effective}`}
                sx={{
                  fontSize: 11,
                  fontWeight: 600,
                  lineHeight: "18px",
                  px: 0.75,
                  borderRadius: "6px",
                  color: effectiveColors.fg,
                  bgcolor: explicit ? effectiveColors.bg : "transparent",
                  border: `1px ${explicit ? "solid" : "dashed"} ${effectiveColors.border}`,
                  transition: cssTransition("fast", "background-color", "color", "border-color"),
                }}
              >
                {effective}
              </Box>
            </Tooltip>
            {cap && cap !== "Edit" && minAccess(areaLevel, cap) === areaLevel ? (
              <Typography component="span" sx={{ fontSize: 11.5, color: "text.secondary" }}>
                (page is already {areaLevel})
              </Typography>
            ) : null}
          </Box>
          <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{description}</Typography>
        </Box>
      </Box>
      <Box role="cell" sx={{ justifySelf: { xs: "start", sm: "end" }, display: "flex", alignItems: "center", gap: 0.5 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={choice}
          disabled={disabled}
          onChange={(_event, next: TabChoice | null) => select(next)}
          aria-label={`${label} tab access`}
        >
          {options.map((option) => (
            <Tooltip key={option.value} title={option.hint} enterDelay={400}>
              <ToggleButton
                value={option.value}
                sx={{
                  ...toggleSx(option.value === "View" ? "View" : option.value === "Hidden" ? "Hidden" : "Edit"),
                  minWidth: 56,
                  py: 0.25,
                  fontSize: 12,
                }}
              >
                {option.label}
              </ToggleButton>
            </Tooltip>
          ))}
        </ToggleButtonGroup>
        {mode === "role" && explicit ? (
          <Tooltip title="Back to same as page">
            <span>
              <IconButton size="small" aria-label={`Reset ${label}`} disabled={disabled} onClick={() => onChange(null)}>
                <RotateCcw size={14} />
              </IconButton>
            </span>
          </Tooltip>
        ) : null}
      </Box>
    </Box>
  );
}
