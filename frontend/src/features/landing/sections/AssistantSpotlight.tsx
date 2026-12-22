import Box from "@mui/material/Box";
import { Copy, ExternalLink, Maximize2, Search, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { StatusChip } from "@/ui/page/StatusChip";
import { brandGradient } from "@/ui/theme/tokens";
import { transition } from "@/ui/motion";
import { Container, SectionHeading, ink } from "@/features/landing/sections/common";

const question = "Did I already apply to Northwind?";
const answer = "Yes, twice. The Senior Backend Engineer role [1] moved to Interview on Monday; the Platform Engineer role [2] was archived in March.";
const results = [
  { n: 1, company: "Northwind", position: "Senior Backend Engineer", status: "Interview", id: "FX-00412", when: "Applied 12 days ago" },
  { n: 2, company: "Northwind", position: "Platform Engineer", status: "Archived", id: "FX-00218", when: "Applied in February" },
];

/** Stages of the pre-scripted demo: 0 empty → 1 question → 2 searching → 3 streaming → 4 results. Plays once. */
function useScript(start: boolean, reduced: boolean) {
  const [stage, setStage] = useState(reduced ? 4 : 0);
  const [typed, setTyped] = useState(reduced ? answer.length : 0);

  useEffect(() => {
    if (!start || reduced) return undefined;
    const timers: number[] = [];
    timers.push(window.setTimeout(() => setStage(1), 300));
    timers.push(window.setTimeout(() => setStage(2), 1000));
    timers.push(window.setTimeout(() => setStage(3), 2300));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [start, reduced]);

  useEffect(() => {
    if (stage !== 3 || reduced) return undefined;
    const tokens = answer.split(/(\s+)/);
    let index = 0;
    let length = 0;
    const timer = window.setInterval(() => {
      if (index >= tokens.length) {
        window.clearInterval(timer);
        window.setTimeout(() => setStage(4), 150);
        return;
      }
      length += tokens[index].length + (tokens[index + 1]?.length ?? 0);
      index += 2;
      setTyped(Math.min(length, answer.length));
    }, 55);
    return () => window.clearInterval(timer);
  }, [stage, reduced]);

  return { stage, typed };
}

function renderAnswer(text: string) {
  return text.split(/(\[\d\])/).map((part, index) => {
    const match = /^\[(\d)\]$/.exec(part);
    if (!match) return <span key={index}>{part}</span>;
    return (
      <Box key={index} component="span" sx={{ display: "inline-grid", placeItems: "center", minWidth: 18, height: 18, px: "4px", mx: "2px", borderRadius: "5px", fontSize: 11, fontWeight: 700, color: "#4338ca", bgcolor: "#eef0ff", border: "1px solid #d9dcfc", verticalAlign: "1px" }}>
        {match[1]}
      </Box>
    );
  });
}

function AssistantPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduced = useReducedMotion() ?? false;
  const { stage, typed } = useScript(inView, reduced);
  const streaming = stage === 3;

  return (
    <Box
      ref={ref}
      role="img"
      aria-label={`Assistant demo. Question: ${question} Answer: ${answer.replace(/\[\d\]/g, "")}`}
      sx={{ width: "100%", maxWidth: 460, mx: "auto", borderRadius: "18px", overflow: "hidden", bgcolor: "#fff", border: "1px solid #e1e4ee", boxShadow: "0 2px 4px rgba(15,18,34,0.05), 0 40px 80px -36px rgba(30,27,75,0.5)" }}
    >
      {/* header */}
      <Box sx={{ position: "relative", px: 2, pt: 1.75, pb: 1.75, color: "#fff", background: `radial-gradient(80% 120% at 100% 0%, rgba(56,189,248,.4), transparent 60%), ${brandGradient}` }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box sx={{ width: 26, height: 26, borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: "rgba(255,255,255,0.14)" }}>
            <Sparkles size={14} />
          </Box>
          <Box sx={{ fontSize: 14, fontWeight: 650, flex: 1 }}>Flexis Assistant</Box>
          <Maximize2 size={14} style={{ opacity: 0.7 }} />
          <X size={16} style={{ opacity: 0.7, marginLeft: 8 }} />
        </Box>
        <Box sx={{ mt: 1.5, display: "grid", gridTemplateColumns: "1fr 1fr", p: "3px", borderRadius: "10px", bgcolor: "rgba(255,255,255,0.1)", position: "relative" }}>
          <Box sx={{ position: "absolute", top: 3, bottom: 3, left: "calc(50% + 0px)", width: "calc(50% - 3px)", borderRadius: "8px", bgcolor: "#fff" }} />
          <Box sx={{ position: "relative", textAlign: "center", fontSize: 12.5, fontWeight: 600, py: "5px", color: "rgba(255,255,255,0.8)", display: "flex", alignItems: "center", justifyContent: "center", gap: 0.75 }}>
            <Search size={13} /> Search
          </Box>
          <Box sx={{ position: "relative", textAlign: "center", fontSize: 12.5, fontWeight: 650, py: "5px", color: "#312e81", display: "flex", alignItems: "center", justifyContent: "center", gap: 0.75 }}>
            <Sparkles size={13} /> Ask AI
          </Box>
        </Box>
      </Box>

      {/* conversation */}
      <Box sx={{ p: 2, minHeight: 392, display: "flex", flexDirection: "column", gap: 1.5, bgcolor: "#fafbfe" }}>
        <AnimatePresence>
          {stage >= 1 ? (
            <motion.div key="q" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: transition.emphasized }} style={{ alignSelf: "flex-end", maxWidth: "85%" }}>
              <Box sx={{ px: 1.75, py: 1.1, borderRadius: "14px 14px 4px 14px", bgcolor: "#4f46e5", color: "#fff", fontSize: 13.5, lineHeight: "19px" }}>{question}</Box>
            </motion.div>
          ) : null}
          {stage === 2 ? (
            <motion.div key="tool" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: transition.base }} exit={{ opacity: 0, transition: transition.exitFast }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: ink.muted }}>
                <Box sx={{ display: "flex", gap: "3px" }}>
                  {[0, 1, 2].map((dot) => (
                    <Box key={dot} sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: "#a5b4fc", animation: "fx-dot 1s ease-in-out infinite", animationDelay: `${dot * 0.15}s`, "@keyframes fx-dot": { "0%, 100%": { opacity: 0.35, transform: "translateY(0)" }, "50%": { opacity: 1, transform: "translateY(-2px)" } } }} />
                  ))}
                </Box>
                <Search size={12} /> Searching Northwind…
              </Box>
            </motion.div>
          ) : null}
          {stage >= 3 ? (
            <motion.div key="a" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1, transition: transition.fast }}>
              <Box sx={{ display: "flex", gap: 1.25, alignItems: "flex-start" }}>
                <Box sx={{ width: 26, height: 26, borderRadius: "8px", display: "grid", placeItems: "center", color: "#fff", background: "linear-gradient(135deg, #4f46e5, #7c3aed)", flexShrink: 0 }}>
                  <Sparkles size={13} />
                </Box>
                <Box sx={{ fontSize: 13.5, lineHeight: "20px", color: ink.text, pt: "3px" }}>
                  {renderAnswer(answer.slice(0, typed))}
                  {streaming ? <Box component="span" sx={{ display: "inline-block", width: "2px", height: 15, ml: "2px", bgcolor: "#4f46e5", verticalAlign: "-2px", animation: "fx-caret 1s steps(1) infinite", "@keyframes fx-caret": { "50%": { opacity: 0 } } }} /> : null}
                </Box>
              </Box>
            </motion.div>
          ) : null}
          {stage >= 4 ? (
            <motion.div key="results" initial={reduced ? false : "hidden"} animate="visible" variants={{ visible: { transition: { staggerChildren: 0.06 } } }} style={{ display: "grid", gap: 8, paddingLeft: 36 }}>
              <Box sx={{ fontSize: 11.5, fontWeight: 650, color: ink.muted, letterSpacing: "0.02em" }}>2 matching jobs</Box>
              {results.map((result) => (
                <motion.div key={result.id} variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0, transition: transition.emphasized } }}>
                  <Box sx={{ p: 1.5, borderRadius: "12px", bgcolor: "#fff", border: "1px solid #e6e8f0", boxShadow: "0 1px 2px rgba(15,18,34,0.04)" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Box sx={{ minWidth: 18, height: 18, borderRadius: "5px", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: "#4338ca", bgcolor: "#eef0ff" }}>{result.n}</Box>
                      <Box sx={{ fontSize: 13, fontWeight: 700, color: ink.text }}>{result.company}</Box>
                      <Box sx={{ ml: "auto" }}>
                        <StatusChip status={result.status} />
                      </Box>
                    </Box>
                    <Box sx={{ fontSize: 12.5, color: ink.body, mt: 0.5 }}>{result.position}</Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mt: 1, fontSize: 11.5, color: ink.muted }}>
                      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontFamily: "ui-monospace, monospace", color: ink.body }}>
                        {result.id} <Copy size={11} />
                      </Box>
                      <span>{result.when}</span>
                      <Box sx={{ ml: "auto", display: "inline-flex", alignItems: "center", gap: 0.5, color: ink.primary, fontWeight: 650 }}>
                        Open <ExternalLink size={11} />
                      </Box>
                    </Box>
                  </Box>
                </motion.div>
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Box>
      <Box sx={{ p: 1.5, borderTop: "1px solid #eceef5", bgcolor: "#fff" }}>
        <Box sx={{ height: 40, borderRadius: "10px", border: "1px solid #d5d8e5", display: "flex", alignItems: "center", px: 1.5, fontSize: 13, color: "#9a9fb5" }}>Ask about your jobs…</Box>
      </Box>
    </Box>
  );
}

export function AssistantSpotlight() {
  return (
    <Box component="section" id="assistant" aria-labelledby="assistant-title" sx={{ bgcolor: "#fff", py: { xs: 10, md: 14 }, borderTop: `1px solid ${ink.line}`, scrollMarginTop: 68 }}>
      <Container sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, gap: { xs: 6, lg: 10 }, alignItems: "center" }}>
        <Box id="assistant-title">
          <SectionHeading
            align="left"
            overline="AI assistant"
            title="Ask in plain words. Get answers from your own data."
            description="The assistant searches your applications with the group's own AI key. Links and job cards come only from search results, never from the model's imagination."
          />
          <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 3.5, display: "grid", gap: 1.25, fontSize: 15, color: ink.body }}>
            {["“Senior backend roles added this week I haven't applied to”", "“Show the resume I used for job FX-00412”", "“How many did I apply to last week?”"].map((example) => (
              <Box component="li" key={example} sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "#7c3aed", flexShrink: 0 }} />
                {example}
              </Box>
            ))}
          </Box>
        </Box>
        <AssistantPanel />
      </Container>
    </Box>
  );
}
