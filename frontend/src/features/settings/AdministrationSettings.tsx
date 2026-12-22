import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, type FormEvent, type MouseEvent } from "react";
import { roleDescriptions } from "@/features/settings/MembersSettings";
import { TimeZoneField } from "@/features/settings/GroupSettingsTab";
import { userFacingError } from "@/shared/api/errors";
import {
  adminGroupsQueryKey,
  adminUsersQueryKey,
  createAdminUser,
  createGroup,
  deleteAdminUser,
  deleteGroup,
  impersonationSessionsQueryKey,
  listAdminGroups,
  listAdminUsers,
  listImpersonationEntries,
  listImpersonationSessions,
  removeMembership,
  setMembership,
  updateAdminUser,
  updateGroup,
} from "@/shared/api/groups";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateMedium, formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { groupRoles, type AdminGroup, type AdminUser, type GroupRole } from "@/shared/types/groups";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  overflow: "hidden",
}));

const SectionHeader = styled(Stack)({
  flexDirection: "row",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 16,
});

/** Settings → Administration: groups, users, memberships and impersonation (Super Admin only, ADR 061). */
export function AdministrationSettings() {
  return (
    <Stack spacing={5}>
      <Alert severity="info" variant="outlined">
        You are a <strong>Super Admin</strong>. You can create groups and accounts, put people in groups, and view
        the app as any other user to help them. To change one person&apos;s per-area access, open that group with the
        group switcher and use Settings → Members.
      </Alert>
      <GroupsSection />
      <UsersSection />
      <ImpersonationAuditSection />
    </Stack>
  );
}

// ---- Groups -----------------------------------------------------------------------------------------------------

type GroupEditor = { mode: "create" } | { mode: "edit"; group: AdminGroup };

