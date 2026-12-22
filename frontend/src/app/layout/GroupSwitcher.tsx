import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { adminGroupsQueryKey, listAdminGroups } from "@/shared/api/groups";
import { useAuth } from "@/shared/auth/AuthProvider";

const SwitchButton = styled(ButtonBase)(({ theme }) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: theme.spacing(1),
  padding: theme.spacing(0.5, 1.25, 0.5, 0.75),
  borderRadius: 999,
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  maxWidth: 240,
  "&:hover": {
    borderColor: theme.palette.primary.light,
    backgroundColor: theme.palette.action.hover,
  },
}));

const GroupMark = styled("span")(({ theme }) => ({
  width: 24,
  height: 24,
  borderRadius: 7,
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: "0.72rem",
  fontWeight: 700,
  color: theme.palette.primary.contrastText,
  background: `linear-gradient(145deg, ${theme.palette.primary.light} 0%, ${theme.palette.primary.main} 100%)`,
}));

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

/**
 * Top-bar group picker (ADR 061). Shown only when there is a choice: more than one membership, or a Super Admin,
 * who may also open groups they are not a member of.
 */
export function GroupSwitcher() {
  const { session, switchGroup } = useAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const isSuperAdmin = Boolean(session?.isSuperAdmin) && !session?.impersonation;
  const memberGroups = session?.groups.filter((group) => group.isMember) ?? [];
  const allGroupsQuery = useQuery({
    queryKey: adminGroupsQueryKey,
    queryFn: listAdminGroups,
    enabled: isSuperAdmin && Boolean(anchor),
  });

  const active = session?.activeGroup;
  if (!session || !active) {
    return null;
  }

  const otherGroups = isSuperAdmin
    ? (allGroupsQuery.data ?? []).filter((group) => !memberGroups.some((member) => member.id === group.id))
    : [];
  if (memberGroups.length <= 1 && !isSuperAdmin) {
    return null;
  }

  const roleLabel = active.role ?? (session.isSuperAdmin ? "Super Admin" : "");

  return (
    <>
      <SwitchButton
        aria-label="Switch group"
        aria-haspopup="true"
        data-testid="group-switcher"
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <GroupMark>{initial(active.name)}</GroupMark>
        <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 0 }} noWrap>
          {active.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap>
          {roleLabel}
        </Typography>
        <Typography component="span" aria-hidden sx={{ fontSize: "0.7rem", color: "text.secondary" }}>
          ▾
        </Typography>
      </SwitchButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { minWidth: 260, mt: 1 } } }}
      >
        <ListSubheader sx={{ lineHeight: "32px" }}>Your groups</ListSubheader>
        {memberGroups.map((group) => (
          <MenuItem
            key={group.id}
            selected={group.id === active.id}
            onClick={() => {
              setAnchor(null);
              if (group.id !== active.id) {
                void switchGroup(group.id);
              }
            }}
            sx={{ gap: 1.25 }}
          >
            <GroupMark>{initial(group.name)}</GroupMark>
            <Typography variant="body2" sx={{ flexGrow: 1 }} noWrap>
              {group.name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {group.role}
            </Typography>
          </MenuItem>
        ))}
        {otherGroups.length > 0 ? <Divider /> : null}
        {otherGroups.length > 0 ? (
          <ListSubheader sx={{ lineHeight: "32px" }}>Other groups (Super Admin)</ListSubheader>
        ) : null}
        {otherGroups.map((group) => (
          <MenuItem
            key={group.id}
            selected={group.id === active.id}
            onClick={() => {
              setAnchor(null);
              if (group.id !== active.id) {
                void switchGroup(group.id);
              }
            }}
            sx={{ gap: 1.25 }}
          >
            <GroupMark>{initial(group.name)}</GroupMark>
            <Typography variant="body2" sx={{ flexGrow: 1 }} noWrap>
              {group.name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
            </Typography>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
