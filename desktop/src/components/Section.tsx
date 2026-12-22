// Page building blocks: page header, titled card sections and settings rows (ADR 062 page template).
import type { ReactNode } from "react";
import { Caption1, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  section: { display: "flex", flexDirection: "column", gap: "10px" },
  head: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px", padding: "0 2px" },
  headText: { display: "flex", flexDirection: "column", gap: "2px" },
  title: {
    margin: 0,
    fontSize: "15px",
    lineHeight: "22px",
    fontWeight: 650,
    color: tokens.colorNeutralForeground1,
  },
  desc: { color: tokens.colorNeutralForeground3 },
  card: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    overflow: "hidden",
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    minHeight: "64px",
    padding: "12px 20px",
    boxSizing: "border-box",
  },
  item: {
    ":not(:first-child)": { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  },
  icon: {
    width: "36px",
    height: "36px",
    borderRadius: tokens.borderRadiusMedium,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: tokens.colorBrandForeground1,
    backgroundColor: tokens.colorBrandBackground2,
    flexShrink: 0,
    fontSize: "20px",
  },
  text: { display: "flex", flexDirection: "column", gap: "2px", flex: "1 1 auto", minWidth: 0 },
  rowTitle: { fontSize: tokens.fontSizeBase300, lineHeight: "20px", fontWeight: 500, color: tokens.colorNeutralForeground1 },
  rowDesc: { color: tokens.colorNeutralForeground3, fontSize: "12.5px", lineHeight: "18px" },
  control: { flexShrink: 0, display: "flex", alignItems: "center", gap: "8px" },
  below: { padding: "0 20px 18px 70px" },
  belowNoIcon: { padding: "0 20px 18px 20px" },
});

export function Section({
  title,
  description,
  actions,
  children,
  bare,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Children are not wrapped in a card. */
  bare?: boolean;
}) {
  const s = useStyles();
  return (
    <section className={s.section}>
      {(title || actions) && (
        <div className={s.head}>
          <div className={s.headText}>
            {title && <h2 className={s.title}>{title}</h2>}
            {description && <Caption1 className={s.desc}>{description}</Caption1>}
          </div>
          {actions}
        </div>
      )}
      {bare ? children : <div className={s.card}>{children}</div>}
    </section>
  );
}

export function SettingRow({
  icon,
  title,
  description,
  control,
  children,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  control?: ReactNode;
  /** Extra content shown under the row (e.g. a checklist). */
  children?: ReactNode;
  className?: string;
}) {
  const s = useStyles();
  return (
    <div className={mergeClasses(s.item, className)}>
      <div className={s.row}>
        {icon && <span className={s.icon}>{icon}</span>}
        <div className={s.text}>
          <span className={s.rowTitle}>{title}</span>
          {description && <span className={s.rowDesc}>{description}</span>}
        </div>
        {control && <div className={s.control}>{control}</div>}
      </div>
      {children && <div className={mergeClasses(icon ? s.below : s.belowNoIcon)}>{children}</div>}
    </div>
  );
}

const usePageStyles = makeStyles({
  page: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    padding: "28px 36px 40px",
    "@media (max-width: 900px)": { padding: "22px 22px 32px" },
    maxWidth: "920px",
    boxSizing: "border-box",
    width: "100%",
    margin: "0 auto",
  },
  header: { display: "flex", alignItems: "center", gap: "14px", minHeight: "40px", flexWrap: "wrap" },
  headText: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  titleRow: { display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" },
  title: {
    fontSize: "24px",
    lineHeight: "32px",
    fontWeight: 700,
    letterSpacing: "-0.2px",
    margin: 0,
    color: tokens.colorNeutralForeground1,
  },
  subtitle: { color: tokens.colorNeutralForeground2, fontSize: "13px", lineHeight: "18px" },
  grow: { flex: 1 },
  actions: { display: "flex", alignItems: "center", gap: "8px" },
});

export function Page({
  title,
  subtitle,
  titleExtra,
  actions,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  titleExtra?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const s = usePageStyles();
  return (
    <div className={mergeClasses(s.page, "fx-page")}>
      <header className={s.header}>
        <div className={s.headText}>
          <div className={s.titleRow}>
            <h1 className={s.title}>{title}</h1>
            {titleExtra}
          </div>
          {subtitle && <span className={s.subtitle}>{subtitle}</span>}
        </div>
        <span className={s.grow} />
        {actions && <div className={s.actions}>{actions}</div>}
      </header>
      {children}
    </div>
  );
}
