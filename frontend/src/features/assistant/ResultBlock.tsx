import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { motion } from "motion/react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { useRef } from "react";
import { staggerDelay, transition, useMotionSafe } from "@/ui/motion";
import { JobCard } from "@/features/assistant/JobCard";
import { openInSearch } from "@/features/assistant/store";
import { useAssistantTokens } from "@/features/assistant/theme";
import type { AssistantResultsEvent, AssistantStats } from "@/features/assistant/types";

export const COLLAPSED_CARDS = 3;

export function cardDomId(messageId: string, ref: number) {
  return `assistant-${messageId}-ref-${ref}`;
}

/** Job cards / detail card / stats from one tool call, shown under the answer text. */
export function ResultBlock({
  messageId,
  block,
  expanded,
  onExpand,
  onCollapse,
  flashRef,
  index,
}: {
  messageId: string;
  block: AssistantResultsEvent;
  expanded: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  flashRef: number | null;
  index: number;
}) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const top = useRef<HTMLDivElement>(null);
  if (block.kind === "stats" && block.stats) {
    return <StatsBlock title={block.title} stats={block.stats} />;
  }
  if (block.cards.length === 0) {
    return null;
  }

  const visible = expanded ? block.cards : block.cards.slice(0, COLLAPSED_CARDS);
  const hidden = block.cards.length - visible.length;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { ...transition.base, delay: reduced ? 0 : index * 0.05 } }}
      ref={top}
      style={{ display: "grid", gap: 8, scrollMarginTop: 12 }}
    >
      {block.kind === "list" ? (
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, px: 0.25 }}>
          <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", color: t.textTertiary }}>
            {block.title}
          </Typography>
          {block.openInSearch ? (
            <ButtonBase
              onClick={() => openInSearch(block.openInSearch!)}
              sx={{
                gap: 0.5,
                height: 24,
                px: 0.75,
                borderRadius: "6px",
                fontFamily: "inherit",
                fontSize: 12,
                fontWeight: 600,
                color: t.primary,
                "&:hover": { bgcolor: t.primarySoft },
              }}
            >
              Open in Search <ArrowUpRight size={13} />
            </ButtonBase>
          ) : null}
        </Box>
      ) : null}
      {visible.map((card, cardIndex) => (
        <motion.div
          key={card.ref}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { ...transition.base, delay: reduced ? 0 : staggerDelay(cardIndex) } }}
        >
          <JobCard
            dense
            id={cardDomId(messageId, card.ref)}
            job={card.job}
            refNumber={card.ref}
            flash={flashRef === card.ref}
            timeline={card.timeline}
            interviews={card.interviews}
          />
        </motion.div>
      ))}
      {hidden > 0 ? (
        <ButtonBase
          onClick={onExpand}
          sx={{
            height: 32,
            gap: 0.5,
            borderRadius: `${t.radius.control}px`,
            border: `1px dashed ${t.dividerStrong}`,
            fontFamily: "inherit",
            fontSize: 12.5,
            fontWeight: 600,
            color: t.textSecondary,
            "&:hover": { bgcolor: t.subtle, color: t.text },
          }}
        >
          Show all {block.cards.length} <ChevronDown size={14} />
        </ButtonBase>
      ) : null}
      {expanded && block.cards.length > COLLAPSED_CARDS ? (
        <ButtonBase
          onClick={() => {
            onCollapse();
            // Folding a long list would leave the reader far below it: bring the list's header back into view.
            window.requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" }));
          }}
          sx={{
            height: 32,
            gap: 0.5,
            borderRadius: `${t.radius.control}px`,
            border: `1px solid ${t.divider}`,
            fontFamily: "inherit",
            fontSize: 12.5,
            fontWeight: 600,
            color: t.textSecondary,
            "&:hover": { bgcolor: t.subtle, color: t.text },
          }}
        >
          Show fewer <ChevronUp size={14} />
        </ButtonBase>
      ) : null}
      {block.total > block.cards.length && block.kind === "list" ? (
        <Typography sx={{ fontSize: 12, color: t.textTertiary, px: 0.25 }}>
          {block.total - block.cards.length} more {block.total - block.cards.length === 1 ? "match" : "matches"} — open in Search to see {block.total - block.cards.length === 1 ? "it" : "them"}.
        </Typography>
      ) : null}
    </motion.div>
  );
}

/** Count answer: big number + a small bar chart when there is a breakdown. */
function StatsBlock({ title, stats }: { title: string; stats: AssistantStats }) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const buckets = stats.buckets.slice(-14);
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const horizontal = stats.groupBy === "profile" || stats.groupBy === "status";
  return (
    <Box sx={{ borderRadius: `${t.radius.card}px`, border: `1px solid ${t.divider}`, bgcolor: t.paper, p: 1.75 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", color: t.textTertiary }}>
        {title}
      </Typography>
      <Typography sx={{ fontSize: 28, lineHeight: "34px", fontWeight: 700, letterSpacing: "-0.4px", fontVariantNumeric: "tabular-nums", color: t.text, mt: 0.25 }}>
        {stats.total.toLocaleString()}
      </Typography>
      {buckets.length > 0 && horizontal ? (
        <Box sx={{ display: "grid", gap: 0.75, mt: 1.25 }}>
          {buckets.slice(0, 8).map((bucket, index) => (
            <Box key={bucket.key} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 120px) 1fr 32px", alignItems: "center", gap: 1, fontSize: 12.5 }}>
              <Box component="span" sx={{ color: t.textSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={bucket.label}>
                {bucket.label}
              </Box>
              <Box sx={{ height: 8, borderRadius: 4, bgcolor: t.subtle, overflow: "hidden" }}>
                <motion.div
                  initial={{ scaleX: reduced ? 1 : 0 }}
                  animate={{ scaleX: 1, transition: { ...transition.slow, delay: reduced ? 0 : staggerDelay(index) } }}
                  style={{ originX: 0, height: "100%", width: `${(bucket.count / max) * 100}%`, borderRadius: 4, background: t.primary }}
                />
              </Box>
              <Box component="span" sx={{ textAlign: "right", fontWeight: 600, color: t.text, fontVariantNumeric: "tabular-nums" }}>
                {bucket.count}
              </Box>
            </Box>
          ))}
        </Box>
      ) : null}
      {buckets.length > 1 && !horizontal ? (
        <Box role="img" aria-label={buckets.map((bucket) => `${bucket.label}: ${bucket.count}`).join(", ")} sx={{ mt: 1.25 }}>
          <Box sx={{ display: "flex", alignItems: "flex-end", gap: "4px", height: 64, borderBottom: `1px solid ${t.divider}` }}>
            {buckets.map((bucket, index) => (
              <Box key={bucket.key} title={`${bucket.label}: ${bucket.count}`} sx={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end" }}>
                <motion.div
                  initial={{ scaleY: reduced ? 1 : 0 }}
                  animate={{ scaleY: 1, transition: { ...transition.slow, delay: reduced ? 0 : staggerDelay(index, 20) } }}
                  style={{
                    originY: 1,
                    width: "100%",
                    height: `${Math.max(bucket.count > 0 ? 6 : 2, (bucket.count / max) * 100)}%`,
                    borderRadius: "3px 3px 0 0",
                    background: bucket.count > 0 ? t.primary : t.divider,
                  }}
                />
              </Box>
            ))}
          </Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.5, fontSize: 11, color: t.textTertiary }}>
            <span>{buckets[0].label}</span>
            <span>{buckets[buckets.length - 1].label}</span>
          </Box>
        </Box>
      ) : null}
    </Box>
  );
}
