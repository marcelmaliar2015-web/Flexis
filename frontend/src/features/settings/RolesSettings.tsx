import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { keyframes, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, KeyRound, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { userFacingError } from "@/shared/api/errors";
import {
  createGroupRole,
  deleteGroupRole,
  getPermissionCatalog,
  groupMembersQueryKey,
  groupRolesQueryKey,
  listGroupRoles,
  permissionCatalogQueryKey,
  updateGroupRole,
} from "@/shared/api/groups";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { formatDateMedium } from "@/shared/time/formatTime";
import {
  minAccess,
  permissionAreaLabels,
  permissionAreas,
  type AccessLevel,
  type GroupRoleInfo,
  type PermissionArea,
  type PermissionCatalog,
  type Permissions,
  type TabLevels,
} from "@/shared/types/groups";
import { DialogHeading, MutedText, accessTones, roleTones } from "@/features/settings/adminUi";
import { PermissionMatrix } from "@/features/settings/PermissionMatrix";
import { builtInRoleDescriptions, fallbackRoles, roleKeyOf, type RoleKey } from "@/features/settings/roleModel";
import { ErrorState, Field, LabeledControl, RowActionsMenu, SectionCard, StatusChip, TableSkeleton } from "@/ui/page";
import { reducedMotionQuery, staggerDelay } from "@/ui/motion";
import { statusColors } from "@/ui/status";

const rowIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
`;

const reservedNames = ["admin", "user", "viewer", "custom", "super admin", "superadmin"];

/** Roles and the permission catalog of the active group (group Admins). */
export function useRoles() {
  const rolesQuery = useQuery({ queryKey: groupRolesQueryKey, queryFn: listGroupRoles });
  const catalogQuery = useQuery({ queryKey: permissionCatalogQueryKey, queryFn: getPermissionCatalog, staleTime: Infinity });
  return { rolesQuery, catalogQuery, roles: rolesQuery.data ?? fallbackRoles(), catalog: catalogQuery.data };
}

// ---- Role picker (members dialogs) -----------------------------------------------------------------------------

export function RoleSelect({ value, onChange, roles, label = "Role" }: { value: RoleKey; onChange: (key: RoleKey) => void; roles: GroupRoleInfo[]; label?: string }) {
  const builtIn = roles.filter((role) => role.isBuiltIn);
  const custom = roles.filter((role) => !role.isBuiltIn);
  const selected = roles.find((role) => roleKeyOf(role) === value);
  const helper = selected
    ? selected.isBuiltIn
      ? (builtInRoleDescriptions[selected.role] ?? selected.description)
      : selected.description || "Custom role of this group."
    : undefined;
  return (
    <LabeledControl label={label} helper={helper}>
      <TextField
        select
        value={selected ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        slotProps={{ htmlInput: { "aria-label": label } }}
        fullWidth
      >
        <ListSubheader sx={{ lineHeight: "32px", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.05em" }}>Built-in</ListSubheader>
        {builtIn.map((role) => (
          <MenuItem key={roleKeyOf(role)} value={roleKeyOf(role)}>
            {role.name}
          </MenuItem>
        ))}
        {custom.length > 0 ? (
          <ListSubheader sx={{ lineHeight: "32px", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.05em" }}>Custom roles</ListSubheader>
        ) : null}
        {custom.map((role) => (
          <MenuItem key={roleKeyOf(role)} value={roleKeyOf(role)}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, width: "100%" }}>
              <span>{role.name}</span>
              <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
                {role.memberCount} member{role.memberCount === 1 ? "" : "s"}
              </Typography>
            </Box>
          </MenuItem>
        ))}
      </TextField>
    </LabeledControl>
  );
}

// ---- Compact access summary ------------------------------------------------------------------------------------

const areaShort: Record<PermissionArea, string> = {
  JobApplication: "JA",
  MailCheck: "MC",
  Statistics: "St",
  Automation: "Au",
  Usage: "Us",
  Logs: "Lg",
  Integrations: "In",
};

/** One small tile per area, colored by level; a corner dot marks tabs narrower than the area. */
export function AccessGlyphs({ areas, tabs }: { areas: Permissions; tabs: TabLevels }) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "flex", gap: "3px" }} aria-label="Access by area">
      {permissionAreas.map((area) => {
        const level = areas[area] ?? "Hidden";
        const limited = Object.entries(tabs).filter(
          ([id, cap]) => id.startsWith(`${area}.`) && cap !== undefined && minAccess(level, cap) !== level,
        ).length;
        const colors = statusColors(accessTones[level], theme.palette.mode);
        return (
          <Tooltip key={area} title={`${permissionAreaLabels[area]}: ${level}${limited > 0 ? ` · ${limited} tab${limited === 1 ? "" : "s"} limited` : ""}`}>
            <Box
              sx={{
                position: "relative",
                width: 26,
                height: 22,
                borderRadius: "6px",
                display: "grid",
                placeItems: "center",
                fontSize: 10.5,
                fontWeight: 700,
                color: colors.fg,
                bgcolor: level === "Hidden" ? "transparent" : colors.bg,
                border: `1px ${level === "Hidden" ? "dashed" : "solid"} ${colors.border}`,
                opacity: level === "Hidden" ? 0.7 : 1,
              }}
            >
              {areaShort[area]}
              {limited > 0 && level !== "Hidden" ? (
                <Box sx={{ position: "absolute", top: -3, right: -3, width: 7, height: 7, borderRadius: "50%", bgcolor: "warning.main", border: `1.5px solid ${theme.palette.background.paper}` }} />
              ) : null}
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}

function summaryLine(areas: Permissions, tabs: TabLevels): string {
  const count = (level: AccessLevel) => permissionAreas.filter((area) => areas[area] === level).length;
  const limited = Object.entries(tabs).filter(([id, cap]) => {
    const area = id.split(".")[0] as PermissionArea;
    const level = areas[area] ?? "Hidden";
    return cap !== undefined && level !== "Hidden" && minAccess(level, cap) !== level;
  }).length;
  const parts = [`${count("Edit")} edit`, `${count("View")} view`, `${count("Hidden")} hidden`];
  return `${parts.join(" · ")}${limited > 0 ? ` · ${limited} tab${limited === 1 ? "" : "s"} limited` : ""}`;
}

// ---- Roles section ---------------------------------------------------------------------------------------------

type EditorState = { mode: "create" | "edit" | "view"; role: GroupRoleInfo | null; template: GroupRoleInfo | null; key: number };

/** Settings → Members → Roles (ADR 066): built-in roles (read-only) and the group's custom roles. */
export function RolesSection({ readOnly }: { readOnly: boolean }) {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const { rolesQuery, catalogQuery, roles, catalog } = useRoles();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleting, setDeleting] = useState<GroupRoleInfo | null>(null);
  const customCount = roles.filter((role) => !role.isBuiltIn).length;

  const open = (mode: EditorState["mode"], role: GroupRoleInfo | null, template: GroupRoleInfo | null = null) =>
    setEditor({ mode, role, template, key: Date.now() });

  return (
    <>
      <SectionCard
        flush
        icon={<KeyRound size={18} />}
        title="Roles"
        description="A role is a named set of page and tab permissions. Built-in roles are fixed; create your own (for example Recruiter or Finance) and give it to members. Changes to a role apply to everyone who has it."
        actions={
          <Button startIcon={<Plus size={16} />} disabled={readOnly || !catalog} onClick={() => open("create", null)}>
            New role
          </Button>
        }
      >
        {rolesQuery.isError || catalogQuery.isError ? (
          <ErrorState
            compact
            title="Roles could not be loaded"
            message="Check your connection and try again."
            onRetry={() => {
              void rolesQuery.refetch();
              void catalogQuery.refetch();
            }}
            retrying={rolesQuery.isFetching || catalogQuery.isFetching}
          />
        ) : rolesQuery.isPending ? (
          <TableSkeleton rows={4} columns={5} />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Role</TableCell>
                  <TableCell align="left">Access</TableCell>
                  <TableCell align="right">Members</TableCell>
                  <TableCell align="left">Updated</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                      Actions
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {roles.map((role, index) => (
                  <TableRow
                    key={roleKeyOf(role)}
                    hover
                    sx={{
                      cursor: catalog ? "pointer" : "default",
                      animation: `${rowIn} 220ms cubic-bezier(.2,.8,.2,1) ${staggerDelay(index)}s both`,
                      [reducedMotionQuery]: { animation: "none" },
                    }}
                    onClick={() => catalog && open(role.isBuiltIn || readOnly ? "view" : "edit", role)}
                  >
                    <TableCell align="left" sx={{ maxWidth: 340 }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Typography component="span" sx={{ fontSize: 13.5, fontWeight: 600 }}>
                          {role.name}
                        </Typography>
                        {role.isBuiltIn ? (
                          <Tooltip title="Built-in role: cannot be changed or deleted">
                            <Box component="span" sx={{ display: "inline-flex", color: "text.disabled" }}>
                              <Lock size={13} />
                            </Box>
                          </Tooltip>
                        ) : (
                          <StatusChip status="Custom" tone={roleTones.Custom} plain />
                        )}
                      </Box>
                      <Typography sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {(role.isBuiltIn ? builtInRoleDescriptions[role.role] : role.description) || "No description"}
                      </Typography>
                    </TableCell>
                    <TableCell align="left">
                      <AccessGlyphs areas={role.areas} tabs={role.tabs} />
                    </TableCell>
                    <TableCell align="right">
                      <Typography component="span" sx={{ fontSize: 13, fontVariantNumeric: "tabular-nums", fontWeight: role.memberCount > 0 ? 600 : 400, color: role.memberCount > 0 ? "text.primary" : "text.secondary" }}>
                        {role.memberCount}
                      </Typography>
                    </TableCell>
                    <TableCell align="left">
                      <MutedText>{role.updatedAt ? formatDateMedium(role.updatedAt, timeZone) : "—"}</MutedText>
                    </TableCell>
                    <TableCell align="right" onClick={(event) => event.stopPropagation()}>
                      <RowActionsMenu
                        label={`Actions for ${role.name}`}
                        actions={
                          role.isBuiltIn
                            ? [
                                { id: "view", label: "View permissions", icon: Eye, disabled: !catalog, onSelect: () => open("view", role) },
                                { id: "duplicate", label: "Duplicate as custom role", icon: Copy, disabled: readOnly || !catalog, onSelect: () => open("create", null, role) },
                              ]
                            : [
                                { id: "edit", label: "Edit role", icon: Pencil, disabled: readOnly || !catalog, onSelect: () => open("edit", role) },
                                { id: "duplicate", label: "Duplicate", icon: Copy, disabled: readOnly || !catalog, onSelect: () => open("create", null, role) },
                                { id: "delete", label: "Delete role", icon: Trash2, danger: true, disabled: readOnly, onSelect: () => setDeleting(role) },
                              ]
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {customCount === 0 ? (
              <Box sx={{ px: 2.5, py: 2, borderTop: `1px solid ${theme.palette.divider}`, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                <Typography sx={{ fontSize: 13, color: "text.secondary", flex: 1, minWidth: 240 }}>
                  No custom roles yet. Duplicate a built-in role to start from its permissions, then narrow pages and tabs.
                </Typography>
                <Button size="small" variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly || !catalog} onClick={() => open("create", null)}>
                  Create a role
                </Button>
              </Box>
            ) : null}
          </Box>
        )}
      </SectionCard>

      {editor && catalog ? (
        <RoleEditorDialog
          key={editor.key}
          catalog={catalog}
          roles={roles}
          mode={editor.mode}
          role={editor.role}
          template={editor.template}
          onClose={() => setEditor(null)}
          onDuplicate={(role) => open("create", null, role)}
        />
      ) : null}
      {deleting ? <DeleteRoleDialog role={deleting} roles={roles} onClose={() => setDeleting(null)} /> : null}
    </>
  );
}

// ---- Role editor -----------------------------------------------------------------------------------------------

function RoleEditorDialog({
  catalog,
  roles,
  mode,
  role,
  template,
  onClose,
  onDuplicate,
}: {
  catalog: PermissionCatalog;
  roles: GroupRoleInfo[];
  mode: "create" | "edit" | "view";
  role: GroupRoleInfo | null;
  template: GroupRoleInfo | null;
  onClose: () => void;
  onDuplicate: (role: GroupRoleInfo) => void;
}) {
  const queryClient = useQueryClient();
  const source = role ?? template;
  const readOnly = mode === "view";
  const [name, setName] = useState(() => (mode === "create" ? (template ? copyName(template.name, roles) : "") : (role?.name ?? "")));
  const [description, setDescription] = useState(() => (source?.isBuiltIn ? "" : (source?.description ?? "")));
  const [areas, setAreas] = useState<Permissions>(() =>
    source ? { ...source.areas } : (Object.fromEntries(permissionAreas.map((area) => [area, area === "Integrations" ? "Hidden" : "View"])) as Permissions),
  );
  const [tabs, setTabs] = useState<TabLevels>(() => ({ ...(source?.tabs ?? {}) }));
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameError = useMemo(() => {
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2 || trimmed.length > 40) return "Use 2 to 40 characters.";
    if (reservedNames.includes(trimmed.toLowerCase())) return "That is a built-in role name.";
    const clash = roles.some((item) => !item.isBuiltIn && item.id !== role?.id && item.name.toLowerCase() === trimmed.toLowerCase());
    return clash ? "Another role already has this name." : null;
  }, [name, roles, role]);
  const descriptionError = description.trim().length > 200 ? "At most 200 characters." : null;

  const mutation = useMutation({
    mutationFn: () => {
      // Tab entries of Edit mean "same as page": leave them out.
      const cleanTabs = Object.fromEntries(Object.entries(tabs).filter(([, level]) => level && level !== "Edit"));
      const request = { name: name.trim(), description: description.trim(), areas, tabs: cleanTabs };
      return mode === "edit" && role?.id ? updateGroupRole(role.id, request) : createGroupRole(request);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupRolesQueryKey }),
        queryClient.invalidateQueries({ queryKey: groupMembersQueryKey }),
      ]);
      onClose();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (nameError || descriptionError) return;
    mutation.mutate();
  }

  function setAll(level: AccessLevel) {
    setAreas(Object.fromEntries(permissionAreas.map((area) => [area, level])) as Permissions);
  }

  const title = mode === "create" ? (template ? `Duplicate ${template.name}` : "New role") : mode === "edit" ? `Edit ${role?.name}` : role?.name;
  const description_ =
    mode === "view"
      ? "Built-in roles cannot be changed. Duplicate it to make a custom role from these permissions."
      : "Set each page, then open a page to narrow single tabs. A tab never gets more access than its page.";

  return (
    <Dialog open onClose={() => !mutation.isPending && onClose()} fullWidth maxWidth="md" scroll="paper">
      <Box component="form" onSubmit={submit} sx={{ display: "contents" }}>
        <DialogHeading title={title} description={description_} />
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {mode === "edit" && role && role.memberCount > 0 ? (
              <Alert severity="info" variant="outlined">
                {role.memberCount} member{role.memberCount === 1 ? " has" : "s have"} this role. Saving changes their access right away
                (their personal overrides stay).
              </Alert>
            ) : null}
            {readOnly ? null : (
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) minmax(0, 1.4fr)" } }}>
                <Field
                  label="Name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => setTouched(true)}
                  error={touched && nameError ? nameError : undefined}
                  helper={touched && nameError ? undefined : "Unique in this group, e.g. Recruiter."}
                  inputProps={{ maxLength: 40 }}
                  required
                  autoFocus
                />
                <Field
                  label="Description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  error={descriptionError ?? undefined}
                  helper={descriptionError ? undefined : `${description.trim().length}/200 · Optional; shown in the role picker.`}
                  inputProps={{ maxLength: 200 }}
                />
              </Box>
            )}
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography sx={{ fontSize: 12.5, color: "text.secondary", flex: 1, minWidth: 200 }}>{summaryLine(areas, tabs)}</Typography>
              {readOnly ? null : (
                <>
                  <Typography component="span" sx={{ fontSize: 12.5, color: "text.secondary" }}>
                    Set every page to
                  </Typography>
                  {(["Hidden", "View", "Edit"] as AccessLevel[]).map((level) => (
                    <Button key={level} size="small" variant="text" onClick={() => setAll(level)} sx={{ minWidth: 0, px: 1 }}>
                      {level}
                    </Button>
                  ))}
                </>
              )}
            </Box>
            <PermissionMatrix
              catalog={catalog}
              mode="role"
              areas={areas}
              tabs={tabs}
              disabled={readOnly || mutation.isPending}
              onAreaChange={(area, level) => setAreas((current) => ({ ...current, [area]: level }))}
              onTabChange={(id, level) =>
                setTabs((current) => {
                  const next = { ...current };
                  if (level === null || level === "Edit") delete next[id];
                  else next[id] = level;
                  return next;
                })
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          {readOnly && role ? (
            <Button variant="text" startIcon={<Copy size={15} />} sx={{ mr: "auto" }} onClick={() => onDuplicate(role)}>
              Duplicate as custom role
            </Button>
          ) : null}
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {readOnly ? null : (
            <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
              {mode === "edit" ? "Save role" : "Create role"}
            </Button>
          )}
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function copyName(base: string, roles: GroupRoleInfo[]): string {
  const taken = new Set(roles.map((role) => role.name.toLowerCase()));
  const stem = `${base} copy`.slice(0, 34);
  if (!taken.has(stem.toLowerCase()) && !reservedNames.includes(stem.toLowerCase())) return stem;
  for (let index = 2; index < 100; index++) {
    const candidate = `${stem} ${index}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return stem;
}

