import Box, { type BoxProps } from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { revealVariants } from "@/ui/motion";

/** Landing palette (light page; hero, desktop band and CTA are dark brand surfaces). */
export const ink = {
  text: "#0f1222",
  body: "#4a4f68",
  muted: "#6b7089",
  line: "#e6e8f0",
  soft: "#f6f7fb",
  softer: "#fafbfe",
  primary: "#4f46e5",
};

export function Container({ children, sx, ...rest }: BoxProps) {
  return (
    <Box {...rest} sx={[{ width: "100%", maxWidth: 1200, mx: "auto", px: { xs: 2.5, sm: 4, lg: 5 } }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {children}
    </Box>
  );
}

/** Scroll reveal: 12 px rise + fade, plays once; static under reduced motion. */
export function Reveal({ children, index = 0, amount = 0.25, sx, as = "div" }: { children: ReactNode; index?: number; amount?: number; sx?: BoxProps["sx"]; as?: "div" | "li" }) {
  const reduced = useReducedMotion() ?? false;
  const Component = as === "li" ? motion.li : motion.div;
  if (reduced) {
    return (
      <Box component={as} sx={sx}>
        {children}
      </Box>
    );
  }
  return (
    <Box component={Component} variants={revealVariants} initial="hidden" whileInView="visible" viewport={{ once: true, amount }} custom={index} sx={sx}>
      {children}
    </Box>
  );
}

export function Overline({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 1,
        fontSize: 12.5,
        fontWeight: 650,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: light ? "#a5b4fc" : ink.primary,
      }}
    >
      {children}
    </Box>
  );
}

export function SectionHeading({ overline, title, description, light = false, align = "center" }: { overline: string; title: ReactNode; description?: ReactNode; light?: boolean; align?: "center" | "left" }) {
  return (
    <Box sx={{ textAlign: align, maxWidth: align === "center" ? 720 : 560, mx: align === "center" ? "auto" : 0 }}>
      <Reveal>
        <Overline light={light}>{overline}</Overline>
      </Reveal>
      <Reveal index={1}>
        <Box
          component="h2"
          sx={{ m: 0, mt: 1.5, fontSize: { xs: 30, md: 40 }, lineHeight: 1.12, fontWeight: 720, letterSpacing: "-0.03em", color: light ? "#fff" : ink.text, textWrap: "balance" }}
        >
          {title}
        </Box>
      </Reveal>
      {description ? (
        <Reveal index={2}>
          <Box component="p" sx={{ m: 0, mt: 2, fontSize: { xs: 16, md: 17.5 }, lineHeight: 1.6, color: light ? "rgba(224,231,255,0.8)" : ink.body, textWrap: "pretty" }}>
            {description}
          </Box>
        </Reveal>
      ) : null}
    </Box>
  );
}

type CtaProps = {
  children: ReactNode;
  to?: string;
  href?: string;
  variant?: "primary" | "white" | "glass" | "outline";
  size?: "md" | "lg";
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  download?: boolean;
};

/** Landing call-to-action link styled as a button (router link or plain href). */
export function Cta({ children, to, href, variant = "primary", size = "lg", startIcon, endIcon, download }: CtaProps) {
  const styles = {
    primary: {
      color: "#fff",
      background: "linear-gradient(180deg, #5b54ec 0%, #4f46e5 100%)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 2px rgba(15,18,34,0.2), 0 10px 24px -12px rgba(79,70,229,0.8)",
      "&:hover": { background: "linear-gradient(180deg, #5249e6 0%, #4338ca 100%)" },
    },
    white: {
      color: "#1e1b4b",
      background: "linear-gradient(180deg, #ffffff 0%, #eceaff 100%)",
      boxShadow: "inset 0 -1px 0 rgba(49,46,129,0.12), 0 10px 28px -12px rgba(0,0,0,0.55)",
      "&:hover": { background: "linear-gradient(180deg, #ffffff 0%, #e3e0ff 100%)" },
    },
    glass: {
      color: "#fff",
      background: "rgba(255,255,255,0.08)",
      border: "1px solid rgba(255,255,255,0.22)",
      backdropFilter: "blur(8px)",
      "&:hover": { background: "rgba(255,255,255,0.14)" },
    },
    outline: {
      color: ink.text,
      background: "#fff",
      border: `1px solid #d5d8e5`,
      boxShadow: "0 1px 2px rgba(15,18,34,0.05)",
      "&:hover": { background: ink.soft },
    },
  }[variant];
  const { "&:hover": hoverStyles, ...restStyles } = styles;
  return (
    <ButtonBase
      component={to ? RouterLink : "a"}
      {...(to ? { to } : { href, download: download ? "" : undefined })}
      sx={{
        height: size === "lg" ? 48 : 38,
        px: size === "lg" ? 2.75 : 2,
        gap: 1,
        borderRadius: size === "lg" ? "12px" : "10px",
        fontSize: size === "lg" ? 15.5 : 14,
        fontWeight: 650,
        whiteSpace: "nowrap",
        textDecoration: "none",
        transition: "transform 140ms cubic-bezier(.2,.8,.2,1), background 80ms linear, box-shadow 140ms",
        "&:hover": { transform: "translateY(-1px)", ...hoverStyles },
        "&:active": { transform: "scale(0.98)" },
        "&.Mui-focusVisible": { outline: "3px solid rgba(129,140,248,0.7)", outlineOffset: 2 },
        "& .cta-end": { transition: "transform 140ms cubic-bezier(.2,.8,.2,1)" },
        "&:hover .cta-end": { transform: "translateX(2px)" },
        ...restStyles,
      }}
    >
      {startIcon}
      {children}
      {endIcon ? <Box component="span" className="cta-end" sx={{ display: "inline-flex" }}>{endIcon}</Box> : null}
    </ButtonBase>
  );
}

/** Browser-window frame for product visuals. */
export function WindowFrame({ children, title, sx, dark = false }: { children: ReactNode; title?: string; sx?: BoxProps["sx"]; dark?: boolean }) {
  return (
    <Box
      sx={[
        {
          borderRadius: "14px",
          overflow: "hidden",
          bgcolor: dark ? "#12142a" : "#fff",
          border: `1px solid ${dark ? "#262a48" : "#e1e4ee"}`,
          boxShadow: "0 1px 2px rgba(15,18,34,0.05), 0 30px 60px -30px rgba(30,27,75,0.35)",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box sx={{ height: 34, display: "flex", alignItems: "center", gap: "6px", px: "12px", borderBottom: `1px solid ${dark ? "#262a48" : "#eceef5"}`, bgcolor: dark ? "#161936" : "#fafbfe" }}>
        {["#f87171", "#fbbf24", "#4ade80"].map((color) => (
          <Box key={color} sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: color, opacity: 0.85 }} />
        ))}
        {title ? (
          <Box sx={{ flex: 1, display: "flex", justifyContent: "center", pr: "45px" }}>
            <Box sx={{ fontSize: 11, color: "#8b90a7", bgcolor: dark ? "#1d2142" : "#f1f2f8", borderRadius: "6px", px: 1.5, py: "2px", fontWeight: 500 }}>{title}</Box>
          </Box>
        ) : null}
      </Box>
      {children}
    </Box>
  );
}
