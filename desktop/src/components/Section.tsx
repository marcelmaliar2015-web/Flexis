// Windows 11 Settings-style building blocks: a titled group of rows in a card.
import type { ReactNode } from "react";
import { Body1, Caption1, Subtitle2, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  section: { display: "flex", flexDirection: "column", gap: "8px" },
  title: { padding: "0 2px", color: tokens.colorNeutralForeground1 },
  card: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2,
    overflow: "hidden",
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    minHeight: "64px",
    padding: "12px 20px",
    boxSizing: "border-box",
  },
  item: {
    ":not(:first-child)": { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  },
  icon: {
    width: "20px",
    display: "flex",
    justifyContent: "center",
    color: tokens.colorNeutralForeground2,
    flexShrink: 0,
    fontSize: "20px",
  },
  text: { display: "flex", flexDirection: "column", gap: "2px", flex: "1 1 auto", minWidth: 0 },
  desc: { color: tokens.colorNeutralForeground3 },
  control: { flexShrink: 0, display: "flex", alignItems: "center", gap: "8px" },
  below: { padding: "0 20px 16px 56px" },
  belowNoIcon: { padding: "0 20px 16px 20px" },
});

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <section className={s.section}>
      {title && (
        <Subtitle2 as="h2" className={s.title}>
          {title}
        </Subtitle2>
      )}
      <div className={s.card}>{children}</div>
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
          <Body1>{title}</Body1>
          {description && <Caption1 className={s.desc}>{description}</Caption1>}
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
    padding: "28px 36px 36px",
    "@media (max-width: 880px)": { padding: "24px 24px 32px" },
    maxWidth: "880px",
    boxSizing: "border-box",
    width: "100%",
    margin: "0 auto",
  },
  header: { display: "flex", alignItems: "center", gap: "12px", minHeight: "36px", flexWrap: "wrap" },
  title: {
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontWeight: tokens.fontWeightSemibold,
    margin: 0,
  },
  grow: { flex: 1 },
});

export function Page({ title, titleExtra, actions, children }: { title: string; titleExtra?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const s = usePageStyles();
  return (
    <div className={s.page}>
      <div className={s.header}>
        <h1 className={s.title}>{title}</h1>
        {titleExtra}
        <span className={s.grow} />
        {actions}
      </div>
      {children}
    </div>
  );
}