// ---- Delete ----------------------------------------------------------------------------------------------------

function DeleteRoleDialog({ role, roles, onClose }: { role: GroupRoleInfo; roles: GroupRoleInfo[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const targets = roles.filter((item) => item.role === "User" || item.role === "Viewer" || (!item.isBuiltIn && item.id !== role.id));
  const [target, setTarget] = useState<string>("Viewer");
  const [error, setError] = useState<string | null>(null);
  const inUse = role.memberCount > 0;

  const mutation = useMutation({
    mutationFn: () => deleteGroupRole(role.id!, inUse ? (target.startsWith("custom:") ? target.slice(7) : target) : null),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupRolesQueryKey }),
        queryClient.invalidateQueries({ queryKey: groupMembersQueryKey }),
      ]);
      onClose();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  return (
    <Dialog open onClose={() => !mutation.isPending && onClose()} fullWidth maxWidth="xs">
      <DialogHeading title={`Delete ${role.name}?`} />
      <DialogContent>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {inUse
              ? `${role.memberCount} member${role.memberCount === 1 ? " has" : "s have"} this role. Choose where they move; their personal overrides stay.`
              : "Nobody has this role. Deleting it cannot be undone."}
          </Typography>
          {inUse ? (
            <LabeledControl label="Move members to" helper="Admin is not offered: deleting a role never grants admin rights.">
              <TextField select value={target} onChange={(event) => setTarget(event.target.value)} slotProps={{ htmlInput: { "aria-label": "Move members to" } }} fullWidth>
                {targets.map((item) => (
                  <MenuItem key={roleKeyOf(item)} value={roleKeyOf(item)}>
                    {item.name}
                    {item.isBuiltIn ? "" : " (custom)"}
                  </MenuItem>
                ))}
              </TextField>
            </LabeledControl>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button color="error" loading={mutation.isPending} disabled={mutation.isPending} onClick={() => mutation.mutate()}>
          {inUse ? "Move members and delete" : "Delete role"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
