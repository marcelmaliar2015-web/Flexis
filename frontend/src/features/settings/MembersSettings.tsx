import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, MonitorSmartphone, ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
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
  defaultAccess,
  groupRoles,
  permissionAreaHints,
  permissionAreaLabels,
  permissionAreas,
  type AccessLevel,
  type GroupRole,
  type MemberDto,
  type PermissionArea,
} from "@/shared/types/groups";
import { ConfirmDialog, DialogHeading, MutedText, PersonCell, accessTones, roleTones, useAccessToggleSx } from "@/features/settings/adminUi";
import { DataTableFrame, EmptyState, ErrorState, Field, LabeledControl, RowActionsMenu, SectionCard, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";

export const roleDescriptions: Record<GroupRole, string> = {
  Admin: "Everything in the group, including members and permissions.",
  User: "Works with everything; Integrations (clients, keys, sessions) is view only.",
  Viewer: "Looks at everything except Integrations; cannot change anything.",
};

function AccessSummary({ member }: { member: MemberDto }) {
  const changed = permissionAreas.filter((area) => member.overrides[area] !== undefined);
  if (member.role === "Admin") {
    return <MutedText>Full access</MutedText>;
  }
  if (changed.length === 0) {
    return <MutedText>{member.role} defaults</MutedText>;
  }
  return (
    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
      {changed.map((area) => (
        <StatusChip key={area} tone={accessTones[member.effective[area]]} status={`${permissionAreaLabels[area]}: ${member.effective[area]}`} />
      ))}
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

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <SectionCard
        flush
        icon={<Users size={18} />}
        title={`Members of ${groupName}`}
        description="Each member has a role (Admin, User, Viewer). Change single areas with Permissions: Hidden removes the page, View lets them look, Edit lets them change things."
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
                          <StatusChip status={member.role} tone={roleTones[member.role]} />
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

function RoleSelect({ value, onChange }: { value: GroupRole; onChange: (role: GroupRole) => void }) {
  return (
    <LabeledControl label="Role" helper={roleDescriptions[value]}>
      <TextField
        select
        value={value}
        onChange={(event) => onChange(event.target.value as GroupRole)}
        slotProps={{ htmlInput: { "aria-label": "Role" } }}
        fullWidth
      >
        {groupRoles.map((role) => (
          <MenuItem key={role} value={role}>
            {role}
          </MenuItem>
        ))}
      </TextField>
    </LabeledControl>
  );
}

function AddMemberDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<GroupRole>("User");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      mode === "existing"
        ? addExistingMember({ email, role })
        : createMember({ email, displayName, password, role }),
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
            <RoleSelect value={role} onChange={setRole} />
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
  const theme = useTheme();
  const toggleSx = useAccessToggleSx();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<GroupRole>(member.role);
  const [levels, setLevels] = useState<Record<PermissionArea, AccessLevel>>(() => ({ ...member.effective }));
  const [error, setError] = useState<string | null>(null);
  const isAdminRole = role === "Admin";

  const mutation = useMutation({
    mutationFn: () => {
      const overrides: Partial<Record<PermissionArea, AccessLevel>> = {};
      if (!isAdminRole) {
        for (const area of permissionAreas) {
          if (levels[area] !== defaultAccess(role, area)) {
            overrides[area] = levels[area];
          }
        }
      }
      return updateMember(member.userId, { role, overrides });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: groupMembersQueryKey });
      onClose();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  function changeRole(next: GroupRole) {
    setRole(next);
    // A new role starts from its own defaults; tweak single areas afterwards.
    setLevels(Object.fromEntries(permissionAreas.map((area) => [area, defaultAccess(next, area)])) as Record<
      PermissionArea,
      AccessLevel
    >);
  }

  return (
    <Dialog open onClose={() => !mutation.isPending && onClose()} fullWidth maxWidth="sm">
      <DialogHeading title={`Permissions for ${member.displayName}`} description={member.email} />
      <DialogContent>
        <Stack spacing={2.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <RoleSelect value={role} onChange={changeRole} />
          {isAdminRole ? (
            <Alert severity="info">Admins have Edit access to every area; per-area changes do not apply.</Alert>
          ) : null}
          <Box data-testid="permission-editor" sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", px: 2 }}>
            {permissionAreas.map((area, index) => {
              const level = isAdminRole ? "Edit" : levels[area];
              const isDefault = level === defaultAccess(role, area);
              return (
                <Box
                  key={area}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) auto" },
                    alignItems: "center",
                    gap: { xs: 1, sm: 2 },
                    py: 1.5,
                    borderTop: index === 0 ? 0 : `1px solid ${theme.palette.divider}`,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{permissionAreaLabels[area]}</Typography>
                      {isDefault ? null : <StatusChip status="Changed" tone="violet" plain />}
                    </Box>
                    <Typography sx={{ fontSize: 12.5, color: "text.secondary", mt: "2px" }}>{permissionAreaHints[area]}</Typography>
                  </Box>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={level}
                    disabled={isAdminRole}
                    onChange={(_event, next: AccessLevel | null) => {
                      if (next) {
                        setLevels((current) => ({ ...current, [area]: next }));
                      }
                    }}
                    aria-label={`${permissionAreaLabels[area]} access`}
                  >
                    <ToggleButton value="Hidden" sx={toggleSx("Hidden")}>
                      Hidden
                    </ToggleButton>
                    <ToggleButton value="View" sx={toggleSx("View")}>
                      View
                    </ToggleButton>
                    <ToggleButton value="Edit" sx={toggleSx("Edit")}>
                      Edit
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Box>
              );
            })}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        {!isAdminRole ? (
          <Button variant="text" sx={{ mr: "auto" }} onClick={() => changeRole(role)} disabled={mutation.isPending}>
            Reset to {role} defaults
          </Button>
        ) : null}
        <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button loading={mutation.isPending} disabled={mutation.isPending} onClick={() => mutation.mutate()}>
          Save permissions
        </Button>
      </DialogActions>
    </Dialog>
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
