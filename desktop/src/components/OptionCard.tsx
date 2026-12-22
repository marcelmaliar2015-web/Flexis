// A large radio choice with a small visual preview (theme, notification style).
import type { ReactNode } from "react";
import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { CheckmarkCircle20Filled } from "@fluentui/react-icons";

const useStyles = makeStyles({
  group: { display: "grid", gap: "12px" },
  card: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "10px 10px 12px",
    borderRadius: tokens.borderRadiusLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    fontFamily: "inherit",
    textAlign: "left",
    cursor: "pointer",
    transitionProperty: "border-color, box-shadow, transform",
    transitionDuration: "140ms",
    ":hover": { border: `1px solid ${tokens.colorNeutralStroke1}`, transform: "translateY(-1px)" },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "2px" },
  },
  selected: {
    border: `1px solid ${tokens.colorBrandStroke1}`,
    boxShadow: `0 0 0 1px ${tokens.colorBrandStroke1}, 0 8px 20px -12px rgba(79, 70, 229, 0.5)`,
    ":hover": { border: `1px solid ${tokens.colorBrandStroke1}` },
  },
  preview: {
    borderRadius: tokens.borderRadiusMedium,
    overflow: "hidden",
    backgroundColor: tokens.colorNeutralBackground3,
    border: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  text: { display: "flex", flexDirection: "column", gap: "2px", padding: "0 4px", paddingRight: "26px" },
  title: { fontSize: "13.5px", fontWeight: 600 },
  desc: { fontSize: "12px", lineHeight: "17px", color: tokens.colorNeutralForeground3 },
  check: {
    position: "absolute",
    right: "10px",
    bottom: "12px",
    color: tokens.colorBrandForeground1,
    animationName: "fx-pop",
    animationDuration: "200ms",
  },
  ring: {
    position: "absolute",
    right: "12px",
    bottom: "14px",
    width: "14px",
    height: "14px",
    borderRadius: "50%",
    border: `1.5px solid ${tokens.colorNeutralStroke1}`,
  },
});

export interface Option<T extends string> {
  value: T;
  title: string;
  description?: string;
  preview: ReactNode;
}

export function OptionCards<T extends string>({
  label,
  value,
  options,
  onChange,
  columns,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  columns?: number;
}) {
  const s = useStyles();
  return (
    <div
      className={s.group}
      role="radiogroup"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
      onKeyDown={(e) => {
        const i = options.findIndex((o) => o.value === value);
        if (e.key === "ArrowRight" || e.key === "ArrowDown") onChange(options[(i + 1) % options.length].value);
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") onChange(options[(i - 1 + options.length) % options.length].value);
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={mergeClasses(s.card, on && s.selected)}
            onClick={() => onChange(o.value)}
          >
            <div className={s.preview}>{o.preview}</div>
            <div className={s.text}>
              <span className={s.title}>{o.title}</span>
              {o.description && <span className={s.desc}>{o.description}</span>}
            </div>
            {on ? <CheckmarkCircle20Filled className={s.check} /> : <span className={s.ring} />}
          </button>
        );
      })}
    </div>
  );
}
