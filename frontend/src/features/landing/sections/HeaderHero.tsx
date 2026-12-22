import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { ArrowRight, Menu as MenuIcon, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { BrandSurface } from "@/ui/brand/BrandSurface";
import { FlexisLogo } from "@/ui/brand/FlexisLogo";
import { transition } from "@/ui/motion";
import { Container, Cta, WindowFrame, ink } from "@/features/landing/sections/common";
import { AppWindowMock, KpiTileMock, ScheduleToast } from "@/features/landing/sections/mocks";

export const landingAnchors = [
  { id: "product", label: "Product" },
  { id: "how-it-works", label: "How it works" },
  { id: "security", label: "Security" },
  { id: "desktop", label: "Desktop" },
];

/** Sticky header: transparent over the hero, solid with blur once the page scrolls. */
export function LandingHeader({ signInPath }: { signInPath: string }) {
  const [solid, setSolid] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const light = !solid && !menuOpen;
  const linkColor = light ? "rgba(237,240,255,0.82)" : ink.body;

  return (
    <Box
      component="header"
      sx={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 20,
        bgcolor: light ? "transparent" : "rgba(255,255,255,0.82)",
        backdropFilter: light ? "none" : "saturate(1.6) blur(14px)",
        WebkitBackdropFilter: light ? "none" : "saturate(1.6) blur(14px)",
        borderBottom: `1px solid ${light ? "transparent" : "rgba(225,228,238,0.9)"}`,
        transition: "background-color 140ms cubic-bezier(.2,.8,.2,1), border-color 140ms, backdrop-filter 140ms",
      }}
    >
      <Container sx={{ height: 68, display: "flex", alignItems: "center", gap: 2 }}>
        <Box component={RouterLink} to="/" aria-label="Flexis home" sx={{ display: "inline-flex", textDecoration: "none", borderRadius: "10px", mr: 2 }}>
          <FlexisLogo size={30} wordmarkColor={light ? "#fff" : ink.text} />
        </Box>
        <Box component="nav" aria-label="Sections" sx={{ display: { xs: "none", md: "flex" }, gap: 0.5, flex: 1 }}>
          {landingAnchors.map((anchor) => (
            <Box
              key={anchor.id}
              component="a"
              href={`#${anchor.id}`}
              sx={{
                px: 1.5,
                py: 0.75,
                borderRadius: "8px",
                fontSize: 14.5,
                fontWeight: 550,
                color: linkColor,
                textDecoration: "none",
                transition: "color 80ms linear, background-color 80ms linear",
                "&:hover": { color: light ? "#fff" : ink.text, bgcolor: light ? "rgba(255,255,255,0.08)" : "#f1f2f8" },
                "&:focus-visible": { outline: "2px solid #818cf8", outlineOffset: 2 },
              }}
            >
              {anchor.label}
            </Box>
          ))}
        </Box>
        <Box sx={{ flex: { xs: 1, md: "0 0 auto" } }} />
        <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 1 }}>
          <Box
            component={RouterLink}
            to={signInPath}
            sx={{ px: 1.75, py: 1, borderRadius: "9px", fontSize: 14.5, fontWeight: 600, color: light ? "#fff" : ink.text, textDecoration: "none", "&:hover": { bgcolor: light ? "rgba(255,255,255,0.08)" : "#f1f2f8" } }}
          >
            Sign in
          </Box>
          <Cta to={signInPath} size="md" variant={light ? "white" : "primary"}>
            Get started
          </Cta>
        </Box>
        <IconButton
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          sx={{ display: { xs: "inline-flex", md: "none" }, color: light ? "#fff" : ink.text, "&:hover": { bgcolor: light ? "rgba(255,255,255,0.1)" : "#f1f2f8", color: light ? "#fff" : ink.text } }}
        >
          {menuOpen ? <X size={20} /> : <MenuIcon size={20} />}
        </IconButton>
      </Container>
      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: transition.emphasized }}
            exit={{ height: 0, opacity: 0, transition: transition.exitBase }}
            style={{ overflow: "hidden", borderTop: "1px solid #eceef5" }}
          >
            <Container sx={{ py: 1.5, display: "grid", gap: 0.5 }}>
              {landingAnchors.map((anchor) => (
                <Box key={anchor.id} component="a" href={`#${anchor.id}`} onClick={() => setMenuOpen(false)} sx={{ py: 1.25, px: 1, borderRadius: "8px", fontSize: 16, fontWeight: 550, color: ink.text, textDecoration: "none", "&:hover": { bgcolor: "#f1f2f8" } }}>
                  {anchor.label}
                </Box>
              ))}
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, mt: 1, pb: 1 }}>
                <Cta to={signInPath} size="md" variant="outline">Sign in</Cta>
                <Cta to={signInPath} size="md">Get started</Cta>
              </Box>
            </Container>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}

