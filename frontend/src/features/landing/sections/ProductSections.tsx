import Box from "@mui/material/Box";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  CalendarClock,
  ChartColumn,
  Check,
  FileSpreadsheet,
  Inbox,
  Mail,
  MonitorDown,
  Sparkles,
  Tags,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Container, Reveal, SectionHeading, WindowFrame, ink } from "@/features/landing/sections/common";
import { ApplicationsTableMock, MailCheckMock, StatisticsMock } from "@/features/landing/sections/mocks";

/* ------------------------------------------------------------------ trust strip */

const integrations: { name: string; icon: LucideIcon }[] = [
  { name: "Google Sheets", icon: FileSpreadsheet },
  { name: "Gmail", icon: Mail },
  { name: "Outlook", icon: Inbox },
  { name: "Jobright", icon: BriefcaseBusiness },
  { name: "OpenAI", icon: Sparkles },
  { name: "Anthropic", icon: Bot },
];

export function TrustStrip() {
  return (
    <Box component="section" aria-label="Integrations" sx={{ bgcolor: "#fff", borderBottom: `1px solid ${ink.line}` }}>
      <Container sx={{ py: { xs: 5, md: 6 } }}>
        <Reveal>
          <Box sx={{ textAlign: "center", fontSize: 13.5, fontWeight: 600, color: ink.muted }}>Works with the tools you already use</Box>
        </Reveal>
        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 3, display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)", md: "repeat(6, 1fr)" }, gap: { xs: 2, md: 2 } }}>
          {integrations.map((integration, index) => {
            const Icon = integration.icon;
            return (
              <Reveal key={integration.name} index={index} as="li" sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 1.25, color: "#5b6078", py: 1 }}>
                <Box sx={{ width: 32, height: 32, borderRadius: "9px", display: "grid", placeItems: "center", bgcolor: ink.soft, border: `1px solid ${ink.line}` }}>
                  <Icon size={16} strokeWidth={1.9} aria-hidden />
                </Box>
                <Box sx={{ fontSize: 15, fontWeight: 650, letterSpacing: "-0.01em" }}>{integration.name}</Box>
              </Reveal>
            );
          })}
        </Box>
        <Box sx={{ mt: 2.5, textAlign: "center", fontSize: 12, color: "#9a9fb5" }}>Product names belong to their owners. Flexis connects to them with your own accounts and keys; no partnership is implied.</Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ features */

const features: { icon: LucideIcon; title: string; body: string; href: string; tint: [string, string] }[] = [
  { icon: Workflow, title: "Pipeline automation", body: "Fetch new postings, match them to your profiles and log every application to your sheet on a schedule.", href: "#applications", tint: ["#eef0ff", "#4f46e5"] },
  { icon: Tags, title: "Mail Check labeling", body: "Recruiter replies are read and labeled Applied, Schedule, Availability or Rejected, with what needs action on top.", href: "#mail-check", tint: ["#fdf4e6", "#d97706"] },
  { icon: CalendarClock, title: "Interview tracking", body: "Proposed times are picked out of the thread, so upcoming interviews sit in one list instead of ten inboxes.", href: "#mail-check", tint: ["#f4effe", "#7c3aed"] },
  { icon: ChartColumn, title: "Statistics", body: "See response rates, interview conversion and volume by week, profile and source, in one consistent palette.", href: "#statistics", tint: ["#e9f6fd", "#0284c7"] },
  { icon: Sparkles, title: "AI assistant", body: "Ask “Did I already apply to Northwind?” and get the answer with links that come straight from your data.", href: "#assistant", tint: ["#f4effe", "#7c3aed"] },
  { icon: MonitorDown, title: "Flexis Desktop alerts", body: "A Windows notification the moment a recruiter asks for your schedule or availability, even with the tab closed.", href: "#desktop", tint: ["#eaf7ee", "#16a34a"] },
];

