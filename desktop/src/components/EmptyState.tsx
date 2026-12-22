import type { ReactNode } from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { brandSurface } from "../theme/theme";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "48px 24px 52px",
  },
  art: {
    position: "relative",
    width: "84px",
    height: "84px",
    borderRadius: "24px",
    backgroundImage: brandSurface,
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "40px",
    marginBottom: "14px",
    boxShadow: "0 18px 36px -14px rgba(49, 46, 129, 0.6)",
    animationName: "fx-float",
    animationDuration: "5s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  title: { fontSize: "16px", lineHeight: "24px", fontWeight: 650, color: tokens.colorNeutralForeground1 },
  text: { maxWidth: "400px", color: tokens.colorNeutralForeground2, fontSize: "13px", lineHeight: "20px" },
  actions: { marginTop: "14px", display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center" },
});

export function EmptyState({ icon, title, children, actions }: { icon: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  const s = useStyles();
  return (
    <div className={s.root}>
      <div className={s.art} data-fx-loop>
        {icon}
      </div>
      <div className={s.title}>{title}</div>
      {children && <div className={s.text}>{children}</div>}
      {actions && <div className={s.actions}>{actions}</div>}
    </div>
  );
}
