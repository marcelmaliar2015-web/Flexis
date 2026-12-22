import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import TableCell, { type TableCellProps } from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { reducedMotionQuery } from "@/ui/motion";

/**
 * DataTable conventions (ADR 062). Use MUI Table inside <DataTableFrame>; set TableCell align explicitly.
 * Sticky header on surface.subtle, 44 px rows, hover highlight, first column bold (<PrimaryCell>),
 * numbers right-aligned + tabular (<NumericCell>), status as StatusChip, row actions in <RowActionsMenu>.
 */

const newRowFlash = keyframes`
  from { background-color: var(--row-flash); }
  to { background-color: transparent; }
`;

/** Bordered table container (12 px radius) with sticky header and optional max height for scrolling. */
export function DataTableFrame({ children, maxHeight, footer }: { children: ReactNode; maxHeight?: number | string; footer?: ReactNode }) {
  const theme = useTheme();
  return (
    <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", bgcolor: "background.paper", overflow: "hidden" }}>
      <Box
        sx={{
          overflow: "auto",
          maxHeight,
          "& .MuiTableHead-root .MuiTableCell-head": { position: "sticky", top: 0, zIndex: 1 },
          "& .MuiTableRow-root.row-new > td": {
            "--row-flash": alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.22 : 0.12),
            animation: `${newRowFlash} 1.5s ease-out 1`,
            [reducedMotionQuery]: { animation: "none" },
          },
        }}
      >
        {children}
      </Box>
      {footer ? <Box sx={{ borderTop: `1px solid ${theme.palette.divider}` }}>{footer}</Box> : null}
    </Box>
  );
}

/** First column: bold, truncated. */
export function PrimaryCell({ children, secondary, ...rest }: TableCellProps & { secondary?: ReactNode }) {
  return (
    <TableCell align="left" {...rest}>
      <Box sx={{ fontWeight: 600, color: "text.primary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{children}</Box>
      {secondary ? <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{secondary}</Box> : null}
    </TableCell>
  );
}

/** Right-aligned tabular number. */
export function NumericCell({ children, ...rest }: TableCellProps) {
  return (
    <TableCell align="right" {...rest} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", ...(rest.sx as object) }}>
      {children}
    </TableCell>
  );
}

export type RowAction = { id: string; label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; disabled?: boolean };

/** Trailing kebab menu for row actions. */
export function RowActionsMenu({ actions, label = "Row actions" }: { actions: RowAction[]; label?: string }) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <IconButton size="small" aria-label={label} aria-haspopup="menu" onClick={(event) => { event.stopPropagation(); setAnchor(event.currentTarget); }}>
        <Ellipsis size={16} />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <MenuItem
              key={action.id}
              disabled={action.disabled}
              onClick={() => { setAnchor(null); action.onSelect(); }}
              sx={action.danger ? { color: theme.palette.error.main, "& .MuiListItemIcon-root": { color: theme.palette.error.main } } : undefined}
            >
              {Icon ? <ListItemIcon><Icon size={15} /></ListItemIcon> : null}
              {action.label}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

/** Empty state inside the table frame. */
export function TableEmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <TableRow>
      <TableCell align="center" colSpan={colSpan} sx={{ height: "auto", borderBottom: 0 }}>
        {children}
      </TableCell>
    </TableRow>
  );
}

/** "Showing 25 of 312 · Load more" footer. */
export function LoadMoreFooter({ shown, total, onLoadMore, loading }: { shown: number; total: number; onLoadMore?: () => void; loading?: boolean }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, px: 2, py: 1.25 }}>
      <Box sx={{ fontSize: 13, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
        Showing {shown.toLocaleString()} of {total.toLocaleString()}
      </Box>
      {onLoadMore && shown < total ? (
        <Button variant="outlined" size="small" onClick={onLoadMore} loading={loading}>
          Load more
        </Button>
      ) : null}
    </Box>
  );
}
