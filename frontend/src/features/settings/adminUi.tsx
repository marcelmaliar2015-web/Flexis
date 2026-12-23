import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import type { ReactNode } from "react";
import { statusColors, type StatusTone } from "@/ui/status";
import type { AccessLevel, GroupRole } from "@/shared/types/groups";

/** Shared bits for Members / Administration / client settings (ADR 062 visuals). */

export const roleTones: Record<GroupRole, StatusTone> = { Admin: "indigo", User: "sky", Viewer: "gray", Custom: "amber" };
export const accessTones: Record<AccessLevel, StatusTone> = { Hidden: "gray", View: "sky", Edit: "green" };

/** Selected-state colors for a Hidden / View / Edit toggle button, from the shared status palette. */
export function useAccessToggleSx() {
  const theme = useTheme();
  return (level: AccessLevel) => {
    const colors = statusColors(accessTones[level], theme.palette.mode);
    return {
      minWidth: 64,
      "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: colors.bg, color: colors.fg, boxShadow: `inset 0 0 0 1px ${colors.border}` },
      "&.Mui-selected.Mui-disabled": { opacity: 0.6, color: colors.fg },
    };
  };
}

/** Avatar + name + secondary line, for the first column of people tables. */
export function PersonCell({ initials, name, secondary, badge }: { initials: string; name: ReactNode; secondary?: ReactNode; badge?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}>
      <Avatar sx={{ width: 32, height: 32, fontSize: 12 }}>{initials}</Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
          <Typography component="span" sx={{ fontSize: 13.5, fontWeight: 600, color: "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {name}
          </Typography>
          {badge}
        </Box>
        {secondary ? (
          <Typography component="div" sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {secondary}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}

/** Small muted text for secondary table cells. */
export function MutedText({ children }: { children: ReactNode }) {
  return (
    <Typography component="span" sx={{ fontSize: 12.5, color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      {children}
    </Typography>
  );
}

/** Dialog title with an optional one-line description under it. */
export function DialogHeading({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <DialogTitle>
      {title}
      {description ? (
        <Typography component="div" variant="body2" sx={{ color: "text.secondary", fontWeight: 400, mt: 0.5 }}>
          {description}
        </Typography>
      ) : null}
    </DialogTitle>
  );
}

type ConfirmDialogProps = {
  title: ReactNode;
  children: ReactNode;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Destructive (red) by default. */
  tone?: "danger" | "primary";
  confirmDisabled?: boolean;
};

/** Confirm dialog: title, plain-language consequence, Cancel + verb-labelled confirm on the right. */
export function ConfirmDialog({ title, children, confirmLabel, pending = false, onConfirm, onClose, tone = "danger", confirmDisabled }: ConfirmDialogProps) {
  return (
    <Dialog open onClose={() => !pending && onClose()} fullWidth maxWidth="xs">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography component="div" variant="body2" sx={{ color: "text.secondary" }}>
          {children}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant="text" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button color={tone === "danger" ? "error" : "primary"} loading={pending} disabled={pending || confirmDisabled} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
