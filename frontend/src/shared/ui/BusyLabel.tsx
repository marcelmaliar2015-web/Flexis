import CircularProgress from "@mui/material/CircularProgress";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";

const BusyLabelRoot = styled("span")(({ theme }) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: theme.spacing(1),
}));

type BusyLabelProps = {
  label: ReactNode;
  busy: boolean;
  busyTitle: string;
};

export function BusyLabel({ label, busy, busyTitle }: BusyLabelProps) {
  return (
    <BusyLabelRoot>
      {label}
      {busy ? (
        <span title={busyTitle} style={{ display: "inline-flex" }}>
          <CircularProgress size={14} thickness={5} aria-label={busyTitle} />
        </span>
      ) : null}
    </BusyLabelRoot>
  );
}
