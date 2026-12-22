import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { useTheme } from "@mui/material/styles";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { keyframes } from "@mui/material/styles";
import { crossFadeVariants, reducedMotionQuery, transition, useMotionSafe } from "@/ui/motion";
import { statusColors } from "@/ui/status";

const busyPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: .45; transform: scale(.8); }
`;

export type PageTab<T extends string = string> = {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
  /** Count color: "attention" uses the amber status tone (e.g. items that need action). */
  countTone?: "default" | "attention";
  /** Small pulsing dot after the label while work runs in that tab. */
  busy?: boolean;
  /** Accessible label/tooltip for the busy dot. */
  busyLabel?: string;
};

type PageTabsProps<T extends string> = {
  tabs: PageTab<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label"?: string;
};

/** 44 px underline tabs with counts; scrollable on narrow screens. Indicator slides (base). */
export function PageTabs<T extends string>({ tabs, value, onChange, ...rest }: PageTabsProps<T>) {
  const theme = useTheme();
  return (
    <Tabs
      value={value}
      onChange={(_, next: T) => onChange(next)}
      variant="scrollable"
      scrollButtons="auto"
      allowScrollButtonsMobile
      aria-label={rest["aria-label"] ?? "Sections"}
      sx={{ mb: 3 }}
    >
      {tabs.map((tab) => (
        <Tab
          key={tab.value}
          value={tab.value}
          disabled={tab.disabled}
          id={`tab-${tab.value}`}
          aria-controls={`tabpanel-${tab.value}`}
          label={
            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              {tab.icon}
              {tab.label}
              {typeof tab.count === "number" ? (
                <Box
                  component="span"
                  sx={{
                    minWidth: 20,
                    height: 18,
                    px: "6px",
                    borderRadius: 99,
                    display: "inline-grid",
                    placeItems: "center",
                    fontSize: 11,
                    fontWeight: 650,
                    fontVariantNumeric: "tabular-nums",
                    color: tab.countTone === "attention" ? statusColors("amber", theme.palette.mode).fg : tab.value === value ? "primary.main" : "text.secondary",
                    bgcolor: tab.countTone === "attention" ? statusColors("amber", theme.palette.mode).bg : tab.value === value ? `${theme.palette.primary.main}1f` : theme.palette.surface.subtle,
                    transition: "background-color 140ms, color 140ms",
                  }}
                >
                  {tab.count}
                </Box>
              ) : null}
              {tab.busy ? (
                <Box
                  component="span"
                  role="status"
                  aria-label={tab.busyLabel ?? "In progress"}
                  title={tab.busyLabel}
                  sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "primary.main", animation: `${busyPulse} 1.6s ease-in-out infinite`, [reducedMotionQuery]: { animation: "none" } }}
                />
              ) : null}
            </Box>
          }
        />
      ))}
    </Tabs>
  );
}

/** Tab content: cross-fades (fast) and animates height instead of jumping. */
export function TabPanels({ value, children }: { value: string; children: ReactNode }) {
  const { pick, reduced } = useMotionSafe();
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  // Clip only while the height animates, so sticky headers inside the panel keep working.
  const [clipping, setClipping] = useState(false);

  useEffect(() => {
    const element = inner.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div
      animate={{ height }}
      transition={reduced ? { duration: 0 } : transition.base}
      onAnimationStart={() => setClipping(true)}
      onAnimationComplete={() => setClipping(false)}
      style={{ overflow: clipping ? "hidden" : "visible", margin: -4, padding: 4, boxSizing: "content-box" }}
    >
      <div ref={inner}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={value} role="tabpanel" id={`tabpanel-${value}`} aria-labelledby={`tab-${value}`} variants={pick(crossFadeVariants)} initial="initial" animate="enter" exit="exit">
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
