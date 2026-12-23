import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronRight, Eye, History, Pencil, Plus, ShieldAlert, Trash2, UserCog, UserPlus, Users, UsersRound } from "lucide-react";
import { Fragment, useState, type FormEvent, type MouseEvent } from "react";
import { roleDescriptions } from "@/features/settings/MembersSettings";
import { TimeZoneField } from "@/features/settings/GroupSettingsTab";
import { ConfirmDialog, DialogHeading, MutedText, PersonCell, roleTones } from "@/features/settings/adminUi";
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
import { userInitials } from "@/shared/auth/userInitials";
import { formatDateMedium, formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { groupRoles, type AdminGroup, type AdminUser, type GroupRole } from "@/shared/types/groups";
import { cssTransition } from "@/ui/motion";
import { EmptyState, ErrorState, Field, FormGrid, LabeledControl, RowActionsMenu, SectionCard, SettingRow, SettingRows, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";

/** Settings → Administration: groups, users, memberships and impersonation (Super Admin only, ADR 061). */
export function AdministrationSettings() {
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Alert severity="info" variant="outlined" icon={<ShieldAlert size={18} />}>
        You are a <strong>Super Admin</strong>. You can create groups and accounts, put people in groups, and view
        the app as any other user to help them. To change one person&apos;s per-area access, open that group with the
        group switcher and use Settings → Members.
      </Alert>
      <GroupsSection />
      <UsersSection />
      <ImpersonationAuditSection />
    </Box>
  );
}

/** Visually hidden header label for icon-only action columns. */
function HiddenLabel({ children }: { children: string }) {
  return (
    <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
      {children}
    </Box>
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
  const groups = groupsQuery.data ?? [];

  return (
    <SectionCard
      flush
      icon={<Building2 size={18} />}
      title="Groups"
      description="A group owns its sheets, keys, clients, mailboxes and automations. Only empty groups can be deleted; Flexis always stays."
      actions={
        <Button startIcon={<Plus size={16} />} onClick={() => setEditor({ mode: "create" })}>
          New group
        </Button>
      }
    >
      {groupsQuery.isError ? (
        <ErrorState compact title="Groups could not be loaded" message={userFacingError(groupsQuery.error) ?? "Try again in a moment."} onRetry={() => void groupsQuery.refetch()} retrying={groupsQuery.isFetching} />
      ) : groupsQuery.isPending ? (
        <TableSkeleton rows={3} columns={5} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left">Group</TableCell>
                <TableCell align="left">Time zone</TableCell>
                <TableCell align="right">Members</TableCell>
                <TableCell align="left">Created</TableCell>
                <TableCell align="right" sx={{ width: 96 }}>
                  <HiddenLabel>Actions</HiddenLabel>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {groups.length === 0 ? (
                <TableEmptyRow colSpan={5}>
                  <EmptyState compact animated={false} icon={Building2} title="No groups" description="Create a group to give a team its own workspace." />
                </TableEmptyRow>
              ) : null}
              {groups.map((group) => (
                <TableRow key={group.id} hover>
                  <TableCell align="left">
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography component="span" sx={{ fontSize: 13.5, fontWeight: 600 }}>
                        {group.name}
                      </Typography>
                      {group.isFlexis ? <StatusChip status="Flexis" tone="violet" plain /> : null}
                    </Box>
                    <Typography sx={{ fontSize: 12, color: "text.secondary", fontFamily: monoFamily }}>{group.slug}</Typography>
                  </TableCell>
                  <TableCell align="left">
                    {group.timeZoneId ? (
                      <Typography component="span" sx={{ fontSize: 13 }}>
                        {group.timeZoneId}
                      </Typography>
                    ) : (
                      <MutedText>Not set</MutedText>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {group.memberCount}
                  </TableCell>
                  <TableCell align="left">
                    <MutedText>{formatDateMedium(group.createdAt, timeZone)}</MutedText>
                  </TableCell>
                  <TableCell align="right">
                    <Box sx={{ display: "inline-flex", gap: 0.5 }}>
                      <Tooltip title="Rename">
                        <IconButton size="small" aria-label={`Rename ${group.name}`} onClick={() => setEditor({ mode: "edit", group })}>
                          <Pencil size={15} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={group.isFlexis ? "Flexis always stays" : "Delete"}>
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`Delete ${group.name}`}
                            disabled={group.isFlexis}
                            sx={{ "&:hover": { color: "error.main" } }}
                            onClick={() => {
                              setDeleteError(null);
                              setToDelete(group);
                            }}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}

      {editor ? <GroupDialog editor={editor} onClose={() => setEditor(null)} /> : null}
      {toDelete ? (
        <ConfirmDialog
          title={`Delete ${toDelete.name}?`}
          confirmLabel="Delete group"
          pending={deleteMutation.isPending}
          onClose={() => setToDelete(null)}
          onConfirm={() => deleteMutation.mutate(toDelete.id)}
        >
          <Stack spacing={2}>
            {deleteError ? <Alert severity="error">{deleteError}</Alert> : null}
            <span>
              Members lose the group; their accounts stay. Groups that still hold data (profiles, keys, mailboxes,
              clients…) cannot be deleted.
            </span>
          </Stack>
        </ConfirmDialog>
      ) : null}
    </SectionCard>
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
        <DialogHeading
          title={editor.mode === "create" ? "New group" : `Rename ${editor.group.name}`}
          description={
            editor.mode === "create"
              ? "A new group starts empty and uses the Flexis group's Google and Microsoft clients until it saves its own. Add an Admin for it under Users → Groups."
              : undefined
          }
        />
        <DialogContent>
          <Stack spacing={2.5}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Field label="Name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
            <TimeZoneField value={timeZoneId} onChange={setTimeZoneId} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
            {editor.mode === "create" ? "Create group" : "Save"}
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

  const users = usersQuery.data ?? [];

  return (
    <SectionCard
      flush
      icon={<Users size={18} />}
      title="Users"
      description="Every Flexis account. View as opens the app exactly as that person sees it for up to one hour; a banner shows how to exit, and every change made meanwhile is recorded below."
      actions={
        <Button startIcon={<UserPlus size={16} />} onClick={() => setEditor({ mode: "create" })}>
          New user
        </Button>
      }
    >
      {actionError ? (
        <Box sx={{ px: 2.5, pt: 2 }}>
          <Alert severity="error" onClose={() => setActionError(null)}>
            {actionError}
          </Alert>
        </Box>
      ) : null}
      {usersQuery.isError ? (
        <ErrorState compact title="Users could not be loaded" message={userFacingError(usersQuery.error) ?? "Try again in a moment."} onRetry={() => void usersQuery.refetch()} retrying={usersQuery.isFetching} />
      ) : usersQuery.isPending ? (
        <TableSkeleton rows={5} columns={4} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left">User</TableCell>
                <TableCell align="left">Status</TableCell>
                <TableCell align="left">Groups</TableCell>
                <TableCell align="right" sx={{ width: 150 }}>
                  <HiddenLabel>Actions</HiddenLabel>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.length === 0 ? (
                <TableEmptyRow colSpan={4}>
                  <EmptyState compact animated={false} icon={Users} title="No users" description="Create the first account with New user." />
                </TableEmptyRow>
              ) : null}
              {users.map((user) => {
                const isSelf = user.id === session?.user.id;
                const viewAsHint = user.isSuperAdmin
                  ? "Super Admins cannot be impersonated"
                  : !user.isActive
                    ? "Inactive accounts cannot be impersonated"
                    : isSelf
                      ? "This is you"
                      : `Open the app as ${user.displayName}`;
                return (
                  <TableRow key={user.id} hover>
                    <TableCell align="left" sx={{ maxWidth: 300 }}>
                      <PersonCell initials={userInitials(user)} name={`${user.displayName}${isSelf ? " (you)" : ""}`} secondary={user.email} />
                    </TableCell>
                    <TableCell align="left">
                      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                        {user.isSuperAdmin ? <StatusChip status="Super Admin" tone="violet" /> : null}
                        <StatusChip status={user.isActive ? "Active" : "Inactive"} tone={user.isActive ? "green" : "amber"} />
                      </Box>
                    </TableCell>
                    <TableCell align="left">
                      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                        {user.memberships.length === 0 ? <MutedText>No group</MutedText> : null}
                        {user.memberships.map((membership) => (
                          <StatusChip key={membership.groupId} tone={roleTones[membership.role]} plain status={`${membership.groupName} · ${membership.role}`} />
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                        <Tooltip title={viewAsHint}>
                          <span>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<Eye size={14} />}
                              disabled={isSelf || user.isSuperAdmin || !user.isActive || impersonating !== null}
                              loading={impersonating === user.id}
                              aria-haspopup={user.memberships.length > 1 ? "menu" : undefined}
                              onClick={(event) => openViewAs(event, user)}
                            >
                              View as
                            </Button>
                          </span>
                        </Tooltip>
                        <RowActionsMenu
                          label={`Actions for ${user.displayName}`}
                          actions={[
                            { id: "groups", label: "Groups", icon: UsersRound, onSelect: () => setMembershipsOf(user) },
                            { id: "edit", label: "Edit", icon: UserCog, onSelect: () => setEditor({ mode: "edit", user }) },
                            { id: "delete", label: "Delete user", icon: Trash2, danger: true, disabled: isSelf, onSelect: () => setToDelete(user) },
                          ]}
                        />
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}

      <Menu
        anchorEl={impersonateMenu?.anchor}
        open={Boolean(impersonateMenu)}
        onClose={() => setImpersonateMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <ListSubheader sx={{ lineHeight: "28px", fontSize: 12, fontWeight: 600, color: "text.secondary", bgcolor: "transparent" }}>
          View as {impersonateMenu?.user.displayName} in…
        </ListSubheader>
        {impersonateMenu?.user.memberships.map((membership) => (
          <MenuItem key={membership.groupId} onClick={() => void viewAs(impersonateMenu.user, membership.groupId)}>
            {membership.groupName}
            <Box component="span" sx={{ ml: 1, color: "text.secondary", fontSize: 12.5 }}>
              {membership.role}
            </Box>
          </MenuItem>
        ))}
      </Menu>

      {editor ? <UserDialog editor={editor} onClose={() => setEditor(null)} /> : null}
      {membershipsOf ? (
        <MembershipsDialog
          user={users.find((user) => user.id === membershipsOf.id) ?? membershipsOf}
          onClose={() => setMembershipsOf(null)}
        />
      ) : null}
      {toDelete ? (
        <ConfirmDialog
          title={`Delete ${toDelete.displayName}?`}
          confirmLabel="Delete user"
          pending={deleteMutation.isPending}
          onClose={() => setToDelete(null)}
          onConfirm={() => deleteMutation.mutate(toDelete.id)}
        >
          The account, its memberships, notifications and desktop devices are removed. Group data stays with the
          groups. To keep the account but block sign-in, use Edit → Active instead.
        </ConfirmDialog>
      ) : null}
    </SectionCard>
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
        <DialogHeading title={editing ? `Edit ${editing.displayName}` : "New user"} description={editing ? editing.email : "Create a Flexis account and, optionally, put it in a group."} />
        <DialogContent>
          <Stack spacing={2.5}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {editing ? (
              <Field label="Email" value={editing.email} disabled />
            ) : (
              <Field label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
            )}
            <Field label="Display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
            <Field
              label={editing ? "Reset password" : "Password"}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required={!editing}
              helper={editing ? "Leave blank to keep the current password." : "8 or more characters, with a letter and a digit."}
            />
            {!editing ? (
              <FormGrid>
                <LabeledControl label="Group" helper="Optional: you can add groups later.">
                  <TextField select value={groupId} onChange={(event) => setGroupId(event.target.value)} slotProps={{ htmlInput: { "aria-label": "Group" } }} fullWidth>
                    <MenuItem value="">No group yet</MenuItem>
                    {(groupsQuery.data ?? []).map((group) => (
                      <MenuItem key={group.id} value={group.id}>
                        {group.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </LabeledControl>
                <LabeledControl label="Role" helper={roleDescriptions[role]}>
                  <TextField
                    select
                    value={role}
                    disabled={!groupId}
                    onChange={(event) => setRole(event.target.value as GroupRole)}
                    slotProps={{ htmlInput: { "aria-label": "Role" } }}
                    fullWidth
                  >
                    {groupRoles.map((item) => (
                      <MenuItem key={item} value={item}>
                        {item}
                      </MenuItem>
                    ))}
                  </TextField>
                </LabeledControl>
              </FormGrid>
            ) : null}
            <SettingRows>
              {editing ? (
                <SettingRow
                  title="Active"
                  description="Can sign in."
                  control={<Switch checked={isActive} onChange={(event) => setIsActive(event.target.checked)} slotProps={{ input: { "aria-label": "Active (can sign in)" } }} />}
                />
              ) : null}
              <SettingRow
                title="Super Admin"
                description="Manages every group and user; joins Flexis as Admin."
                control={<Switch checked={isSuperAdmin} onChange={(event) => setIsSuperAdmin(event.target.checked)} slotProps={{ input: { "aria-label": "Super Admin" } }} />}
              />
            </SettingRows>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
            {editing ? "Save" : "Create user"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function MembershipsDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const theme = useTheme();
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
      <DialogHeading title={`Groups of ${user.displayName}`} description="Change the role in each group, remove a membership, or add the person to another group." />
      <DialogContent>
        <Stack spacing={2.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", overflow: "hidden" }}>
            {user.memberships.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: "text.secondary", px: 2, py: 2 }}>Not in any group yet.</Typography>
            ) : null}
            {user.memberships.map((membership, index) => (
              <Box
                key={membership.groupId}
                sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.25, borderTop: index === 0 ? 0 : `1px solid ${theme.palette.divider}` }}
              >
                <Typography sx={{ flexGrow: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {membership.groupName}
                </Typography>
                <TextField
                  select
                  size="small"
                  value={membership.role}
                  disabled={busy}
                  onChange={(event) => setMutation.mutate({ groupId: membership.groupId, role: event.target.value as GroupRole })}
                  slotProps={{ htmlInput: { "aria-label": `Role in ${membership.groupName}` } }}
                  sx={{ width: 128 }}
                >
                  {membership.role === "Custom" ? (
                    // Custom roles (ADR 066) are given by the group's Admins in Settings → Members.
                    <MenuItem value="Custom" disabled>
                      {membership.roleName ?? "Custom role"}
                    </MenuItem>
                  ) : null}
                  {groupRoles.map((role) => (
                    <MenuItem key={role} value={role}>
                      {role}
                    </MenuItem>
                  ))}
                </TextField>
                <Tooltip title="Remove from group">
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Remove from ${membership.groupName}`}
                      disabled={busy}
                      sx={{ "&:hover": { color: "error.main" } }}
                      onClick={() => removeMutation.mutate(membership.groupId)}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            ))}
          </Box>
          {available.length > 0 ? (
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) 128px auto" }, alignItems: "end" }}>
              <LabeledControl label="Add to group">
                <TextField select size="small" value={newGroupId} onChange={(event) => setNewGroupId(event.target.value)} slotProps={{ htmlInput: { "aria-label": "Add to group" } }} fullWidth>
                  {available.map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      {group.name}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
              <LabeledControl label="Role">
                <TextField select size="small" value={newRole} onChange={(event) => setNewRole(event.target.value as GroupRole)} slotProps={{ htmlInput: { "aria-label": "Role" } }} fullWidth>
                  {groupRoles.map((role) => (
                    <MenuItem key={role} value={role}>
                      {role}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
              <Button variant="outlined" startIcon={<Plus size={15} />} disabled={!newGroupId || busy} onClick={() => setMutation.mutate({ groupId: newGroupId, role: newRole })}>
                Add
              </Button>
            </Box>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---- Impersonation audit -----------------------------------------------------------------------------------------

const sessionTones = { active: "green", exit: "gray", expired: "amber" } as const;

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
    <SectionCard
      flush
      icon={<History size={18} />}
      title="Impersonation log"
      description="Who viewed the app as whom, when, and every change they made meanwhile. Click a row for its requests."
    >
      {sessionsQuery.isError ? (
        <ErrorState compact title="The log could not be loaded" message={userFacingError(sessionsQuery.error) ?? "Try again in a moment."} onRetry={() => void sessionsQuery.refetch()} retrying={sessionsQuery.isFetching} />
      ) : sessionsQuery.isPending ? (
        <TableSkeleton rows={3} columns={6} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left" sx={{ width: 36, pr: 0 }}>
                  <HiddenLabel>Expand</HiddenLabel>
                </TableCell>
                <TableCell align="left">Started</TableCell>
                <TableCell align="left">Super Admin</TableCell>
                <TableCell align="left">Viewed as</TableCell>
                <TableCell align="left">Group</TableCell>
                <TableCell align="left">Status</TableCell>
                <TableCell align="right">Changes</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sessions.length === 0 ? (
                <TableEmptyRow colSpan={7}>
                  <EmptyState compact animated={false} icon={Eye} title="No impersonation yet" description="Nobody has used View as yet." />
                </TableEmptyRow>
              ) : null}
              {sessions.map((item) => {
                const expanded = open === item.id;
                const toggle = () => setOpen((current) => (current === item.id ? null : item.id));
                return (
                  <Fragment key={item.id}>
                    <TableRow
                      hover
                      onClick={toggle}
                      tabIndex={0}
                      aria-expanded={expanded}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          toggle();
                        }
                      }}
                      sx={{ cursor: "pointer", "& > td": { borderBottom: expanded ? 0 : undefined } }}
                    >
                      <TableCell align="left" sx={{ pr: 0, color: "text.secondary" }}>
                        <Box component="span" sx={{ display: "inline-flex", transform: expanded ? "rotate(90deg)" : "none", transition: cssTransition("base", "transform") }}>
                          <ChevronRight size={16} />
                        </Box>
                      </TableCell>
                      <TableCell align="left" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                        {formatDateTime(item.startedAt, timeZone)}
                      </TableCell>
                      <TableCell align="left" sx={{ fontWeight: 600 }}>
                        {item.superAdminName}
                      </TableCell>
                      <TableCell align="left">{item.targetName}</TableCell>
                      <TableCell align="left">{item.groupName || "—"}</TableCell>
                      <TableCell align="left">
                        <StatusChip
                          status={item.status === "exit" ? "Exited" : item.status === "expired" ? "Expired" : "Active"}
                          tone={sessionTones[item.status as keyof typeof sessionTones] ?? "gray"}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        {item.requestCount}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell align="left" colSpan={7} sx={{ p: 0, height: "auto", borderBottom: expanded ? undefined : 0 }}>
                        <Collapse in={expanded} unmountOnExit>
                          <ImpersonationEntries sessionId={item.id} />
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
    </SectionCard>
  );
}

function ImpersonationEntries({ sessionId }: { sessionId: string }) {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const entriesQuery = useQuery({
    queryKey: [...impersonationSessionsQueryKey, sessionId],
    queryFn: () => listImpersonationEntries(sessionId),
  });
  const entries = entriesQuery.data ?? [];

  return (
    <Box sx={{ px: 2.5, py: 1.5, bgcolor: theme.palette.surface.subtle, borderBottom: `1px solid ${theme.palette.divider}` }}>
      {entriesQuery.isPending ? <Typography sx={{ fontSize: 13, color: "text.secondary" }}>Loading requests…</Typography> : null}
      {entriesQuery.isSuccess && entries.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: "text.secondary" }}>No changes were made in this session.</Typography>
      ) : null}
      {entries.length > 0 ? (
        <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.5 }}>
          {entries.map((entry, index) => (
            <Box
              component="li"
              key={`${entry.at}-${index}`}
              sx={{ display: "grid", gridTemplateColumns: "170px 64px minmax(0, 1fr) auto", alignItems: "center", gap: 1.5, fontSize: 12.5, minHeight: 28 }}
            >
              <Box component="span" sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                {formatDateTime(entry.at, timeZone)}
              </Box>
              <Box component="span" sx={{ fontFamily: monoFamily, fontWeight: 600 }}>
                {entry.method}
              </Box>
              <Box component="span" sx={{ fontFamily: monoFamily, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={entry.path}>
                {entry.path}
              </Box>
              <StatusChip status={String(entry.statusCode)} tone={entry.statusCode < 400 ? "green" : "amber"} plain />
            </Box>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}
