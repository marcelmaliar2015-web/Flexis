import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  bar: {
    display: "block",
    borderRadius: "6px",
    backgroundImage: `linear-gradient(90deg, ${tokens.colorNeutralBackground3} 0%, ${tokens.colorNeutralBackground1Hover} 50%, ${tokens.colorNeutralBackground3} 100%)`,
    backgroundSize: "200% 100%",
    animationName: "fx-shimmer",
    animationDuration: "1.4s",
    animationIterationCount: "infinite",
    animationTimingFunction: "linear",
  },
  circle: { borderRadius: "50%" },
  row: { display: "flex", alignItems: "center", gap: "14px", padding: "14px 20px" },
  col: { display: "flex", flexDirection: "column", gap: "8px", flex: 1 },
});

export function SkeletonBar({ width, height = 12, circle }: { width: number | string; height?: number; circle?: boolean }) {
  const s = useStyles();
  return <span className={mergeClasses(s.bar, circle && s.circle)} style={{ width, height }} data-fx-loop />;
}

/** Placeholder rows shaped like the Activity timeline. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  const s = useStyles();
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={s.row}>
          <SkeletonBar width={36} height={36} circle />
          <div className={s.col}>
            <SkeletonBar width={`${28 + ((i * 17) % 20)}%`} />
            <SkeletonBar width={`${55 + ((i * 23) % 30)}%`} height={10} />
          </div>
          <SkeletonBar width={44} height={10} />
        </div>
      ))}
    </div>
  );
}
