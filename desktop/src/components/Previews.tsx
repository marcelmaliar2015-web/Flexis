// Tiny illustrations for the theme and notification-style choices.
import { makeStyles } from "@fluentui/react-components";
import { BrandMark } from "./BrandMark";

const useStyles = makeStyles({
  stage: { height: "84px", position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "flex-end", padding: "10px", boxSizing: "border-box" },
  win: { position: "absolute", inset: "10px 10px 0 10px", borderRadius: "6px 6px 0 0", display: "flex", overflow: "hidden" },
  side: { width: "30%", padding: "8px 6px", display: "flex", flexDirection: "column", gap: "5px", boxSizing: "border-box" },
  body: { flex: 1, padding: "8px", display: "flex", flexDirection: "column", gap: "6px", boxSizing: "border-box" },
  line: { height: "5px", borderRadius: "3px" },
  toast: {
    position: "relative",
    width: "78%",
    display: "flex",
    gap: "7px",
    alignItems: "center",
    padding: "7px 8px",
    borderRadius: "8px",
    boxSizing: "border-box",
    boxShadow: "0 6px 14px -6px rgba(15,18,34,.35)",
    overflow: "hidden",
  },
  circle: { width: "18px", height: "18px", borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" },
  lines: { flex: 1, display: "flex", flexDirection: "column", gap: "4px" },
  bar: { position: "absolute", left: 0, bottom: 0, height: "2px", width: "62%", backgroundImage: "linear-gradient(90deg,#4f46e5,#7c3aed)" },
  winToast: { width: "78%", display: "flex", flexDirection: "column", gap: "5px", padding: "7px 8px", borderRadius: "4px", boxSizing: "border-box", boxShadow: "0 4px 10px -4px rgba(0,0,0,.4)" },
  winHead: { display: "flex", alignItems: "center", gap: "4px" },
  sq: { width: "7px", height: "7px", borderRadius: "2px" },
});

const L = { bg: "#f6f7fb", paper: "#ffffff", line: "#e2e5ef", ink: "#c3c7d8", brand: "#4f46e5" };
const D = { bg: "#0b0d17", paper: "#12142a", line: "#262a48", ink: "#3b4067", brand: "#818cf8" };

function MiniWindow({ c, half }: { c: typeof L; half?: "left" | "right" }) {
  const s = useStyles();
  return (
    <div
      className={s.win}
      style={{
        backgroundColor: c.bg,
        clipPath: half === "left" ? "polygon(0 0, 50% 0, 50% 100%, 0 100%)" : half === "right" ? "polygon(50% 0, 100% 0, 100% 100%, 50% 100%)" : undefined,
      }}
    >
      <div className={s.side} style={{ backgroundColor: c.paper }}>
        <div className={s.line} style={{ backgroundColor: c.brand, width: "70%" }} />
        <div className={s.line} style={{ backgroundColor: c.line }} />
        <div className={s.line} style={{ backgroundColor: c.line, width: "80%" }} />
      </div>
      <div className={s.body}>
        <div className={s.line} style={{ backgroundColor: c.ink, width: "45%" }} />
        <div style={{ flex: 1, borderRadius: 4, backgroundColor: c.paper, border: `1px solid ${c.line}` }} />
      </div>
    </div>
  );
}

export function ThemePreview({ mode }: { mode: "system" | "light" | "dark" }) {
  const s = useStyles();
  return (
    <div className={s.stage}>
      {mode === "system" ? (
        <>
          <MiniWindow c={L} half="left" />
          <MiniWindow c={D} half="right" />
        </>
      ) : (
        <MiniWindow c={mode === "dark" ? D : L} />
      )}
    </div>
  );
}

export function PopupStylePreview({ dark }: { dark: boolean }) {
  const s = useStyles();
  const c = dark ? D : L;
  return (
    <div className={s.stage} style={{ background: "linear-gradient(135deg, #a5b4fc33, #38bdf833)" }}>
      <div className={s.toast} style={{ backgroundColor: c.paper, border: `1px solid ${c.line}` }}>
        <span className={s.circle} style={{ backgroundColor: dark ? "rgba(167,139,250,.2)" : "#ede9fe" }}>
          <BrandMark size={11} />
        </span>
        <span className={s.lines}>
          <span className={s.line} style={{ backgroundColor: dark ? "#c4b5fd" : "#7c3aed", width: "40%" }} />
          <span className={s.line} style={{ backgroundColor: c.ink, width: "85%" }} />
          <span className={s.line} style={{ backgroundColor: c.line, width: "65%" }} />
        </span>
        <span className={s.bar} />
      </div>
    </div>
  );
}

export function WindowsStylePreview({ dark }: { dark: boolean }) {
  const s = useStyles();
  const bg = dark ? "#2b2b2b" : "#f3f3f3";
  const ink = dark ? "#5a5a5a" : "#c8c8c8";
  return (
    <div className={s.stage} style={{ background: dark ? "#1b1b1b" : "#e6e6e6" }}>
      <div className={s.winToast} style={{ backgroundColor: bg }}>
        <span className={s.winHead}>
          <span className={s.sq} style={{ backgroundColor: "#4f46e5" }} />
          <span className={s.line} style={{ backgroundColor: ink, width: "30%" }} />
        </span>
        <span className={s.line} style={{ backgroundColor: dark ? "#8a8a8a" : "#9a9a9a", width: "70%" }} />
        <span className={s.line} style={{ backgroundColor: ink, width: "88%" }} />
      </div>
    </div>
  );
}
