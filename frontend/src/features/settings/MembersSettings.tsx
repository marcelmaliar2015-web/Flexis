import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, MonitorSmartphone, ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { userFacingError } from "@/shared/api/errors";
import {
  addExistingMember,
  createMember,
  groupMembersQueryKey,
  listMemberDevices,
  listMembers,
  memberDevicesQueryKey,
  removeMember,
  revokeMemberDevice,
  updateMember,
} from "@/shared/api/groups";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import { userInitials } from "@/shared/auth/userInitials";
import { formatDateMedium, formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import {
  minAccess,
  permissionAreas,
  type AccessLevel,
  type MemberDto,
  type PermissionArea,
  type Permissions,
  type TabLevels,
} from "@/shared/types/groups";
import { ConfirmDialog, DialogHeading, MutedText, PersonCell, accessTones, roleTones } from "@/features/settings/adminUi";
import { PermissionMatrix } from "@/features/settings/PermissionMatrix";
import { AccessGlyphs, RoleSelect, RolesSection, useRoles } from "@/features/settings/RolesSettings";
import { builtInRoleDescriptions, memberRoleKey, roleBase, roleChoiceOf, type RoleKey } from "@/features/settings/roleModel";
import { DataTableFrame, EmptyState, ErrorState, Field, RowActionsMenu, SectionCard, SegmentedControl, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";

/** @deprecated Use builtInRoleDescriptions (kept for older imports). */
export const roleDescriptions = builtInRoleDescriptions;

function AccessSummary({ member }: { member: MemberDto }) {
  const changed = permissionAreas.filter((area) => member.overrides[area] !== undefined);
  const tabOverrides = Object.keys(member.tabOverrides ?? {}).length;
  if (member.role === "Admin") {
    return <MutedText>Full access</MutedText>;
  }
  return (
    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
      <AccessGlyphs areas={member.effective} tabs={member.effectiveTabs ?? {}} />
      {changed.length === 0 && tabOverrides === 0 ? (
        <MutedText>Role defaults</MutedText>
      ) : (
        <StatusChip
          tone="violet"
          plain
          status={[
            changed.length > 0 ? `${changed.length} page${changed.length === 1 ? "" : "s"} changed` : null,
            tabOverrides > 0 ? `${tabOverrides} tab${tabOverrides === 1 ? "" : "s"} changed` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      )}
    </Box>
  );
}

/** Settings → Members: the active group's people, their role and per-area access (ADR 061). Group Admins only. */
export function MembersSettings() {
  const { session } = useAuth();
  const permissions = usePermissions();
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const membersQuery = useQuery({ queryKey: groupMembersQueryKey, queryFn: listMembers });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<MemberDto | null>(null);
  const [devicesOf, setDevicesOf] = useState<MemberDto | null>(null);
  const [removing, setRemoving] = useState<MemberDto | null>(null);
  const readOnly = permissions.isImpersonating;
  const groupName = session?.activeGroup?.name ?? "this group";

  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeMember(userId),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: groupMembersQueryKey });
    },
  });

  const members = membersQuery.data ?? [];
  const [view, setView] = useState<"members" | "roles">("members");

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <SegmentedControl
          aria-label="Members or roles"
          value={view}
          onChange={setView}
          options={[
            { value: "members", label: membersQuery.data ? `Members (${members.length})` : "Members" },
            { value: "roles", label: "Roles" },
          ]}
        />
        <Typography sx={{ fontSize: 12.5, color: "text.secondary" }}>
          {view === "members" ? "Who is in the group and what they can open." : "Named permission sets you can give to members."}
        </Typography>
      </Box>
      {view === "roles" ? <RolesSection readOnly={readOnly} /> : null}
      {view === "members" ? (
      <SectionCard
        flush
        icon={<Users size={18} />}
        title={`Members of ${groupName}`}
        description="Each member has a role: Admin, User, Viewer or one of your custom roles. Permissions can change single pages and tabs for one person: Hidden removes it, View lets them look, Edit lets them change things."
        actions={
          <Button startIcon={<UserPlus size={16} />} disabled={readOnly} onClick={() => setAdding(true)}>
            Add member
          </Button>
        }
      >
        {readOnly ? (
          <Box sx={{ px: 2.5, pt: 2 }}>
            <Alert severity="info">Members cannot be changed while you are viewing as someone else.</Alert>
          </Box>
        ) : null}
        {membersQuery.isError ? (
          <ErrorState compact title="Members could not be loaded" message="Check your connection and try again." onRetry={() => void membersQuery.refetch()} retrying={membersQuery.isFetching} />
        ) : membersQuery.isPending ? (
          <TableSkeleton rows={4} columns={5} />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Member</TableCell>
                  <TableCell align="left">Role</TableCell>
                  <TableCell align="left">Access</TableCell>
                  <TableCell align="left">Joined</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                      Actions
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {members.length === 0 ? (
                  <TableEmptyRow colSpan={5}>
                    <EmptyState compact animated={false} icon={Users} title="No members yet" description="Add someone who already signs in to Flexis, or create a new account." />
                  </TableEmptyRow>
                ) : null}
                {members.map((member) => {
                  const isSelf = member.userId === session?.user.id;
                  const pinnedToFlexis = member.isSuperAdmin && session?.activeGroup?.slug === "flexis";
                  return (
                    <TableRow key={member.userId} hover>
                      <TableCell align="left" sx={{ maxWidth: 280 }}>
                        <PersonCell initials={userInitials(member)} name={`${member.displayName}${isSelf ? " (you)" : ""}`} secondary={member.email} />
                      </TableCell>
                      <TableCell align="left">
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                          <StatusChip status={member.roleName ?? member.role} tone={roleTones[member.role]} />
                          {member.isSuperAdmin ? <StatusChip status="Super Admin" tone="violet" /> : null}
                          {!member.isActive ? <StatusChip status="Inactive" tone="amber" /> : null}
                        </Box>
                      </TableCell>
                      <TableCell align="left">
                        <AccessSummary member={member} />
                      </TableCell>
                      <TableCell align="left">
                        <MutedText>{formatDateMedium(member.joinedAt, timeZone)}</MutedText>
                      </TableCell>
                      <TableCell align="right">
                        <RowActionsMenu
                          label={`Actions for ${member.displayName}`}
                          actions={[
                            { id: "permissions", label: "Permissions", icon: ShieldCheck, disabled: readOnly, onSelect: () => setEditing(member) },
                            { id: "devices", label: "Devices", icon: MonitorSmartphone, onSelect: () => setDevicesOf(member) },
                            {
                              id: "remove",
                              label: pinnedToFlexis ? "Remove (Super Admins always stay in Flexis)" : "Remove from group",
                              icon: UserMinus,
                              danger: true,
                              disabled: readOnly || isSelf || pinnedToFlexis,
                              onSelect: () => setRemoving(member),
                            },
                          ]}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </SectionCard>
      ) : null}

      {adding ? <AddMemberDialog onClose={() => setAdding(false)} /> : null}
      {editing ? <PermissionEditorDialog member={editing} onClose={() => setEditing(null)} /> : null}
      {devicesOf ? <MemberDevicesDialog member={devicesOf} onClose={() => setDevicesOf(null)} /> : null}
      {removing ? (
        <ConfirmDialog
          title={`Remove ${removing.displayName}?`}
          confirmLabel="Remove member"
          pending={removeMutation.isPending}
          onClose={() => setRemoving(null)}
          onConfirm={() => removeMutation.mutate(removing.userId)}
        >
          They lose access to {groupName}. Their account and the group&apos;s data stay; you can add them again later.
        </ConfirmDialog>
      ) : null}
    </Box>
  );
}

function AddMemberDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<RoleKey>("User");
  const [error, setError] = useState<string | null>(null);
  const { roles } = useRoles();

  const mutation = useMutation({
    mutationFn: () =>
      mode === "existing"
        ? addExistingMember({ email, ...roleChoiceOf(role) })
        : createMember({ email, displayName, password, ...roleChoiceOf(role) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: groupMembersQueryKey });
      onClose();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    mutation.mutate();
  }

  return (
    <Dialog open onClose={() => !mutation.isPending && onClose()} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={submit}>
        <DialogHeading
          title="Add member"
          description={
            mode === "existing"
              ? "Add someone who already signs in to Flexis. They will see this group in their group switcher."
              : "Create a sign-in for a new person. Share the password with them; they can change it in Account."
          }
        />
        <DialogContent>
          <Stack spacing={2.5}>
            <Tabs value={mode} onChange={(_event, next: "existing" | "new") => setMode(next)} aria-label="Account type">
              <Tab value="existing" label="Existing account" />
              <Tab value="new" label="New account" />
            </Tabs>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Field label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
            {mode === "new" ? (
              <>
                <Field label="Display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
                <Field
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  helper="8 or more characters, with a letter and a digit."
                  required
                />
              </>
            ) : null}
            <RoleSelect value={role} onChange={setRole} roles={roles} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
            {mode === "existing" ? "Add member" : "Create and add"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

export function PermissionEditorDialog({ member, onClose }: { member: MemberDto; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { roles, catalog, catalogQuery } = useRoles();
  const [role, setRole] = useState<RoleKey>(() => memberRoleKey(member));
  // Area levels: the member's effective ones (role level or their override).
  const [areas, setAreas] = useState<Permissions>(() => ({ ...member.effective }));
  // Tab overrides only (a tab not listed follows the role).
  const [tabs, setTabs] = useState<TabLevels>(() => ({ ...(member.tabOverrides ?? {}) }));
  const [error, setError] = useState<string | null>(null);
  const base = roleBase(roles, role);
  const isAdminRole = base.isAdmin;

  const effectiveTabs = useMemo(() => {
    const result: TabLevels = {};
    for (const info of catalog?.areas ?? []) {
      for (const tab of info.tabs) {
        const cap = tabs[tab.id] ?? base.tabs[tab.id];
        result[tab.id] = cap ? minAccess(areas[info.area], cap) : areas[info.area];
      }
    }
    return result;
  }, [catalog, tabs, base.tabs, areas]);

  const mutation = useMutation({
    mutationFn: () => {
      const overrides: Partial<Record<PermissionArea, AccessLevel>> = {};
      if (!isAdminRole) {
        for (const area of permissionAreas) {
          if (areas[area] !== base.areas[area]) {
            overrides[area] = areas[area];
          }
        }
      }
      return updateMember(member.userId, { ...roleChoiceOf(role), overrides, tabOverrides: isAdminRole ? {} : tabs });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupMembersQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["group", "roles"] }),
      ]);
      onClose();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  function changeRole(next: RoleKey) {
    setRole(next);
    // A new role starts from its own levels; tweak single pages and tabs afterwards.
    setAreas({ ...roleBase(roles, next).areas });
    setTabs({});
  }

  const changedAreas = permissionAreas.filter((area) => areas[area] !== base.areas[area]).length;
  const changedTabs = Object.keys(tabs).length;

  return (
    <Dialog open onClose={() => !mutation.isPending && onClose()} fullWidth maxWidth="md" scroll="paper">
      <DialogHeading title={`Permissions for ${member.displayName}`} description={member.email} />
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start" }}>
            <RoleSelect value={role} onChange={changeRole} roles={roles} />
            <EffectiveSummary isAdmin={isAdminRole} areas={areas} tabs={effectiveTabs} changedAreas={changedAreas} changedTabs={changedTabs} roleName={base.name} />
          </Box>
          {isAdminRole ? (
            <Alert severity="info">Admins have Edit access to every page and tab; personal changes do not apply.</Alert>
          ) : catalog ? (
            <PermissionMatrix
              catalog={catalog}
              mode="member"
              areas={areas}
              tabs={tabs}
              baseAreas={base.areas}
              baseTabs={base.tabs}
              disabled={mutation.isPending}
              onAreaChange={(area, level) => setAreas((current) => ({ ...current, [area]: level }))}
              onTabChange={(id, level) =>
                setTabs((current) => {
                  const next = { ...current };
                  if (level === null) delete next[id];
                  else next[id] = level;
                  return next;
                })
              }
            />
          ) : catalogQuery.isError ? (
            <Alert severity="error">The list of pages and tabs could not be loaded. Close and try again.</Alert>
          ) : (
            <TableSkeleton rows={7} columns={2} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        {!isAdminRole ? (
          <Button variant="text" sx={{ mr: "auto" }} onClick={() => changeRole(role)} disabled={mutation.isPending || (changedAreas === 0 && changedTabs === 0)}>
            Reset to {base.name} defaults
          </Button>
        ) : null}
        <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button loading={mutation.isPending} disabled={mutation.isPending || (!catalog && !isAdminRole)} onClick={() => mutation.mutate()}>
          Save permissions
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** What the member will be able to do, at a glance. */
function EffectiveSummary({
  isAdmin,
  areas,
  tabs,
  changedAreas,
  changedTabs,
  roleName,
}: {
  isAdmin: boolean;
  areas: Permissions;
  tabs: TabLevels;
  changedAreas: number;
  changedTabs: number;
  roleName: string;
}) {
  const theme = useTheme();
  const count = (level: AccessLevel) => permissionAreas.filter((area) => (isAdmin ? "Edit" : areas[area]) === level).length;
  const hiddenTabs = Object.entries(tabs).filter(([id, level]) => level === "Hidden" && areas[id.split(".")[0] as PermissionArea] !== "Hidden").length;
  const viewTabs = Object.entries(tabs).filter(([id, level]) => level === "View" && areas[id.split(".")[0] as PermissionArea] === "Edit").length;
  return (
    <Box
      aria-label="Effective access"
      sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", px: 1.75, py: 1.25, display: "grid", gap: 0.75, bgcolor: theme.palette.surface.subtle }}
    >
      <Typography sx={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "text.secondary" }}>
        Effective access
      </Typography>
      <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
        {(["Edit", "View", "Hidden"] as AccessLevel[]).map((level) => (
          <StatusChip key={level} tone={accessTones[level]} status={`${count(level)} ${level.toLowerCase()}`} />
        ))}
      </Box>
      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
        {isAdmin
          ? "Everything, including members and roles."
          : [
              hiddenTabs > 0 ? `${hiddenTabs} tab${hiddenTabs === 1 ? "" : "s"} hidden` : null,
              viewTabs > 0 ? `${viewTabs} tab${viewTabs === 1 ? "" : "s"} view only` : null,
              changedAreas + changedTabs > 0 ? `${changedAreas + changedTabs} personal change${changedAreas + changedTabs === 1 ? "" : "s"} on top of ${roleName}` : `Exactly ${roleName}`,
            ]
              .filter(Boolean)
              .join(" · ")}
      </Typography>
    </Box>
  );
}

function MemberDevicesDialog({ member, onClose }: { member: MemberDto; onClose: () => void }) {
  const queryClient = useQueryClient();
  const timeZone = useTimeZone();
  const readOnly = usePermissions().isImpersonating;
  const devicesQuery = useQuery({
    queryKey: memberDevicesQueryKey(member.userId),
    queryFn: () => listMemberDevices(member.userId),
  });
  const revokeMutation = useMutation({
    mutationFn: (deviceId: string) => revokeMemberDevice(member.userId, deviceId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: memberDevicesQueryKey(member.userId) });
    },
  });
  const devices = devicesQuery.data ?? [];

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogHeading
        title={`Flexis Desktop devices of ${member.displayName}`}
        description="Signing a device out stops its notifications right away. They can pair it again from Settings → Devices."
      />
      <DialogContent>
        <DataTableFrame>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Device</TableCell>
                <TableCell align="left">Status</TableCell>
                <TableCell align="left">Last seen</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {devicesQuery.isPending ? (
                <TableEmptyRow colSpan={4}>
                  <Typography sx={{ fontSize: 13, color: "text.secondary", py: 2 }}>Loading devices…</Typography>
                </TableEmptyRow>
              ) : null}
              {devicesQuery.isError ? (
                <TableEmptyRow colSpan={4}>
                  <ErrorState compact title="Devices could not be loaded" message="Try again in a moment." onRetry={() => void devicesQuery.refetch()} />
                </TableEmptyRow>
              ) : null}
              {devicesQuery.isSuccess && devices.length === 0 ? (
                <TableEmptyRow colSpan={4}>
                  <EmptyState compact animated={false} icon={MonitorSmartphone} title="No paired devices" description="Devices appear here once Flexis Desktop is paired." />
                </TableEmptyRow>
              ) : null}
              {devices.map((device) => (
                <TableRow key={device.id} hover>
                  <TableCell align="left">
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{device.name}</Typography>
                    <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                      {device.platform} · v{device.appVersion}
                    </Typography>
                  </TableCell>
                  <TableCell align="left">
                    <StatusChip status={device.online ? "Online" : "Offline"} tone={device.online ? "green" : "gray"} />
                  </TableCell>
                  <TableCell align="left">
                    <MutedText>{device.lastSeenAt ? formatDateTime(device.lastSeenAt, timeZone) : "Never"}</MutedText>
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="text"
                      color="error"
                      startIcon={<LogOut size={14} />}
                      disabled={readOnly || revokeMutation.isPending}
                      onClick={() => revokeMutation.mutate(device.id)}
                    >
                      Sign out
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTableFrame>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
