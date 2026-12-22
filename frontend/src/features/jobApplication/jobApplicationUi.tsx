/**
 * Small building blocks shared by the Job Application feature (ADR 062 page template).
 * Dialog heading, destructive confirm dialog, inline notice and key/value rows, so every
 * dialog and panel in this feature looks the same.
 */
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { TriangleAlert, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Dialog title row: optional icon well, title, one-line description and a close button. */
export function DialogHeading({
  title,
  description,
  icon: Icon,
  tone = "primary",
  onClose,
  closeDisabled,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  tone?: "primary" | "error" | "warning";
  onClose?: () => void;
  closeDisabled?: boolean;
}) {
  const theme = useTheme();
  const color = theme.palette[tone].main;
  return (
    <DialogTitle component="div" sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, pr: onClose ? 1.5 : 3, pb: description ? 1.5 : 1 }}>
      {Icon ? (
        <Box sx={{ width: 36, height: 36, borderRadius: "10px", display: "grid", placeItems: "center", flexShrink: 0, color, bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.16 : 0.1) }}>
          <Icon size={18} />
        </Box>
      ) : null}
      <Box sx={{ flex: 1, minWidth: 0, pt: Icon ? "5px" : 0 }}>
        <Typography component="h2" sx={{ fontSize: 18, lineHeight: "26px", fontWeight: 680, m: 0 }}>
          {title}
        </Typography>
        {description ? (
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5, fontWeight: 400 }}>
            {description}
          </Typography>
        ) : null}
      </Box>
      {onClose ? (
        <IconButton size="small" aria-label="Close" onClick={onClose} disabled={closeDisabled} sx={{ mt: "2px" }}>
          <X size={18} />
        </IconButton>
      ) : null}
    </DialogTitle>
  );
}

type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  /** Extra content (errors, details) under the description. */
  children?: ReactNode;
  /** Verb on the confirm button, e.g. "Delete profile". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  pending?: boolean;
  /** Red confirm button and warning icon (default true). */
  destructive?: boolean;
  confirmDisabled?: boolean;
  icon?: LucideIcon;
};

/** Confirm dialog: title + description, actions right, destructive button red and labeled with the verb. */
export function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
  pending = false,
  destructive = true,
  confirmDisabled,
  icon,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={() => !pending && onClose()} fullWidth maxWidth="xs">
      <DialogHeading title={title} description={description} icon={icon ?? (destructive ? TriangleAlert : undefined)} tone={destructive ? "error" : "primary"} />
      {children ? <DialogContent sx={{ pt: "4px !important" }}>{children}</DialogContent> : null}
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button color={destructive ? "error" : "primary"} onClick={onConfirm} loading={pending} disabled={confirmDisabled}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Label / value pairs in a responsive grid (detail panels, dialogs). */
export function DetailList({ items, columns = 2 }: { items: { label: ReactNode; value: ReactNode; full?: boolean }[]; columns?: 1 | 2 | 3 }) {
  return (
    <Box component="dl" sx={{ m: 0, display: "grid", gap: "14px 24px", gridTemplateColumns: { xs: "1fr", sm: `repeat(${columns}, minmax(0, 1fr))` } }}>
      {items.map((item, index) => (
        <Box key={index} sx={{ minWidth: 0, gridColumn: item.full ? "1 / -1" : undefined }}>
          <Box component="dt" sx={{ fontSize: 12, fontWeight: 550, color: "text.secondary", mb: "2px" }}>
            {item.label}
          </Box>
          <Box component="dd" sx={{ m: 0, fontSize: 14, color: "text.primary", overflowWrap: "anywhere" }}>
            {item.value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** Toolbar row above a table or list: filters left, actions right; wraps cleanly on phones. */
export function Toolbar({ children, actions }: { children?: ReactNode; actions?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", flex: "1 1 auto", minWidth: 0 }}>{children}</Box>
      {actions ? <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>{actions}</Box> : null}
    </Box>
  );
}

/** Small uppercase label used above groups of fields inside a card. */
export function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <Typography variant="overline" component="div" sx={{ color: "text.secondary", lineHeight: "16px", mb: 1 }}>
      {children}
    </Typography>
  );
}
