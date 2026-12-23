import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Maximize2, Minimize2, Search, Sparkles, SquarePen, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { transition, useMotionSafe } from "@/ui/motion";
import { AskTab } from "@/features/assistant/AskTab";
import { Kbd } from "@/features/assistant/Kbd";
import { SearchTab } from "@/features/assistant/SearchTab";
import { modKey } from "@/features/assistant/format";
import {
  closeAssistant,
  getAssistantState,
  newChat,
  openAssistant,
  setAssistantExpanded,
  setAssistantTab,
  useAssistantState,
  type AssistantTab,
} from "@/features/assistant/store";
import { useAssistantTokens } from "@/features/assistant/theme";
import { useFabDrag, useRightPanelShift, type FabPlacement } from "@/features/assistant/fabPlacement";

const SURFACE_ID = "flexis-assistant-surface";
const EDGE = 24;
const PANEL_WIDTH = 440;
const WIDE_WIDTH = 720;
const HEADER_HEIGHT = 108;
const FAB_SIZE = 56;

let entered = false;

type AssistantLauncherProps = {
  /** Extra bottom offset, e.g. while a sticky save bar is visible. */
  bottomOffset?: number;
};

/**
 * The floating assistant (ADR 062): a gradient button bottom-right that morphs into the Search | Ask AI panel.
 * Mount once in the authenticated layout. Ctrl/⌘+K opens Search, Ctrl/⌘+J opens Ask AI, Esc closes.
 */
export function AssistantLauncher({ bottomOffset = 0 }: AssistantLauncherProps) {
  const open = useAssistantState((state) => state.open);
  const returnFocus = useRef<HTMLElement | null>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  // Shared by the button and the panel: the panel opens on the side the button was moved to.
  const fab = useFabDrag(FAB_SIZE, EDGE);

  useAssistantShortcuts();

  useEffect(() => {
    if (open && !wasOpen.current) {
      const active = document.activeElement;
      returnFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    if (!open && wasOpen.current) {
      const target = returnFocus.current;
      window.requestAnimationFrame(() => {
        if (target && document.contains(target)) {
          target.focus();
        } else {
          fabRef.current?.focus();
        }
      });
    }
    wasOpen.current = open;
  }, [open]);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <Box className="flexis-assistant-root" sx={{ "@media print": { display: "none" } }}>
      <LayoutGroup id="flexis-assistant">
        <AnimatePresence initial={false}>
          {open ? (
            <AssistantPanel key="panel" bottomOffset={bottomOffset} side={fab.placement.side} />
          ) : (
            <AssistantFab key="fab" ref={fabRef} bottomOffset={bottomOffset} drag={fab} />
          )}
        </AnimatePresence>
      </LayoutGroup>
    </Box>,
    document.body,
  );
}

function AssistantFab({
  bottomOffset,
  ref,
  drag,
}: {
  bottomOffset: number;
  ref: React.Ref<HTMLButtonElement>;
  drag: ReturnType<typeof useFabDrag>;
}) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const { placement, drag: dragging } = drag;
  const bottom = placement.bottom + bottomOffset;
  // Step aside (smoothly) for a right-side drawer or reading pane instead of covering its buttons.
  const shift = useRightPanelShift(placement.side === "right" && !dragging, bottom, FAB_SIZE, EDGE);
  const first = !entered;
  useEffect(() => {
    entered = true;
  }, []);

  return (
    <Tooltip
      title={
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          Search & Ask AI
          <Kbd onBrand>{modKey}</Kbd>
          <Kbd onBrand>K</Kbd>
          <Box component="span" sx={{ opacity: 0.7 }}>· drag to move</Box>
        </Box>
      }
      placement={placement.side === "right" ? "left" : "right"}
      enterDelay={400}
      open={dragging ? false : undefined}
    >
      <motion.button
        ref={ref}
        type="button"
        layoutId={SURFACE_ID}
        aria-label="Open Flexis Assistant (search and Ask AI)"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => {
          if (!drag.consumeDragClick()) openAssistant("search");
        }}
        {...drag.handlers}
        layout={dragging ? false : "position"}
        initial={first ? (reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }) : false}
        animate={{
          opacity: 1,
          scale: dragging ? 1.06 : 1,
          x: placement.side === "right" && !dragging ? -shift : 0,
          transition: first ? { ...transition.emphasized, delay: 0.4 } : transition.emphasized,
        }}
        whileHover={reduced || dragging ? undefined : { y: -2 }}
        whileTap={reduced || dragging ? undefined : { scale: 0.96 }}
        transition={transition.emphasized}
        style={{
          position: "fixed",
          ...(dragging
            ? { left: dragging.x, top: dragging.y }
            : placement.side === "right"
              ? { right: EDGE, bottom }
              : { left: EDGE, bottom }),
          zIndex: 1300,
          width: FAB_SIZE,
          height: FAB_SIZE,
          borderRadius: 28,
          border: "none",
          padding: 0,
          touchAction: "none",
          userSelect: "none",
          cursor: dragging ? "grabbing" : "pointer",
          color: "#fff",
          background: t.brandSurface,
          display: "grid",
          placeItems: "center",
        }}
      >
        <Box
          component="span"
          sx={{
            position: "absolute",
            inset: 0,
            borderRadius: "28px",
            boxShadow: "0 10px 24px -8px rgba(49, 46, 129, 0.65), inset 0 1px 0 rgba(255,255,255,0.18)",
            transition: "box-shadow 200ms cubic-bezier(.2,.8,.2,1)",
            "button:hover > &": { boxShadow: "0 14px 32px -8px rgba(76, 29, 149, 0.75), 0 0 0 6px rgba(139, 92, 246, 0.16), inset 0 1px 0 rgba(255,255,255,0.22)" },
            "button:focus-visible > &": { boxShadow: `0 0 0 3px ${t.paper}, 0 0 0 5px ${t.primary}` },
          }}
        />
        <SparkleSearchIcon />
      </motion.button>
    </Tooltip>
  );
}

