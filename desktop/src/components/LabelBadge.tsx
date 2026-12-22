import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { LabelIcon, labelDisplayName, useLabelColor } from "../lib/labels";

const useStyles = makeStyles({
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "22px",
    padding: "0 9px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
    whiteSpace: "nowrap",
  },
  dot: { width: "7px", height: "7px", borderRadius: "50%", flexShrink: 0 },
  kind: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "50%",
    flexShrink: 0,
  },
  ring: { boxShadow: `0 0 0 3px ${tokens.colorNeutralBackground1}` },
});

export function LabelBadge({ slug, name }: { slug: string; name?: string | null }) {
  const s = useStyles();
  const c = useLabelColor(slug);
  return (
    <span className={s.badge} style={{ backgroundColor: c.bg, color: c.fg }}>
      <span className={s.dot} style={{ backgroundColor: c.solid }} />
      {labelDisplayName(slug, name)}
    </span>
  );
}

export function LabelDot({ slug }: { slug: string }) {
  const s = useStyles();
  return <span className={s.dot} style={{ backgroundColor: useLabelColor(slug).solid }} />;
}

/** The label's icon in a tinted circle (Activity timeline, popups, settings). */
export function KindIcon({ slug, size = 36, ring }: { slug: string; size?: number; ring?: boolean }) {
  const s = useStyles();
  const c = useLabelColor(slug);
  return (
    <span
      className={mergeClasses(s.kind, ring && s.ring)}
      style={{ width: size, height: size, backgroundColor: c.bg, color: c.fg, fontSize: Math.round(size * 0.55) }}
      aria-hidden="true"
    >
      <LabelIcon slug={slug} />
    </span>
  );
}
