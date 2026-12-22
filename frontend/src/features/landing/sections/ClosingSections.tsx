import Box from "@mui/material/Box";
import { ArrowRight, Bell, ChevronDown, Download, KeyRound, ScanEye, ShieldCheck, SlidersHorizontal, Users, type LucideIcon } from "lucide-react";
import { Link as RouterLink } from "react-router-dom";
import { BrandSurface } from "@/ui/brand/BrandSurface";
import { FlexisLogo, FlexisMark } from "@/ui/brand/FlexisLogo";
import { Container, Cta, Reveal, SectionHeading, ink } from "@/features/landing/sections/common";
import { landingAnchors } from "@/features/landing/sections/HeaderHero";

/* ------------------------------------------------------------------ desktop band */

function DesktopIllustration() {
  return (
    <Box
      aria-hidden
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: 460,
        aspectRatio: "460 / 300",
        mx: "auto",
        animation: "fx-desk-float 5s ease-in-out infinite",
        "@keyframes fx-desk-float": { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-5px)" } },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      <Box sx={{ position: "absolute", left: 0, top: "12%", width: "80%", height: "84%", borderRadius: "14px", background: "linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0.07))", border: "1px solid rgba(255,255,255,0.22)", backdropFilter: "blur(8px)", overflow: "hidden" }}>
        <Box sx={{ display: "flex", gap: "6px", px: 1.5, py: 1.1, borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
          {[0, 1, 2].map((dot) => (
            <Box key={dot} sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "rgba(255,255,255,0.45)" }} />
          ))}
        </Box>
        <Box sx={{ display: "flex", height: "100%" }}>
          <Box sx={{ width: 44, borderRight: "1px solid rgba(255,255,255,0.1)", py: 1.5, display: "grid", gap: 1.25, justifyItems: "center", alignContent: "start" }}>
            {[0, 1, 2, 3].map((item) => (
              <Box key={item} sx={{ width: 18, height: 5, borderRadius: 3, bgcolor: item === 0 ? "#a5b4fc" : "rgba(255,255,255,0.3)" }} />
            ))}
          </Box>
          <Box sx={{ flex: 1, p: 1.75, display: "grid", gap: 1.5, alignContent: "start" }}>
            {[78, 56, 66, 44, 60].map((width, row) => (
              <Box key={row} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                <Box sx={{ width: 12, height: 12, borderRadius: "4px", bgcolor: row === 0 ? "#38bdf8" : row === 1 ? "#c084fc" : "rgba(255,255,255,0.32)" }} />
                <Box sx={{ width: `${width}%`, height: 6, borderRadius: 3, bgcolor: "rgba(255,255,255,0.3)" }} />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      <Box sx={{ position: "absolute", right: 0, top: 0, width: "62%", borderRadius: "12px", p: "12px 14px", display: "flex", gap: 1.25, alignItems: "flex-start", color: "#1e1b4b", bgcolor: "rgba(255,255,255,0.97)", boxShadow: "0 22px 44px -16px rgba(0,0,0,0.55)" }}>
        <FlexisMark size={28} title="" />
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontSize: 13, fontWeight: 700 }}>Interview schedule</Box>
          <Box sx={{ fontSize: 12, color: "#4b5563", lineHeight: "16px", mt: "2px" }}>Northwind: “Can you do Tue 2:00 PM?”</Box>
        </Box>
      </Box>
      <Box sx={{ position: "absolute", right: "8%", bottom: "4%", display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, borderRadius: "10px", bgcolor: "rgba(15, 12, 50, 0.55)", border: "1px solid rgba(255,255,255,0.14)", backdropFilter: "blur(8px)", fontSize: 12, fontWeight: 600, color: "#e0e7ff" }}>
        <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "#4ade80", boxShadow: "0 0 0 3px rgba(74,222,128,0.2)" }} />
        Connected · auto-updates
      </Box>
    </Box>
  );
}

