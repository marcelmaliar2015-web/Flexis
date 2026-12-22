import Box from "@mui/material/Box";
import FormLabel from "@mui/material/FormLabel";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import type { ReactNode } from "react";

/**
 * Form rows (ADR 062 forms). Use <Field> for plain text inputs; use these for any other control
 * (Select, Autocomplete, ToggleButtonGroup, Slider) and for boolean settings with a Switch.
 */

/** Label above any control, helper text below. Pass `htmlFor` when the control has an id. */
export function LabeledControl({ label, helper, htmlFor, action, children }: { label: ReactNode; helper?: ReactNode; htmlFor?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gap: "6px", alignContent: "start", minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
        <FormLabel htmlFor={htmlFor}>{label}</FormLabel>
        {action}
      </Box>
      {children}
      {helper ? <Box sx={{ fontSize: 12.5, lineHeight: "16px", color: "text.secondary" }}>{helper}</Box> : null}
    </Box>
  );
}

/**
 * Setting row: title + description on the left, control (Switch, button, chip) on the right.
 * Rows stack with a hairline between them when wrapped in <SettingRows>.
 */
export function SettingRow({ title, description, control, children }: { title: ReactNode; description?: ReactNode; control?: ReactNode; children?: ReactNode }) {
  return (
    <Box sx={{ py: "14px", display: "grid", gap: children ? 1.5 : 0 }}>
      <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 3, flexWrap: { xs: "wrap", sm: "nowrap" } }}>
        <Box sx={{ minWidth: 0, flex: "1 1 260px" }}>
          <Typography component="div" sx={{ fontSize: 14, fontWeight: 600, lineHeight: "20px", color: "text.primary" }}>
            {title}
          </Typography>
          {description ? (
            <Typography component="div" sx={{ fontSize: 13, lineHeight: "18px", color: "text.secondary", mt: "2px", maxWidth: 620 }}>
              {description}
            </Typography>
          ) : null}
        </Box>
        {control ? <Box sx={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 1 }}>{control}</Box> : null}
      </Box>
      {children}
    </Box>
  );
}

/** Vertical list of SettingRows separated by 1px dividers (no outer padding). */
export function SettingRows({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <Box sx={{ "& > *:first-of-type": { pt: 0 }, "& > *:last-of-type": { pb: 0 }, "& > * + *": { borderTop: `1px solid ${theme.palette.divider}` } }}>
      {children}
    </Box>
  );
}

/** Responsive form grid: one column on narrow screens, `columns` from md up. */
export function FormGrid({ columns = 2, children }: { columns?: 1 | 2 | 3; children: ReactNode }) {
  return <Box sx={{ display: "grid", gap: 2.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: `repeat(${columns}, minmax(0, 1fr))` } }}>{children}</Box>;
}