function SparkleSearchIcon() {
  return (
    <Box component="span" aria-hidden sx={{ position: "relative", width: 24, height: 24, display: "inline-flex" }}>
      <Search size={22} strokeWidth={2.2} />
      <Box component="span" sx={{ position: "absolute", top: -5, right: -6, display: "inline-flex", color: "#c4b5fd" }}>
        <Sparkles size={12} strokeWidth={2.4} fill="currentColor" />
      </Box>
    </Box>
  );
}

function AssistantPanel({ bottomOffset, side }: { bottomOffset: number; side: FabPlacement["side"] }) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const tab = useAssistantState((state) => state.tab);
  const expanded = useAssistantState((state) => state.expanded);
  const hasChat = useAssistantState((state) => state.chat.messages.length > 0);
  const narrow = useMediaQuery("(max-width: 599.95px)");
  const previousTab = useRef<AssistantTab>(tab);
  const direction = tab === previousTab.current ? 0 : tab === "ask" ? 1 : -1;
  useEffect(() => {
    previousTab.current = tab;
  }, [tab]);

  const width = narrow ? "100vw" : expanded ? WIDE_WIDTH : PANEL_WIDTH;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector(".MuiPopover-root, .MuiMenu-root")) {
      event.stopPropagation();
      closeAssistant();
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-labelledby="flexis-assistant-title"
      onKeyDown={onKeyDown}
      initial={false}
      animate={{ width, transition: reduced ? transition.reduced : transition.emphasized }}
      style={{
        position: "fixed",
        ...(narrow ? { right: 0 } : side === "right" ? { right: EDGE } : { left: EDGE }),
        bottom: narrow ? 0 : EDGE + bottomOffset,
        top: narrow ? 0 : undefined,
        height: narrow ? "100dvh" : `min(720px, calc(100vh - ${96 + bottomOffset}px))`,
        maxWidth: narrow ? "100vw" : `calc(100vw - ${EDGE * 2}px)`,
        zIndex: 1300,
      }}
    >
      {/* The surface is the shared element: the round button grows into it from the bottom-right corner. */}
      <motion.div
        layoutId={SURFACE_ID}
        transition={reduced ? transition.reduced : transition.emphasized}
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: narrow ? 0 : 16,
          backgroundColor: t.paper,
          backgroundImage: t.brandSurface,
          backgroundSize: `100% ${HEADER_HEIGHT}px`,
          backgroundRepeat: "no-repeat",
          boxShadow: `${t.panelShadow}, 0 0 0 1px ${t.mode === "dark" ? "rgba(255,255,255,0.06)" : "rgba(15,18,34,0.06)"}`,
        }}
      />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { ...transition.fast, delay: reduced ? 0 : 0.12 } }}
        exit={{ opacity: 0, transition: { duration: 0.08 } }}
        style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", borderRadius: narrow ? 0 : 16, overflow: "hidden" }}
      >
        <PanelHeader tab={tab} expanded={expanded} narrow={narrow} hasChat={hasChat} />
        <Box sx={{ position: "relative", flex: 1, minHeight: 0, bgcolor: t.paper }}>
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <motion.div
              key={tab}
              custom={direction}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction * 6 }}
              animate={{ opacity: 1, x: 0, transition: transition.base }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction * -6, transition: transition.exitFast }}
              style={{ position: "absolute", inset: 0 }}
              role="tabpanel"
              id={`flexis-assistant-panel-${tab}`}
              aria-labelledby={`flexis-assistant-tab-${tab}`}
            >
              {tab === "search" ? <SearchTab /> : <AskTab />}
            </motion.div>
          </AnimatePresence>
        </Box>
      </motion.div>
    </motion.div>
  );
}