export function DesktopBand({ downloadHref, version }: { downloadHref: string; version?: string | null }) {
  return (
    <Box component="section" id="desktop" aria-labelledby="desktop-title" sx={{ bgcolor: "#fff", py: { xs: 6, md: 10 }, scrollMarginTop: 68 }}>
      <Container>
        <BrandSurface sx={{ borderRadius: { xs: "20px", md: "28px" }, px: { xs: 3, sm: 5, md: 8 }, py: { xs: 6, md: 8 }, border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 40px 80px -40px rgba(30,27,75,0.7)" }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.05fr 1fr" }, gap: { xs: 6, md: 6 }, alignItems: "center" }}>
            <Box>
              <Reveal>
                <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, px: 1.25, py: 0.5, borderRadius: 99, fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#e0e7ff", bgcolor: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.16)" }}>
                  <Bell size={12} /> Flexis Desktop
                </Box>
              </Reveal>
              <Reveal index={1}>
                <Box component="h2" id="desktop-title" sx={{ m: 0, mt: 2.5, fontSize: { xs: 30, md: 40 }, lineHeight: 1.1, fontWeight: 720, letterSpacing: "-0.03em", color: "#fff" }}>
                  Never miss an interview
                </Box>
              </Reveal>
              <Reveal index={2}>
                <Box component="p" sx={{ m: 0, mt: 2, fontSize: 17, lineHeight: 1.6, color: "rgba(224,231,255,0.82)", maxWidth: 480 }}>
                  A small Windows app that shows an alert the moment a recruiter asks for your schedule or availability, so the fastest reply is yours.
                </Box>
              </Reveal>
              <Reveal index={3}>
                <Box sx={{ mt: 4, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                  <Cta href={downloadHref} variant="white" startIcon={<Download size={17} />}>
                    Download for Windows
                  </Cta>
                  <Box sx={{ fontSize: 13.5, color: "rgba(199,210,254,0.75)" }}>{version ? `v${version} · ` : ""}Windows 10 & 11 · auto-updates</Box>
                </Box>
              </Reveal>
            </Box>
            <Reveal index={2}>
              <DesktopIllustration />
            </Reveal>
          </Box>
        </BrandSurface>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ security */

const securityTiles: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Users, title: "Groups and roles", body: "Work in groups with Admin, User and Viewer roles. Everything (sheets, keys, mailboxes, automations) belongs to a group." },
  { icon: SlidersHorizontal, title: "Per-area permissions", body: "Admins set Hidden, View or Edit for each area: Job Application, Mail Check, Statistics, Automation, Usage, Logs and Integrations." },
  { icon: ScanEye, title: "Audited impersonation", body: "Support sessions are time-limited, clearly marked with a banner, and every request made during them is logged." },
  { icon: KeyRound, title: "Encrypted credentials, signed updates", body: "Mailbox tokens and AI keys are stored encrypted. Desktop releases are signed and update automatically." },
];

export function SecuritySection() {
  return (
    <Box component="section" id="security" aria-labelledby="security-title" sx={{ bgcolor: ink.softer, py: { xs: 10, md: 14 }, borderTop: `1px solid ${ink.line}`, scrollMarginTop: 68 }}>
      <Container>
        <Box id="security-title">
          <SectionHeading overline="Security & roles" title="Built for teams that share a search" description="Plain statements of what Flexis does to keep your group's data in the right hands." />
        </Box>
        <Box sx={{ mt: { xs: 6, md: 8 }, display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" } }}>
          {securityTiles.map((tile, index) => {
            const Icon = tile.icon;
            return (
              <Reveal key={tile.title} index={index}>
                <Box sx={{ height: "100%", p: 3, borderRadius: "16px", bgcolor: "#fff", border: `1px solid ${ink.line}` }}>
                  <Box sx={{ width: 40, height: 40, borderRadius: "11px", display: "grid", placeItems: "center", color: "#fff", background: "linear-gradient(150deg, #1e1b4b 0%, #312e81 45%, #4c1d95 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14)" }}>
                    <Icon size={19} strokeWidth={1.9} aria-hidden />
                  </Box>
                  <Box component="h3" sx={{ m: 0, mt: 2.25, fontSize: 16.5, fontWeight: 680, letterSpacing: "-0.01em", color: ink.text }}>
                    {tile.title}
                  </Box>
                  <Box component="p" sx={{ m: 0, mt: 1, fontSize: 14.5, lineHeight: 1.55, color: ink.body }}>
                    {tile.body}
                  </Box>
                </Box>
              </Reveal>
            );
          })}
        </Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ help (public FAQ) */

const helpItems: { q: string; a: string }[] = [
  { q: "How do I get an account?", a: "Accounts are created by the admin of your group. Ask them to add you; you then sign in with your email and the password they share." },
  { q: "I forgot my password. What now?", a: "Ask your group admin to set a new one for you in Settings → Members. After signing in you can change it under Settings → Account." },
  { q: "Which inboxes and sheets does Flexis work with?", a: "Gmail and Outlook mailboxes for Mail Check, and Google Sheets for applications and profile status boards. AI features use your group's own OpenAI or Anthropic key." },
  { q: "Who can see my group's data?", a: "Only members of your group, within the areas their role allows (Hidden, View or Edit per area). Support impersonation is time-limited, shown with a banner and logged." },
  { q: "How do I set up Flexis Desktop?", a: "Download the Windows app, open it and pair it from Settings → Devices in the web app. It updates itself and alerts you when a recruiter asks for your schedule." },
  { q: "Where is the full help center?", a: "After signing in, open Help in the sidebar for searchable articles on every page, role descriptions and troubleshooting." },
];

export function HelpSection() {
  return (
    <Box component="section" id="help" aria-labelledby="help-title" sx={{ bgcolor: "#fff", py: { xs: 10, md: 13 }, borderTop: `1px solid ${ink.line}`, scrollMarginTop: 68 }}>
      <Container sx={{ maxWidth: 880 }}>
        <Box id="help-title">
          <SectionHeading overline="Help" title="Questions, answered" description="The basics before you sign in. Signed-in members find the full help center in the app." />
        </Box>
        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: { xs: 5, md: 6 }, display: "grid", gap: 1.25 }}>
          {helpItems.map((item, index) => (
            <Reveal key={item.q} index={index} as="li">
              <Box
                component="details"
                sx={{
                  borderRadius: "14px",
                  border: `1px solid ${ink.line}`,
                  bgcolor: "#fff",
                  transition: "border-color 140ms cubic-bezier(.2,.8,.2,1), box-shadow 140ms",
                  "&[open]": { borderColor: "#c7d2fe", boxShadow: "0 8px 24px -16px rgba(49,46,129,0.35)" },
                  "& summary": { listStyle: "none" },
                  "& summary::-webkit-details-marker": { display: "none" },
                  "&[open] .fx-help-chevron": { transform: "rotate(180deg)" },
                }}
              >
                <Box
                  component="summary"
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    px: { xs: 2.25, md: 3 },
                    py: 2.25,
                    cursor: "pointer",
                    fontSize: 16,
                    fontWeight: 650,
                    color: ink.text,
                    borderRadius: "14px",
                    "&:focus-visible": { outline: "2px solid #818cf8", outlineOffset: 2 },
                  }}
                >
                  <Box component="span" sx={{ flex: 1 }}>
                    {item.q}
                  </Box>
                  <Box className="fx-help-chevron" component="span" sx={{ display: "grid", color: ink.muted, transition: "transform 200ms cubic-bezier(.2,.8,.2,1)" }}>
                    <ChevronDown size={18} aria-hidden />
                  </Box>
                </Box>
                <Box component="p" sx={{ m: 0, px: { xs: 2.25, md: 3 }, pb: 2.5, mt: -0.5, fontSize: 15, lineHeight: 1.6, color: ink.body }}>
                  {item.a}
                </Box>
              </Box>
            </Reveal>
          ))}
        </Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ final CTA + footer */

export function FinalCta({ signInPath, downloadHref }: { signInPath: string; downloadHref: string }) {
  return (
    <Box component="section" aria-labelledby="cta-title" sx={{ bgcolor: "#fff", borderTop: `1px solid ${ink.line}` }}>
      <Container sx={{ py: { xs: 10, md: 13 }, textAlign: "center" }}>
        <Reveal>
          <Box sx={{ display: "inline-flex", p: 1.25, borderRadius: "20px", bgcolor: ink.soft, border: `1px solid ${ink.line}` }}>
            <FlexisMark size={48} title="" />
          </Box>
        </Reveal>
        <Reveal index={1}>
          <Box component="h2" id="cta-title" sx={{ m: 0, mt: 3, fontSize: { xs: 32, md: 44 }, lineHeight: 1.08, fontWeight: 730, letterSpacing: "-0.035em", color: ink.text }}>
            Spend less time tracking.
            <br />
            More time interviewing.
          </Box>
        </Reveal>
        <Reveal index={2}>
          <Box component="p" sx={{ m: 0, mt: 2, fontSize: 17, color: ink.body }}>Sign in to your workspace, or get the desktop app for instant alerts.</Box>
        </Reveal>
        <Reveal index={3}>
          <Box sx={{ mt: 4, display: "flex", gap: 1.5, justifyContent: "center", flexWrap: "wrap" }}>
            <Cta to={signInPath} endIcon={<ArrowRight size={17} />}>
              Sign in
            </Cta>
            <Cta href={downloadHref} variant="outline" startIcon={<Download size={17} />}>
              Download for Windows
            </Cta>
          </Box>
        </Reveal>
      </Container>
    </Box>
  );
}

export function LandingFooter({ signInPath, helpPath }: { signInPath: string; helpPath: string }) {
  const linkSx = { fontSize: 14, color: ink.body, textDecoration: "none", "&:hover": { color: ink.text }, "&:focus-visible": { outline: "2px solid #818cf8", outlineOffset: 2, borderRadius: "4px" } } as const;
  return (
    <Box component="footer" sx={{ bgcolor: ink.softer, borderTop: `1px solid ${ink.line}` }}>
      <Container sx={{ py: { xs: 6, md: 7 }, display: "grid", gap: 5, gridTemplateColumns: { xs: "1fr", md: "1.4fr 1fr 1fr" } }}>
        <Box>
          <FlexisLogo size={28} />
          <Box sx={{ mt: 2, fontSize: 14, lineHeight: 1.6, color: ink.muted, maxWidth: 320 }}>Applications, inbox triage, interviews and insights in one workspace.</Box>
          <Box sx={{ mt: 1.5, display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 12.5, color: ink.muted }}>
            <ShieldCheck size={14} /> No tracking or third-party scripts on this page.
          </Box>
        </Box>
        <Box>
          <Box sx={{ fontSize: 12.5, fontWeight: 650, letterSpacing: "0.06em", textTransform: "uppercase", color: ink.text }}>Product</Box>
          <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 2, display: "grid", gap: 1.25 }}>
            {landingAnchors.map((anchor) => (
              <li key={anchor.id}>
                <Box component="a" href={`#${anchor.id}`} sx={linkSx}>
                  {anchor.label}
                </Box>
              </li>
            ))}
          </Box>
        </Box>
        <Box>
          <Box sx={{ fontSize: 12.5, fontWeight: 650, letterSpacing: "0.06em", textTransform: "uppercase", color: ink.text }}>Account</Box>
          <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 2, display: "grid", gap: 1.25 }}>
            <li>
              <Box component={RouterLink} to={signInPath} sx={linkSx}>
                Sign in
              </Box>
            </li>
            <li>
              {helpPath.startsWith("#") ? (
                <Box component="a" href={helpPath} sx={linkSx}>
                  Help
                </Box>
              ) : (
                <Box component={RouterLink} to={helpPath} sx={linkSx}>
                  Help
                </Box>
              )}
            </li>
          </Box>
        </Box>
      </Container>
      <Box sx={{ borderTop: `1px solid ${ink.line}` }}>
        <Container sx={{ py: 3, display: "flex", justifyContent: "space-between", gap: 2, flexWrap: "wrap", fontSize: 13, color: ink.muted }}>
          <span>© {new Date().getFullYear()} Flexis</span>
          <span>Product visuals use demo data.</span>
        </Container>
      </Box>
    </Box>
  );
}