/** Layered product mock: tilted with depth, slow float, elements enter in sequence once. */
function ProductMock() {
  const reduced = useReducedMotion() ?? false;
  const enter = (index: number, from: { x?: number; y?: number }) =>
    reduced
      ? { initial: false as const }
      : {
          initial: { opacity: 0, ...from },
          animate: { opacity: 1, x: 0, y: 0, transition: { ...transition.slow, duration: 0.7, delay: 0.25 + index * 0.18 } },
        };

  return (
    <Box sx={{ position: "relative", perspective: "1600px", width: "100%", maxWidth: 620, mx: "auto" }} aria-label="Product preview with demo data" role="img">
      <Box
        sx={{
          transform: { xs: "none", lg: "rotateY(-9deg) rotateX(4deg)" },
          transformStyle: "preserve-3d",
          animation: "fx-hero-float 8s ease-in-out infinite",
          "@keyframes fx-hero-float": { "0%, 100%": { translate: "0 0" }, "50%": { translate: "0 -8px" } },
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      >
        <motion.div {...enter(0, { y: 16 })}>
          <WindowFrame title="app.flexis · Applications" sx={{ boxShadow: "0 2px 4px rgba(8,6,40,0.15), 0 40px 80px -30px rgba(8,6,40,0.75)", borderColor: "rgba(255,255,255,0.35)" }}>
            <AppWindowMock />
          </WindowFrame>
        </motion.div>
        <Box sx={{ position: "absolute", left: { xs: -6, sm: -40, lg: -64 }, bottom: { xs: -88, sm: -100 }, transform: { xs: "scale(.86)", sm: "none" }, transformOrigin: "left bottom" }}>
          <motion.div {...enter(1, { y: 14 })}>
            <KpiTileMock />
          </motion.div>
        </Box>
        <Box sx={{ position: "absolute", right: { xs: -6, sm: -28, lg: -40 }, top: { xs: -64, sm: -66 }, transform: { xs: "scale(.86)", sm: "none" }, transformOrigin: "right top" }}>
          <motion.div {...enter(2, { x: 14 })}>
            <ScheduleToast />
          </motion.div>
        </Box>
      </Box>
    </Box>
  );
}

export function Hero({ signInPath }: { signInPath: string }) {
  const reduced = useReducedMotion() ?? false;
  const rise = (index: number) =>
    reduced ? { initial: false as const } : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0, transition: { ...transition.emphasized, duration: 0.5, delay: index * 0.07 } } };

  return (
    <BrandSurface component="section" aria-labelledby="hero-title" drift sx={{ pt: { xs: 14, md: 18 }, pb: { xs: 16, md: 18 } }}>
      <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120, background: "linear-gradient(180deg, rgba(30,27,75,0) 0%, rgba(19,17,46,0.35) 100%)", zIndex: -1 }} />
      <Container sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1fr 1.08fr" }, gap: { xs: 10, lg: 6 }, alignItems: "center" }}>
        <Box sx={{ textAlign: { xs: "center", lg: "left" }, maxWidth: { xs: 640, lg: "none" }, mx: { xs: "auto", lg: 0 } }}>
          <motion.div {...rise(0)}>
            <Box
              component="a"
              href="#assistant"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1,
                pl: 0.75,
                pr: 1.5,
                py: 0.5,
                borderRadius: 99,
                fontSize: 13,
                fontWeight: 550,
                color: "#e0e7ff",
                textDecoration: "none",
                bgcolor: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.16)",
                transition: "background-color 80ms linear",
                "&:hover": { bgcolor: "rgba(255,255,255,0.13)" },
              }}
            >
              <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, px: 1, py: "2px", borderRadius: 99, bgcolor: "rgba(125,211,252,0.18)", color: "#bae6fd", fontSize: 11.5, fontWeight: 700 }}>
                <Sparkles size={12} /> New
              </Box>
              Ask the AI assistant about any job
              <ArrowRight size={14} />
            </Box>
          </motion.div>
          <motion.div {...rise(1)}>
            <Box
              component="h1"
              id="hero-title"
              sx={{ m: 0, mt: 3, fontSize: { xs: 42, sm: 56, lg: 64 }, lineHeight: 1.02, fontWeight: 740, letterSpacing: "-0.04em", color: "#fff", textWrap: "balance" }}
            >
              Your job search,{" "}
              <Box component="span" sx={{ background: "linear-gradient(92deg, #c7d2fe 0%, #a5b4fc 40%, #7dd3fc 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
                on autopilot.
              </Box>
            </Box>
          </motion.div>
          <motion.div {...rise(2)}>
            <Box component="p" sx={{ m: 0, mt: 3, fontSize: { xs: 17, md: 19 }, lineHeight: 1.55, color: "rgba(224,231,255,0.82)", maxWidth: 520, mx: { xs: "auto", lg: 0 }, textWrap: "pretty" }}>
              Applications, inbox triage, interviews and insights in one workspace, so you spend your time on the conversations that matter.
            </Box>
          </motion.div>
          <motion.div {...rise(3)}>
            <Box sx={{ mt: 4.5, display: "flex", gap: 1.5, justifyContent: { xs: "center", lg: "flex-start" }, flexWrap: "wrap" }}>
              <Cta to={signInPath} variant="white" endIcon={<ArrowRight size={17} />}>
                Sign in
              </Cta>
              <Cta href="#how-it-works" variant="glass">
                See how it works
              </Cta>
            </Box>
          </motion.div>
          <motion.div {...rise(4)}>
            <Box sx={{ mt: 3, fontSize: 13.5, color: "rgba(199,210,254,0.7)" }}>Works with Google Sheets, Gmail and Outlook · Windows desktop alerts</Box>
          </motion.div>
        </Box>
        <Box sx={{ px: { xs: 1, sm: 5, lg: 0 }, pt: { xs: 5, lg: 0 } }}>
          <ProductMock />
        </Box>
      </Container>
    </BrandSurface>
  );
}

/** Small "anchor link" button used by sections. */
export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <ButtonBase component="a" href={href} sx={{ gap: 0.5, fontSize: 14.5, fontWeight: 650, color: ink.primary, borderRadius: "6px", "& svg": { transition: "transform 140ms cubic-bezier(.2,.8,.2,1)" }, "&:hover svg": { transform: "translateX(3px)" } }}>
      {children}
      <ArrowRight size={15} />
    </ButtonBase>
  );
}
