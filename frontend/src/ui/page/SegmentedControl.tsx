import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { useTheme } from "@mui/material/styles";
import { motion } from "motion/react";
import { useId, type KeyboardEvent } from "react";
import { cssTransition, transition, useMotionSafe } from "@/ui/motion";

export type SegmentOption<T extends string> = { value: T; label: string };

/**
 * Segmented control (period selectors, small view switches). The selected thumb slides between options
 * (shared layout); arrow keys move the selection (radiogroup semantics).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  size = "small",
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label": string;
  size?: "small" | "medium";
}) {
  const theme = useTheme();
  const { reduced } = useMotionSafe();
  const layoutId = useId();
  const dark = theme.palette.mode === "dark";
  const height = size === "small" ? 32 : 36;

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + options.length) % options.length;
    onChange(options[next].value);
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]");
    buttons[next]?.focus();
  }

  return (
    <Box
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKey}
      sx={{
        display: "inline-flex",
        p: "3px",
        gap: "2px",
        borderRadius: "10px",
        bgcolor: theme.palette.surface.subtle,
        border: `1px solid ${theme.palette.divider}`,
        maxWidth: "100%",
        overflowX: "auto",
        scrollbarWidth: "none",
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <ButtonBase
            key={option.value}
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            sx={{
              position: "relative",
              height: height - 8,
              px: 1.5,
              borderRadius: "7px",
              fontSize: 13,
              fontWeight: selected ? 650 : 550,
              whiteSpace: "nowrap",
              color: selected ? "text.primary" : "text.secondary",
              transition: cssTransition("fast", "color"),
              "&:hover": { color: "text.primary" },
              "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
            }}
          >
            {selected ? (
              <motion.span
                layoutId={`segment-${layoutId}`}
                transition={reduced ? { duration: 0 } : transition.layout}
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: 7,
                  background: theme.palette.background.paper,
                  boxShadow: dark ? "0 1px 2px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.06)" : "0 1px 2px rgba(15,18,34,.08), 0 0 0 1px rgba(15,18,34,.04)",
                }}
              />
            ) : null}
            <Box component="span" sx={{ position: "relative" }}>
              {option.label}
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