function GroupsSection() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const groupsQuery = useQuery({ queryKey: adminGroupsQueryKey, queryFn: listAdminGroups });
  const [editor, setEditor] = useState<GroupEditor | null>(null);
  const [toDelete, setToDelete] = useState<AdminGroup | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteGroup(id),
    onSuccess: async () => {
      setToDelete(null);
      await queryClient.invalidateQueries({ queryKey: adminGroupsQueryKey });
      await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
    },
    onError: (caught) => setDeleteError(userFacingError(caught) ?? "The group could not be deleted."),
  });

  return (
    <Stack spacing={2}>
      <SectionHeader>
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2">
            Groups
          </Typography>
          <Typography variant="body2" color="text.secondary">
            A group owns its sheets, keys, clients, mailboxes and automations. Only empty groups can be deleted;
            Flexis always stays.
          </Typography>
        </Stack>
        <Button sx={{ flexShrink: 0 }} onClick={() => setEditor({ mode: "create" })}>
          New group
        </Button>
      </SectionHeader>
      <Panel>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Group</TableCell>
                <TableCell align="left">Time zone</TableCell>
                <TableCell align="right">Members</TableCell>
                <TableCell align="left">Created</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(groupsQuery.data ?? []).map((group) => (
                <TableRow key={group.id} hover>
                  <TableCell align="left">
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {group.name}
                      </Typography>
                      {group.isFlexis ? <Chip size="small" color="secondary" label="Flexis" /> : null}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {group.slug}
                    </Typography>
                  </TableCell>
                  <TableCell align="left">
                    <Typography variant="body2">{group.timeZoneId || "Not set"}</Typography>
                  </TableCell>
                  <TableCell align="right">{group.memberCount}</TableCell>
                  <TableCell align="left">
                    <Typography variant="caption" color="text.secondary">
                      {formatDateMedium(group.createdAt, timeZone)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                      <Button size="small" variant="text" onClick={() => setEditor({ mode: "edit", group })}>
                        Rename
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        color="error"
                        disabled={group.isFlexis}
                        onClick={() => {
                          setDeleteError(null);
                          setToDelete(group);
                        }}
                      >
                        Delete
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Panel>

      {editor ? <GroupDialog editor={editor} onClose={() => setEditor(null)} /> : null}
      {toDelete ? (
        <Dialog open onClose={() => !deleteMutation.isPending && setToDelete(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete {toDelete.name}?</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              {deleteError ? <Alert severity="error">{deleteError}</Alert> : null}
              <Typography variant="body2">
                Members lose the group; their accounts stay. Groups that still hold data (profiles, keys, mailboxes,
                clients…) cannot be deleted.
              </Typography>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button variant="text" disabled={deleteMutation.isPending} onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button
              color="error"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(toDelete.id)}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function GroupDialog({ editor, onClose }: { editor: GroupEditor; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { refreshSession } = useAuth();
  const [name, setName] = useState(editor.mode === "edit" ? editor.group.name : "");
  const [timeZoneId, setTimeZoneId] = useState(editor.mode === "edit" ? editor.group.timeZoneId : "");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () =>
      editor.mode === "create"
        ? createGroup({ name, timeZoneId: timeZoneId || null })
        : updateGroup(editor.group.id, { name, timeZoneId: timeZoneId || null }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminGroupsQueryKey });
      await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
      await refreshSession();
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
        <DialogTitle>{editor.mode === "create" ? "New group" : `Rename ${editor.group.name}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              autoFocus
              fullWidth
            />
            <TimeZoneField value={timeZoneId} onChange={setTimeZoneId} />
            {editor.mode === "create" ? (
              <Typography variant="body2" color="text.secondary">
                A new group starts empty and uses the Flexis group&apos;s Google and Microsoft clients until it saves
                its own. Add an Admin for it under Users → Groups.
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
            {editor.mode === "create" ? "Create" : "Save"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

// ---- Users -------------------------------------------------------------------------------------------------------

type UserEditor = { mode: "create" } | { mode: "edit"; user: AdminUser };

function UsersSection() {
  const { session, startImpersonation } = useAuth();
  const queryClient = useQueryClient();
  const usersQuery = useQuery({ queryKey: adminUsersQueryKey, queryFn: listAdminUsers });
  const [editor, setEditor] = useState<UserEditor | null>(null);
  const [membershipsOf, setMembershipsOf] = useState<AdminUser | null>(null);
  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const [impersonateMenu, setImpersonateMenu] = useState<{ anchor: HTMLElement; user: AdminUser } | null>(null);
  const [impersonating, setImpersonating] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAdminUser(id),
    onSuccess: async () => {
      setToDelete(null);
      await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
      await queryClient.invalidateQueries({ queryKey: adminGroupsQueryKey });
    },
    onError: (caught) => {
      setToDelete(null);
      setActionError(userFacingError(caught));
    },
  });

  async function viewAs(user: AdminUser, groupId: string | null) {
    setImpersonateMenu(null);
    setImpersonating(user.id);
    setActionError(null);
    try {
      await startImpersonation(user.id, groupId);
    } catch (caught) {
      setActionError(userFacingError(caught));
      setImpersonating(null);
    }
  }

  function openViewAs(event: MouseEvent<HTMLElement>, user: AdminUser) {
    if (user.memberships.length > 1) {
      setImpersonateMenu({ anchor: event.currentTarget, user });
      return;
    }
    void viewAs(user, user.memberships[0]?.groupId ?? null);
  }

  return (
    <Stack spacing={2}>
      <SectionHeader>
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2">
            Users
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Every Flexis account. View as opens the app exactly as that person sees it for up to one hour; a
            banner shows how to exit, and every change made meanwhile is recorded below.
          </Typography>
        </Stack>
        <Button sx={{ flexShrink: 0 }} onClick={() => setEditor({ mode: "create" })}>
          New user
        </Button>
      </SectionHeader>
      {actionError ? (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      ) : null}
      <Panel>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">User</TableCell>
                <TableCell align="left">Status</TableCell>
                <TableCell align="left">Groups</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(usersQuery.data ?? []).map((user) => {
                const isSelf = user.id === session?.user.id;
                return (
                  <TableRow key={user.id} hover>
                    <TableCell align="left">
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {user.displayName}
                        {isSelf ? " (you)" : ""}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {user.email}
                      </Typography>
                    </TableCell>
                    <TableCell align="left">
                      <Stack direction="row" spacing={0.5}>
                        {user.isSuperAdmin ? <Chip size="small" color="secondary" label="Super Admin" /> : null}
                        <Chip
                          size="small"
                          variant="outlined"
                          color={user.isActive ? "success" : "warning"}
                          label={user.isActive ? "Active" : "Inactive"}
                        />
                      </Stack>
                    </TableCell>
                    <TableCell align="left">
                      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap" }}>
                        {user.memberships.length === 0 ? (
                          <Typography variant="caption" color="text.secondary">
                            No group
                          </Typography>
                        ) : null}
                        {user.memberships.map((membership) => (
                          <Chip
                            key={membership.groupId}
                            size="small"
                            variant="outlined"
                            label={`${membership.groupName} · ${membership.role}`}
                          />
                        ))}
                      </Stack>
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="secondary"
                          disabled={isSelf || user.isSuperAdmin || !user.isActive || impersonating !== null}
                          loading={impersonating === user.id}
                          title={
                            user.isSuperAdmin
                              ? "Super Admins cannot be impersonated"
                              : !user.isActive
                                ? "Inactive accounts cannot be impersonated"
                                : undefined
                          }
                          onClick={(event) => openViewAs(event, user)}
                        >
                          View as
                        </Button>
                        <Button size="small" variant="text" onClick={() => setMembershipsOf(user)}>
                          Groups
                        </Button>
                        <Button size="small" variant="text" onClick={() => setEditor({ mode: "edit", user })}>
                          Edit
                        </Button>
                        <Button
                          size="small"
                          variant="text"
                          color="error"
                          disabled={isSelf}
                          onClick={() => setToDelete(user)}
                        >
                          Delete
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

      <Menu
        anchorEl={impersonateMenu?.anchor}
        open={Boolean(impersonateMenu)}
        onClose={() => setImpersonateMenu(null)}
      >
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, py: 0.5, display: "block" }}>
          View as {impersonateMenu?.user.displayName} in…
        </Typography>
        {impersonateMenu?.user.memberships.map((membership) => (
          <MenuItem
            key={membership.groupId}
            onClick={() => void viewAs(impersonateMenu.user, membership.groupId)}
          >
            {membership.groupName} ({membership.role})
          </MenuItem>
        ))}
      </Menu>

      {editor ? <UserDialog editor={editor} onClose={() => setEditor(null)} /> : null}
      {membershipsOf ? (
        <MembershipsDialog
          user={(usersQuery.data ?? []).find((user) => user.id === membershipsOf.id) ?? membershipsOf}
          onClose={() => setMembershipsOf(null)}
        />
      ) : null}
      {toDelete ? (
        <Dialog open onClose={() => !deleteMutation.isPending && setToDelete(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete {toDelete.displayName}?</DialogTitle>
          <DialogContent>
            <Typography variant="body2">
              The account, its memberships, notifications and desktop devices are removed. Group data stays with
              the groups. To keep the account but block sign-in, use Edit → Active instead.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button variant="text" disabled={deleteMutation.isPending} onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button
              color="error"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(toDelete.id)}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function UserDialog({ editor, onClose }: { editor: UserEditor; onClose: () => void }) {
  const queryClient = useQueryClient();
  const groupsQuery = useQuery({ queryKey: adminGroupsQueryKey, queryFn: listAdminGroups });
  const editing = editor.mode === "edit" ? editor.user : null;
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState(editing?.displayName ?? "");
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(editing?.isSuperAdmin ?? false);
  const [groupId, setGroupId] = useState("");
  const [role, setRole] = useState<GroupRole>("User");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      editing
        ? updateAdminUser(editing.id, {
            displayName,
            isActive,
            isSuperAdmin,
            password: password.length > 0 ? password : null,
          })
        : createAdminUser({
            email,
            displayName,
            password,
            isSuperAdmin,
            groupId: groupId || null,
            role: groupId ? role : null,
          }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
      await queryClient.invalidateQueries({ queryKey: adminGroupsQueryKey });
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
        <DialogTitle>{editing ? `Edit ${editing.displayName}` : "New user"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {editing ? (
              <TextField label="Email" value={editing.email} disabled fullWidth />
            ) : (
              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                fullWidth
              />
            )}
            <TextField
              label="Display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              fullWidth
            />
            <TextField
              label={editing ? "Reset password" : "Password"}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required={!editing}
              helperText={
                editing
                  ? "Leave blank to keep the current password."
                  : "8 or more characters, with a letter and a digit."
              }
              fullWidth
            />
            {!editing ? (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  select
                  label="Group"
                  value={groupId}
                  onChange={(event) => setGroupId(event.target.value)}
                  helperText="Optional: you can add groups later."
                  fullWidth
                >
                  <MenuItem value="">No group yet</MenuItem>
                  {(groupsQuery.data ?? []).map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      {group.name}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Role"
                  value={role}
                  disabled={!groupId}
                  onChange={(event) => setRole(event.target.value as GroupRole)}
                  helperText={roleDescriptions[role]}
                  fullWidth
                >
                  {groupRoles.map((item) => (
                    <MenuItem key={item} value={item}>
                      {item}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
            ) : null}
            {editing ? (
              <FormControlLabel
                control={<Switch checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />}
                label="Active (can sign in)"
              />
            ) : null}
            <FormControlLabel
              control={
                <Switch checked={isSuperAdmin} onChange={(event) => setIsSuperAdmin(event.target.checked)} />
              }
              label="Super Admin (manages every group and user; joins Flexis as Admin)"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
            {editing ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function MembershipsDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const queryClient = useQueryClient();
  const groupsQuery = useQuery({ queryKey: adminGroupsQueryKey, queryFn: listAdminGroups });
  const [newGroupId, setNewGroupId] = useState("");
  const [newRole, setNewRole] = useState<GroupRole>("User");
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
    await queryClient.invalidateQueries({ queryKey: adminGroupsQueryKey });
  }

  const setMutation = useMutation({
    mutationFn: ({ groupId, role }: { groupId: string; role: GroupRole }) => setMembership(user.id, groupId, role),
    onSuccess: async () => {
      setError(null);
      setNewGroupId("");
      await refresh();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });
  const removeMutation = useMutation({
    mutationFn: (groupId: string) => removeMembership(user.id, groupId),
    onSuccess: async () => {
      setError(null);
      await refresh();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });
  const busy = setMutation.isPending || removeMutation.isPending;
  const available = (groupsQuery.data ?? []).filter(
    (group) => !user.memberships.some((membership) => membership.groupId === group.id),
  );

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Groups of {user.displayName}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {user.memberships.length === 0 ? <Alert severity="info">Not in any group yet.</Alert> : null}
          {user.memberships.map((membership) => (
            <Stack key={membership.groupId} direction="row" spacing={2} sx={{ alignItems: "center" }}>
              <Typography variant="body2" sx={{ flexGrow: 1, fontWeight: 600 }}>
                {membership.groupName}
              </Typography>
              <TextField
                select
                size="small"
                value={membership.role}
                disabled={busy}
                onChange={(event) =>
                  setMutation.mutate({ groupId: membership.groupId, role: event.target.value as GroupRole })
                }
                sx={{ width: 140 }}
              >
                {groupRoles.map((role) => (
                  <MenuItem key={role} value={role}>
                    {role}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                size="small"
                variant="text"
                color="error"
                disabled={busy}
                onClick={() => removeMutation.mutate(membership.groupId)}
              >
                Remove
              </Button>
            </Stack>
          ))}
          {available.length > 0 ? (
            <Stack direction="row" spacing={2} sx={{ alignItems: "center", pt: 1 }}>
              <TextField
                select
                size="small"
                label="Add to group"
                value={newGroupId}
                onChange={(event) => setNewGroupId(event.target.value)}
                sx={{ flexGrow: 1 }}
              >
                {available.map((group) => (
                  <MenuItem key={group.id} value={group.id}>
                    {group.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Role"
                value={newRole}
                onChange={(event) => setNewRole(event.target.value as GroupRole)}
                sx={{ width: 140 }}
              >
                {groupRoles.map((role) => (
                  <MenuItem key={role} value={role}>
                    {role}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                size="small"
                disabled={!newGroupId || busy}
                onClick={() => setMutation.mutate({ groupId: newGroupId, role: newRole })}
              >
                Add
              </Button>
            </Stack>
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

// ---- Impersonation audit -----------------------------------------------------------------------------------------

const statusColors: Record<string, "success" | "default" | "warning"> = {
  active: "success",
  exit: "default",
  expired: "warning",
};

function ImpersonationAuditSection() {
  const timeZone = useTimeZone();
  const sessionsQuery = useQuery({
    queryKey: impersonationSessionsQueryKey,
    queryFn: listImpersonationSessions,
    refetchInterval: 60_000,
  });
  const [open, setOpen] = useState<string | null>(null);
  const sessions = sessionsQuery.data ?? [];

  return (
    <Stack spacing={2}>
      <Stack spacing={0.5}>
        <Typography variant="h6" component="h2">
          Impersonation log
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Who viewed the app as whom, when, and every change they made meanwhile. Click a row for its requests.
        </Typography>
      </Stack>
      <Panel>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="left">Started</TableCell>
                <TableCell align="left">Super Admin</TableCell>
                <TableCell align="left">Viewed as</TableCell>
                <TableCell align="left">Group</TableCell>
                <TableCell align="left">Status</TableCell>
                <TableCell align="right">Changes</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sessionsQuery.isSuccess && sessions.length === 0 ? (
                <TableRow>
                  <TableCell align="left" colSpan={6}>
                    <Typography variant="body2" color="text.secondary">
                      Nobody has used View as yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
              {sessions.map((item) => (
                <Fragment key={item.id}>
                  <TableRow
                    hover
                    onClick={() => setOpen((current) => (current === item.id ? null : item.id))}
                    sx={{ cursor: "pointer" }}
                  >
                    <TableCell align="left">{formatDateTime(item.startedAt, timeZone)}</TableCell>
                    <TableCell align="left">{item.superAdminName}</TableCell>
                    <TableCell align="left">{item.targetName}</TableCell>
                    <TableCell align="left">{item.groupName || "—"}</TableCell>
                    <TableCell align="left">
                      <Chip
                        size="small"
                        variant="outlined"
                        color={statusColors[item.status] ?? "default"}
                        label={item.status === "exit" ? "Exited" : item.status === "expired" ? "Expired" : "Active"}
                      />
                    </TableCell>
                    <TableCell align="right">{item.requestCount}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell align="left" colSpan={6} sx={{ p: 0, borderBottom: open === item.id ? undefined : 0 }}>
                      <Collapse in={open === item.id} unmountOnExit>
                        <ImpersonationEntries sessionId={item.id} />
                      </Collapse>
                    </TableCell>
                  </TableRow>
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Panel>
    </Stack>
  );
}

function ImpersonationEntries({ sessionId }: { sessionId: string }) {
  const timeZone = useTimeZone();
  const entriesQuery = useQuery({
    queryKey: [...impersonationSessionsQueryKey, sessionId],
    queryFn: () => listImpersonationEntries(sessionId),
  });
  const entries = entriesQuery.data ?? [];

  return (
    <Box sx={{ px: 3, py: 1.5, bgcolor: "action.hover" }}>
      {entriesQuery.isSuccess && entries.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No changes were made in this session.
        </Typography>
      ) : null}
      {entries.length > 0 ? (
        <Table size="small">
          <TableBody>
            {entries.map((entry, index) => (
              <TableRow key={`${entry.at}-${index}`}>
                <TableCell align="left" sx={{ width: 200 }}>
                  {formatDateTime(entry.at, timeZone)}
                </TableCell>
                <TableCell align="left" sx={{ width: 80, fontFamily: "monospace" }}>
                  {entry.method}
                </TableCell>
                <TableCell align="left" sx={{ fontFamily: "monospace", fontSize: 12 }}>
                  {entry.path}
                </TableCell>
                <TableCell align="right" sx={{ width: 80 }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={entry.statusCode < 400 ? "success" : "warning"}
                    label={entry.statusCode}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </Box>
  );
}