export function FeatureGrid() {
  return (
    <Box component="section" id="product" aria-labelledby="product-title" sx={{ bgcolor: ink.softer, py: { xs: 10, md: 14 }, scrollMarginTop: 68 }}>
      <Container>
        <Box id="product-title">
          <SectionHeading overline="Product" title="Everything between “apply” and “offer”" description="Flexis connects your sheet, inbox and job sources, then keeps them in sync, so the busywork happens without you." />
        </Box>
        <Box sx={{ mt: { xs: 6, md: 8 }, display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" } }}>
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <Reveal key={feature.title} index={index % 3}>
                <Box
                  component="a"
                  href={feature.href}
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                    p: 3.25,
                    borderRadius: "16px",
                    bgcolor: "#fff",
                    border: `1px solid ${ink.line}`,
                    textDecoration: "none",
                    color: "inherit",
                    transition: "transform 200ms cubic-bezier(.2,.8,.2,1), box-shadow 200ms cubic-bezier(.2,.8,.2,1), border-color 140ms",
                    "&:hover, &:focus-visible": { transform: "translateY(-3px)", boxShadow: "0 18px 40px -22px rgba(30,27,75,0.35)", borderColor: "#d9dcfc" },
                    "&:focus-visible": { outline: "2px solid #818cf8", outlineOffset: 2 },
                    "& .learn": { opacity: 0, transform: "translateY(4px)", transition: "opacity 140ms cubic-bezier(.2,.8,.2,1), transform 140ms cubic-bezier(.2,.8,.2,1)" },
                    "&:hover .learn, &:focus-visible .learn": { opacity: 1, transform: "none" },
                    "@media (hover: none)": { "& .learn": { opacity: 1, transform: "none" } },
                  }}
                >
                  <Box sx={{ width: 44, height: 44, borderRadius: "12px", display: "grid", placeItems: "center", bgcolor: feature.tint[0], color: feature.tint[1] }}>
                    <Icon size={21} strokeWidth={1.9} aria-hidden />
                  </Box>
                  <Box component="h3" sx={{ m: 0, mt: 2.5, fontSize: 18, fontWeight: 680, letterSpacing: "-0.015em", color: ink.text }}>
                    {feature.title}
                  </Box>
                  <Box component="p" sx={{ m: 0, mt: 1, fontSize: 15, lineHeight: 1.55, color: ink.body, flex: 1 }}>
                    {feature.body}
                  </Box>
                  <Box className="learn" sx={{ mt: 2.25, display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 14, fontWeight: 650, color: ink.primary }}>
                    Learn more <ArrowRight size={14} />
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

/* ------------------------------------------------------------------ how it works */

const steps = [
  { title: "Connect your sheets and inbox", body: "Sign in with Google or Microsoft, pick your applications sheet and add the job sources you use." },
  { title: "Flexis tracks and labels automatically", body: "Pipeline runs log new applications; Mail Check reads replies and labels them as they arrive." },
  { title: "Act on what matters", body: "Open the Need action list, answer the interview requests and let the dashboard show how you're doing." },
];

export function HowItWorks() {
  const reduced = useReducedMotion() ?? false;
  return (
    <Box component="section" id="how-it-works" aria-labelledby="how-title" sx={{ bgcolor: "#fff", py: { xs: 10, md: 14 }, scrollMarginTop: 68 }}>
      <Container>
        <Box id="how-title">
          <SectionHeading overline="How it works" title="Set it up once. It keeps up for you." />
        </Box>
        <Box sx={{ position: "relative", mt: { xs: 6, md: 9 } }}>
          {/* connecting line, draws in once */}
          <Box aria-hidden sx={{ display: { xs: "none", md: "block" }, position: "absolute", top: 23, left: "16.66%", right: "16.66%", height: 2, bgcolor: "#eef0f6", borderRadius: 2 }}>
            <motion.div
              initial={reduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.8 }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
              style={{ height: "100%", borderRadius: 2, transformOrigin: "left", background: "linear-gradient(90deg, #4f46e5, #7c3aed 50%, #38bdf8)" }}
            />
          </Box>
          <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: { xs: 5, md: 4 } }}>
            {steps.map((step, index) => (
              <Reveal key={step.title} as="li" index={index * 2} sx={{ textAlign: { xs: "left", md: "center" }, display: { xs: "grid", md: "block" }, gridTemplateColumns: "48px 1fr", columnGap: 2 }}>
                <Box
                  sx={{
                    position: "relative",
                    width: 48,
                    height: 48,
                    mx: { md: "auto" },
                    borderRadius: "14px",
                    display: "grid",
                    placeItems: "center",
                    color: "#fff",
                    fontWeight: 720,
                    fontSize: 18,
                    background: "linear-gradient(150deg, #312e81 0%, #4f46e5 55%, #7c3aed 100%)",
                    boxShadow: "0 0 0 6px #fff, 0 12px 24px -12px rgba(79,70,229,0.8)",
                  }}
                >
                  {index + 1}
                </Box>
                <Box>
                  <Box component="h3" sx={{ m: 0, mt: { xs: 0.5, md: 3 }, fontSize: 18, fontWeight: 680, letterSpacing: "-0.015em", color: ink.text }}>
                    {step.title}
                  </Box>
                  <Box component="p" sx={{ m: 0, mt: 1, fontSize: 15, lineHeight: 1.55, color: ink.body, maxWidth: { md: 320 }, mx: { md: "auto" } }}>
                    {step.body}
                  </Box>
                </Box>
              </Reveal>
            ))}
          </Box>
        </Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ deep dives */

function DeepDiveRow({ id, overline, title, body, points, visual, flip }: { id: string; overline: string; title: string; body: string; points: string[]; visual: ReactNode; flip?: boolean }) {
  return (
    <Box id={id} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: flip ? "1.2fr 1fr" : "1fr 1.2fr" }, gap: { xs: 5, lg: 10 }, alignItems: "center", scrollMarginTop: 100 }}>
      <Box sx={{ order: { xs: 0, lg: flip ? 1 : 0 } }}>
        <Reveal>
          <Box sx={{ fontSize: 12.5, fontWeight: 650, letterSpacing: "0.08em", textTransform: "uppercase", color: ink.primary }}>{overline}</Box>
        </Reveal>
        <Reveal index={1}>
          <Box component="h3" sx={{ m: 0, mt: 1.5, fontSize: { xs: 26, md: 32 }, lineHeight: 1.15, fontWeight: 720, letterSpacing: "-0.025em", color: ink.text, textWrap: "balance" }}>
            {title}
          </Box>
        </Reveal>
        <Reveal index={2}>
          <Box component="p" sx={{ m: 0, mt: 2, fontSize: 16.5, lineHeight: 1.6, color: ink.body }}>
            {body}
          </Box>
        </Reveal>
        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 3, display: "grid", gap: 1.5 }}>
          {points.map((point, index) => (
            <Reveal key={point} as="li" index={index + 3} sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", fontSize: 15, lineHeight: "22px", color: ink.text }}>
              <Box sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "#eef0ff", color: ink.primary, flexShrink: 0 }}>
                <Check size={13} strokeWidth={3} aria-hidden />
              </Box>
              {point}
            </Reveal>
          ))}
        </Box>
      </Box>
      <Reveal amount={0.2} sx={{ order: { xs: 1, lg: flip ? 0 : 1 }, minWidth: 0 }}>
        <Box sx={{ position: "relative" }}>
          <Box aria-hidden sx={{ position: "absolute", inset: { xs: "-16px", md: "-28px" }, borderRadius: "28px", background: "radial-gradient(60% 60% at 70% 20%, rgba(124,58,237,0.12), transparent 70%), radial-gradient(50% 50% at 20% 90%, rgba(56,189,248,0.12), transparent 70%)", zIndex: 0 }} />
          <Box sx={{ position: "relative" }}>{visual}</Box>
        </Box>
      </Reveal>
    </Box>
  );
}

