import { makeStyles, tokens } from "@fluentui/react-components";
import { labelColor, labelDisplayName } from "../lib/labels";

const useStyles = makeStyles({
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "22px",
    padding: "0 8px",
    borderRadius: tokens.borderRadiusMedium,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    lineHeight: tokens.lineHeightBase200,
    whiteSpace: "nowrap",
    border: "1px solid transparent",
  },
  dot: {
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    flexShrink: 0,
  },
});

export function LabelBadge({ slug, name }: { slug: string; name?: string | null }) {
  const s = useStyles();
  const c = labelColor(slug);
  return (
    <span className={s.badge} style={{ backgroundColor: c.bg, color: c.fg }}>
      <span className={s.dot} style={{ backgroundColor: c.border }} />
      {labelDisplayName(slug, name)}
    </span>
  );
}

export function LabelDot({ slug }: { slug: string }) {
  const s = useStyles();
  return <span className={s.dot} style={{ backgroundColor: labelColor(slug).border }} />;
}
