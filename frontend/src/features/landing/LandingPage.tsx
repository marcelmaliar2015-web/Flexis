import Box from "@mui/material/Box";
import { useEffect } from "react";
import { FlexisThemeProvider } from "@/ui/theme/FlexisThemeProvider";
import { AssistantSpotlight } from "@/features/landing/sections/AssistantSpotlight";
import { DesktopBand, FinalCta, HelpSection, LandingFooter, SecuritySection } from "@/features/landing/sections/ClosingSections";
import { Hero, LandingHeader } from "@/features/landing/sections/HeaderHero";
import { DeepDives, FeatureGrid, HowItWorks, TrustStrip } from "@/features/landing/sections/ProductSections";

export type LandingPageProps = {
  signInPath?: string;
  helpPath?: string;
  /** Newest stable installer (server redirects to the latest release). */
  downloadHref?: string;
  /** Optional version text for the desktop band, e.g. "1.4.2". */
  desktopVersion?: string | null;
};

/**
 * Public landing page (ADR 062) for visitors at "/". Static content, no tracking, no third-party scripts.
 * Default export so it can be React.lazy loaded and stay out of the app bundle. Always rendered in the
 * light palette (its dark sections are brand surfaces). Expects the window to scroll (render outside
 * AppLayout's scrolling <main>).
 */
export default function LandingPage({ signInPath = "/sign-in", helpPath = "#help", downloadHref = "/api/desktop/download", desktopVersion = null }: LandingPageProps) {
  useEffect(() => {
    const previous = document.documentElement.style.scrollBehavior;
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      document.documentElement.style.scrollBehavior = "smooth";
    }
    // Deep links such as /#help (from the sign-in page): the page is lazy, so scroll once it is mounted.
    const hash = window.location.hash.slice(1);
    let frame = 0;
    if (hash) {
      frame = window.requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
    }
    const title = document.title;
    document.title = "Flexis · Your job search, on autopilot";
    return () => {
      window.cancelAnimationFrame(frame);
      document.documentElement.style.scrollBehavior = previous;
      document.title = title;
    };
  }, []);

  return (
    <FlexisThemeProvider mode="light" baseline={false}>
      <Box
        sx={{
          bgcolor: "#fff",
          color: "#0f1222",
          minHeight: "100dvh",
          overflowX: "clip",
          "& .fx-skip": { position: "fixed", left: 16, top: -60, zIndex: 50, px: 2, py: 1, borderRadius: "8px", bgcolor: "#fff", color: "#1e1b4b", fontWeight: 650, fontSize: 14, textDecoration: "none", boxShadow: "0 8px 24px -8px rgba(15,18,34,.3)" },
          "& .fx-skip:focus": { top: 12 },
        }}
      >
        <a href="#main" className="fx-skip">
          Skip to content
        </a>
        <LandingHeader signInPath={signInPath} />
        <Box component="main" id="main">
          <Hero signInPath={signInPath} />
          <TrustStrip />
          <FeatureGrid />
          <HowItWorks />
          <DeepDives />
          <AssistantSpotlight />
          <DesktopBand downloadHref={downloadHref} version={desktopVersion} />
          <SecuritySection />
          <HelpSection />
          <FinalCta signInPath={signInPath} downloadHref={downloadHref} />
        </Box>
        <LandingFooter signInPath={signInPath} helpPath={helpPath} />
      </Box>
    </FlexisThemeProvider>
  );
}