export function DeepDives() {
  return (
    <Box component="section" aria-label="Product details" sx={{ bgcolor: ink.softer, py: { xs: 10, md: 14 }, borderTop: `1px solid ${ink.line}` }}>
      <Container sx={{ display: "grid", gap: { xs: 12, md: 16 } }}>
        <DeepDiveRow
          id="applications"
          overline="Applications"
          title="Every application in one table, always current"
          body="Pipeline runs write to your Google Sheet and Flexis keeps the table in step, with statuses that update as replies arrive."
          points={["Status chips that match your sheet and your inbox", "Filter by profile, source and date in a click", "Open the posting, resume or sheet row from any row"]}
          visual={
            <WindowFrame title="Job Application · Applications">
              <ApplicationsTableMock rows={6} showFilters />
            </WindowFrame>
          }
        />
        <DeepDiveRow
          id="mail-check"
          flip
          overline="Mail Check"
          title="Your inbox, sorted into what needs you"
          body="Recruiter replies are labeled automatically. Interview requests and availability questions rise to the top with the proposed times already picked out."
          points={["Labels for Applied, Schedule, Availability, Offer and Rejected", "Need action list with progress as you work through it", "Works with Gmail and Outlook mailboxes"]}
          visual={
            <WindowFrame title="Mail Check · Need action">
              <MailCheckMock />
            </WindowFrame>
          }
        />
        <DeepDiveRow
          id="statistics"
          overline="Statistics"
          title="Know what's working, week by week"
          body="Volume, response and interview rates by week, profile and source, drawn in the same status colors you see everywhere else."
          points={["Week, month and quarter views", "Compare profiles and sources side by side", "Tables under every chart for the exact numbers"]}
          visual={
            <WindowFrame title="Statistics">
              <StatisticsMock />
            </WindowFrame>
          }
        />
      </Container>
    </Box>
  );
}
