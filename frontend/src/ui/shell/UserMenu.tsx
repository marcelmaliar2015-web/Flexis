import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import { ChevronsUpDown, Monitor, Moon, Sun } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { cssTransition } from "@/ui/motion";
import type { ColorModePreference } from "@/ui/theme/useColorModePreference";
import type { ShellMenuAction, ShellUser } from "@/ui/shell/types";

export function userInitialsOf(user: ShellUser): string {
  if (user.initials) return user.initials;
  const words = user.name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function UserAvatar({ user, size = 32 }: { user: ShellUser; size?: number }) {
  return (
    <Avatar src={user.avatarUrl} alt="" sx={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {userInitialsOf(user)}
    </Avatar>
  );
}

export type UserMenuProps = {
  user: ShellUser;
  actions?: ShellMenuAction[];
  colorMode?: ColorModePreference;
  onColorModeChange?: (mode: ColorModePreference) => void;
};

type UserMenuPopoverProps = UserMenuProps & {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  placement: "top-bar" | "sidebar";
};

function UserMenuPopover({ user, actions = [], colorMode, onColorModeChange, anchorEl, onClose, placement }: UserMenuPopoverProps) {
  const theme = useTheme();
  return (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={onClose}
      anchorOrigin={placement === "sidebar" ? { vertical: "top", horizontal: "left" } : { vertical: "bottom", horizontal: "right" }}
      transformOrigin={placement === "sidebar" ? { vertical: "bottom", horizontal: "left" } : { vertical: "top", horizontal: "right" }}
      slotProps={{ paper: { sx: { width: 264, mt: placement === "sidebar" ? -0.75 : 0.75 } }, list: { "aria-label": "Account" } }}
    >
      <Box sx={{ display: "flex", gap: "10px", alignItems: "center", px: "10px", pt: "8px", pb: "10px" }}>
        <UserAvatar user={user} size={36} />
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontSize: 14, fontWeight: 650, lineHeight: "18px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name}</Box>
          {user.email ? (
            <Box sx={{ fontSize: 12, color: "text.secondary", lineHeight: "16px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.email}</Box>
          ) : null}
          {user.roleLabel ? (
            <Box
              component="span"
              sx={{
                mt: "5px",
                display: "inline-flex",
                alignItems: "center",
                maxWidth: "100%",
                height: 20,
                px: "7px",
                borderRadius: "6px",
                fontSize: 11,
                fontWeight: 650,
                color: "text.secondary",
                bgcolor: theme.palette.surface.subtle,
                border: `1px solid ${theme.palette.divider}`,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user.roleLabel}
            </Box>
          ) : null}
        </Box>
      </Box>
      {onColorModeChange ? (
        <Box sx={{ px: "10px", pb: "8px" }} onKeyDown={(event) => event.stopPropagation()}>
          <Box sx={{ fontSize: 11, fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary", mb: "6px" }}>Theme</Box>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={colorMode ?? "light"}
            onChange={(_, next: ColorModePreference | null) => next && onColorModeChange(next)}
            aria-label="Theme"
          >
            <ToggleButton value="light" aria-label="Light" sx={{ gap: "6px" }}>
              <Sun size={14} /> Light
            </ToggleButton>
            <ToggleButton value="dark" aria-label="Dark" sx={{ gap: "6px" }}>
              <Moon size={14} /> Dark
            </ToggleButton>
            <ToggleButton value="system" aria-label="System" sx={{ gap: "6px" }}>
              <Monitor size={14} /> Auto
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      ) : null}
      {actions.length > 0 ? <Divider sx={{ my: "4px !important" }} /> : null}
      {actions.flatMap((action) => {
        const Icon = action.icon;
        const item = (
          <MenuItem
            key={action.id}
            onClick={() => {
              onClose();
              action.onSelect();
            }}
            sx={action.tone === "danger" ? { color: theme.palette.error.main, "& .MuiListItemIcon-root": { color: theme.palette.error.main } } : undefined}
          >
            {Icon ? (
              <ListItemIcon>
                <Icon size={16} />
              </ListItemIcon>
            ) : null}
            {action.label}
          </MenuItem>
        );
        return action.dividerBefore ? [<Divider key={`${action.id}-divider`} sx={{ my: "4px !important" }} />, item] : [item];
      })}
    </Menu>
  );
}

/** Top bar avatar button opening the account menu (profile, theme, sign out). */
export function UserMenuButton(props: UserMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title="Account">
        <IconButton
          onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
          aria-label={`Account: ${props.user.name}`}
          aria-haspopup="menu"
          sx={{ p: 0, width: 36, height: 36, borderRadius: "50%", "&:hover": { bgcolor: "transparent" } }}
        >
          <UserAvatar user={props.user} size={32} />
        </IconButton>
      </Tooltip>
      <UserMenuPopover {...props} anchorEl={anchor} onClose={() => setAnchor(null)} placement="top-bar" />
    </>
  );
}

/** Sidebar bottom row: avatar, name, role; opens the same account menu. */
export function UserRow({ collapsed = false, ...props }: UserMenuProps & { collapsed?: boolean }) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const button = (
    <ButtonBase
      onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
      aria-haspopup="menu"
      aria-label={`Account: ${props.user.name}`}
      sx={{
        width: "100%",
        height: 48,
        borderRadius: "10px",
        justifyContent: collapsed ? "center" : "flex-start",
        gap: "10px",
        px: collapsed ? 0 : "8px",
        textAlign: "left",
        transition: cssTransition("instant", "background-color"),
        "&:hover": { bgcolor: theme.palette.surface.subtle },
      }}
    >
      <UserAvatar user={props.user} size={32} />
      {collapsed ? null : (
        <>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: "18px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{props.user.name}</Box>
            {props.user.roleLabel ? (
              <Box sx={{ fontSize: 12, lineHeight: "16px", color: "text.secondary", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{props.user.roleLabel}</Box>
            ) : null}
          </Box>
          <ChevronsUpDown size={15} color={theme.palette.text.secondary} aria-hidden />
        </>
      )}
    </ButtonBase>
  );
  return (
    <>
      {collapsed ? (
        <Tooltip title={props.user.name} placement="right">
          {button}
        </Tooltip>
      ) : (
        button
      )}
      <UserMenuPopover {...props} anchorEl={anchor} onClose={() => setAnchor(null)} placement="sidebar" />
    </>
  );
}