function PanelHeader({ tab, expanded, narrow, hasChat }: { tab: AssistantTab; expanded: boolean; narrow: boolean; hasChat: boolean }) {
  return (
    <Box sx={{ height: HEADER_HEIGHT, flexShrink: 0, px: 2, pt: 1.25, pb: 1.5, color: "#fff", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box
          aria-hidden
          sx={{
            width: 28,
            height: 28,
            borderRadius: "8px",
            display: "grid",
            placeItems: "center",
            bgcolor: "rgba(255,255,255,0.14)",
            border: "1px solid rgba(255,255,255,0.18)",
          }}
        >
          <Sparkles size={15} />
        </Box>
        <Typography id="flexis-assistant-title" component="h2" sx={{ fontSize: 15, fontWeight: 650, letterSpacing: "-0.1px", flex: 1 }}>
          Flexis Assistant
        </Typography>
        {tab === "ask" && hasChat ? (
          <HeaderButton label="New chat" onClick={newChat}>
            <SquarePen size={16} />
          </HeaderButton>
        ) : null}
        {narrow ? null : (
          <HeaderButton label={expanded ? "Make narrower" : "Expand"} onClick={() => setAssistantExpanded(!expanded)}>
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </HeaderButton>
        )}
        <HeaderButton label="Close (Esc)" onClick={closeAssistant}>
          <X size={18} />
        </HeaderButton>
      </Box>
      <SegmentedTabs tab={tab} />
    </Box>
  );
}

function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip title={label} placement="bottom" enterDelay={400}>
      <IconButton
        aria-label={label}
        onClick={onClick}
        sx={{
          width: 32,
          height: 32,
          borderRadius: "8px",
          color: "rgba(255,255,255,0.86)",
          transition: "background-color 80ms linear, color 80ms linear",
          "&:hover": { bgcolor: "rgba(255,255,255,0.12)", color: "#fff" },
          "&.Mui-focusVisible": { outline: "2px solid rgba(255,255,255,0.7)", outlineOffset: 0 },
        }}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}

function SegmentedTabs({ tab }: { tab: AssistantTab }) {
  const { reduced } = useMotionSafe();
  const options: { value: AssistantTab; label: string; icon: ReactNode; key: string }[] = [
    { value: "search", label: "Search", icon: <Search size={14} />, key: "K" },
    { value: "ask", label: "Ask AI", icon: <Sparkles size={14} />, key: "J" },
  ];

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next = tab === "search" ? "ask" : "search";
      setAssistantTab(next);
      window.requestAnimationFrame(() => document.getElementById(`flexis-assistant-tab-${next}`)?.focus());
    }
  };

  return (
    <Box
      role="tablist"
      aria-label="Assistant mode"
      onKeyDown={onKeyDown}
      sx={{
        position: "relative",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        p: "3px",
        height: 38,
        borderRadius: "10px",
        bgcolor: "rgba(10, 8, 40, 0.28)",
        border: "1px solid rgba(255,255,255,0.12)",
      }}
    >
      {options.map((option) => {
        const selected = option.value === tab;
        return (
          <ButtonBase
            key={option.value}
            id={`flexis-assistant-tab-${option.value}`}
            role="tab"
            aria-selected={selected}
            aria-controls={`flexis-assistant-panel-${option.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => setAssistantTab(option.value)}
            sx={{
              position: "relative",
              borderRadius: "7px",
              gap: 0.75,
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: 600,
              color: selected ? "#312e81" : "rgba(255,255,255,0.82)",
              transition: "color 140ms cubic-bezier(.2,.8,.2,1)",
              "&:hover": { color: selected ? "#312e81" : "#fff" },
              "&.Mui-focusVisible": { outline: "2px solid rgba(255,255,255,0.8)", outlineOffset: 1 },
            }}
          >
            {selected ? (
              <motion.span
                layoutId="flexis-assistant-tab-thumb"
                transition={reduced ? { duration: 0 } : transition.layout}
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: 7,
                  background: "#fff",
                  boxShadow: "0 1px 2px rgba(15,18,34,0.2), 0 4px 12px -4px rgba(15,18,34,0.35)",
                }}
              />
            ) : null}
            <Box component="span" sx={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 0.75 }}>
              {option.icon}
              {option.label}
              <Box
                component="span"
                sx={{
                  ml: 0.5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  opacity: selected ? 0.55 : 0.6,
                  display: { xs: "none", sm: "inline" },
                }}
              >
                {modKey === "Ctrl" ? `Ctrl ${option.key}` : `${modKey}${option.key}`}
              </Box>
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/** Ctrl/⌘+K → Search, Ctrl/⌘+J → Ask AI (pressing it again on the same tab closes), Esc closes. */
function useAssistantShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      // Autofill fires keydown events without a key.
      const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
      if (mod && !event.altKey && !event.shiftKey && (key === "k" || key === "j")) {
        event.preventDefault();
        const tab: AssistantTab = key === "k" ? "search" : "ask";
        const state = getAssistantState();
        const inside = document.activeElement?.closest('[aria-labelledby="flexis-assistant-title"]');
        if (state.open && state.tab === tab && inside) {
          closeAssistant();
        } else {
          openAssistant(tab);
        }
        return;
      }
      if (event.key === "Escape" && getAssistantState().open && !event.defaultPrevented) {
        if (document.querySelector(".MuiPopover-root, .MuiMenu-root, .MuiDialog-root")) {
          return;
        }
        closeAssistant();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
