import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  overflow: "hidden",
}));

const MemberAvatar = styled(Avatar)(({ theme }) => ({
  width: 34,
  height: 34,
  fontSize: "0.82rem",
  fontWeight: 600,
  backgroundColor: theme.palette.primary.light,
  color: theme.palette.primary.contrastText,
}));

export const roleDescriptions: Record<GroupRole, string> = {
  Admin: "Everything in the group, including members and permissions.",
  User: "Works with everything; Integrations (clients, keys, sessions) is view only.",
  Viewer: "Looks at everything except Integrations; cannot change anything.",
};

const levelColors: Record<AccessLevel, "default" | "primary" | "success"> = {
  Hidden: "default",
  View: "primary",
  Edit: "success",
};

function AccessSummary({ member }: { member: MemberDto }) {
  const changed = permissionAreas.filter((area) => member.overrides[area] !== undefined);
  if (member.role === "Admin") {
    return (
      <Typography variant="caption" color="text.secondary">
        Full access
      </Typography>
    );
  }
  if (changed.length === 0) {
    return (
      <Typography variant="caption" color="text.secondary">
        {member.role} defaults
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap" }}>
      {changed.map((area) => (
        <Chip
          key={area}
          size="small"
          variant="outlined"
          color={levelColors[member.effective[area]]}
          label={`${permissionAreaLabels[area]}: ${member.effective[area]}`}
        />
      ))}
    </Stack>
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
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2">
            Members of {groupName}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Each member has a role (Admin, User, Viewer). Change single areas with Permissions: Hidden removes
            the page, View lets them look, Edit lets them change things.
          </Typography>
        </Stack>
        <Button sx={{ flexShrink: 0 }} disabled={readOnly} onClick={() => setAdding(true)}>
          Add member
        </Button>
      </Stack>
      {readOnly ? (
        <Alert severity="info">Members cannot be changed while you are viewing as someone else.</Alert>
      ) : null}
      {membersQuery.isError ? <Alert severity="error">Members could not be loaded.</Alert> : null}
      <Panel>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Member</TableCell>
                <TableCell align="left">Role</TableCell>
                <TableCell align="left">Access</TableCell>
                <TableCell align="left">Joined</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {membersQuery.isPending ? (
                <TableRow>
                  <TableCell align="left" colSpan={5}>
                    <Typography variant="body2" color="text.secondary">
                      Loading members…
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
              {members.map((member) => {
                const isSelf = member.userId === session?.user.id;
                return (
                  <TableRow key={member.userId} hover>
                    <TableCell align="left">
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                        <MemberAvatar>{userInitials(member)}</MemberAvatar>
                        <Stack spacing={0} sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                            {member.displayName}
                            {isSelf ? " (you)" : ""}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {member.email}
                          </Typography>
                        </Stack>
                      </Stack>
                    </TableCell>
                    <TableCell align="left">
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                        <Chip
                          size="small"
                          label={member.role}
                          color={member.role === "Admin" ? "primary" : "default"}
                          variant={member.role === "Admin" ? "filled" : "outlined"}
                        />
                        {member.isSuperAdmin ? <Chip size="small" color="secondary" label="Super Admin" /> : null}
                        {!member.isActive ? <Chip size="small" color="warning" label="Inactive" /> : null}
                      </Stack>
                    </TableCell>
                    <TableCell align="left">
                      <AccessSummary member={member} />
                    </TableCell>
                    <TableCell align="left">
                      <Typography variant="caption" color="text.secondary">
                        {formatDateMedium(member.joinedAt, timeZone)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                        <Button size="small" variant="text" disabled={readOnly} onClick={() => setEditing(member)}>
                          Permissions
                        </Button>
                        <Button size="small" variant="text" onClick={() => setDevicesOf(member)}>
                          Devices
                        </Button>
                        <Button
                          size="small"
                          variant="text"
                          color="error"
                          disabled={readOnly || isSelf || (member.isSuperAdmin && session?.activeGroup?.slug === "flexis")}
                          title={
                            member.isSuperAdmin && session?.activeGroup?.slug === "flexis"
                              ? "Super Admins always stay in Flexis"
                              : undefined
                          }
                          onClick={() => setRemoving(member)}
                        >
                          Remove
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Panel>

      {adding ? <AddMemberDialog onClose={() => setAdding(false)} /> : null}
      {editing ? <PermissionEditorDialog member={editing} onClose={() => setEditing(null)} /> : null}
      {devicesOf ? <MemberDevicesDialog member={devicesOf} onClose={() => setDevicesOf(null)} /> : null}
      {removing ? (
        <Dialog open onClose={() => !removeMutation.isPending && setRemoving(null)} fullWidth maxWidth="xs">
          <DialogTitle>Remove {removing.displayName}?</DialogTitle>
          <DialogContent>
            <Typography variant="body2">
              They lose access to {groupName}. Their account and the group&apos;s data stay; you can add them again
              later.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button variant="text" disabled={removeMutation.isPending} onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              color="error"
              loading={removeMutation.isPending}
              disabled={removeMutation.isPending}
              onClick={() => removeMutation.mutate(removing.userId)}
            >
              Remove
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function RoleSelect({ value, onChange }: { value: GroupRole; onChange: (role: GroupRole) => void }) {
  return (
    <TextField
      select
      label="Role"
      value={value}
      onChange={(event) => onChange(event.target.value as GroupRole)}
      helperText={roleDescriptions[value]}
      fullWidth
    >
      {groupRoles.map((role) => (
        <MenuItem key={role} value={role}>
          {role}
        </MenuItem>
      ))}
    </TextField>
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
        <DialogTitle>Add member</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Tabs value={mode} onChange={(_event, next: "existing" | "new") => setMode(next)}>
              <Tab value="existing" label="Existing account" />
              <Tab value="new" label="New account" />
            </Tabs>
            <Typography variant="body2" color="text.secondary">
              {mode === "existing"
                ? "Add someone who already signs in to Flexis. They will see this group in their group switcher."
                : "Create a sign-in for a new person. Share the password with them; they can change it in Account."}
            </Typography>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              fullWidth
            />
            {mode === "new" ? (
              <>
                <TextField
                  label="Display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  required
                  fullWidth
                />
                <TextField
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  helperText="8 or more characters, with a letter and a digit."
                  required
                  fullWidth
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
            {mode === "existing" ? "Add" : "Create and add"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

const toggleTones: Record<AccessLevel, { bg: string; fg: string }> = {
  Hidden: { bg: "#5C6672", fg: "#FFFFFF" },
  View: { bg: "#1C3F66", fg: "#FFFFFF" },
  Edit: { bg: "#2E7D32", fg: "#FFFFFF" },
};

function toggleSx(level: AccessLevel) {
  const tone = toggleTones[level];
  return {
    px: 1.5,
    minWidth: 68,
    "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: tone.bg, color: tone.fg },
    "&.Mui-selected.Mui-disabled": { opacity: 0.6, color: tone.fg },
  };
}

const AreaRow = styled(Box)(({ theme }) => ({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  alignItems: "center",
  gap: theme.spacing(2),
  padding: theme.spacing(1.25, 0),
  borderBottom: `1px solid ${theme.palette.divider}`,
  "&:last-of-type": { borderBottom: 0 },
}));

export function PermissionEditorDialog({ member, onClose }: { member: MemberDto; onClose: () => void }) {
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
      <DialogTitle>
        Permissions for {member.displayName}
        <Typography variant="body2" color="text.secondary">
          {member.email}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <RoleSelect value={role} onChange={changeRole} />
          {isAdminRole ? (
            <Alert severity="info">Admins have Edit access to every area; per-area changes do not apply.</Alert>
          ) : null}
          <Box data-testid="permission-editor">
            {permissionAreas.map((area) => {
              const level = isAdminRole ? "Edit" : levels[area];
              const isDefault = level === defaultAccess(role, area);
              return (
                <AreaRow key={area}>
                  <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {permissionAreaLabels[area]}
                      </Typography>
                      {isDefault ? null : <Chip size="small" color="secondary" variant="outlined" label="Changed" />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {permissionAreaHints[area]}
                    </Typography>
                  </Stack>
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
                </AreaRow>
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
          Save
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
      <DialogTitle>Flexis Desktop devices of {member.displayName}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Signing a device out stops its notifications right away. They can pair it again from Settings → Devices.
          </Typography>
          {devicesQuery.isSuccess && devices.length === 0 ? (
            <Alert severity="info">No paired devices.</Alert>
          ) : null}
          {devices.length > 0 ? (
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
                {devices.map((device) => (
                  <TableRow key={device.id}>
                    <TableCell align="left">
                      <Typography variant="body2">{device.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {device.platform} · v{device.appVersion}
                      </Typography>
                    </TableCell>
                    <TableCell align="left">
                      <Chip
                        size="small"
                        color={device.online ? "success" : "default"}
                        label={device.online ? "Online" : "Offline"}
                      />
                    </TableCell>
                    <TableCell align="left">
                      <Typography variant="caption" color="text.secondary">
                        {device.lastSeenAt ? formatDateTime(device.lastSeenAt, timeZone) : "Never"}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="text"
                        color="error"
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
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
