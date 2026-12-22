import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Check, Copy, ExternalLink, FileText, Sheet } from "lucide-react";
import { forwardRef, useState, type ReactNode } from "react";
import { StatusChip } from "@/ui/page/StatusChip";
import { cssTransition } from "@/ui/motion";
import { copyText, isHttpUrl, relativeTime, shortDate, sourceLabel } from "@/features/assistant/format";
import { rememberJob } from "@/features/assistant/recent";
import { useAssistantTokens } from "@/features/assistant/theme";
import type { AssistantInterview, AssistantJobHit, AssistantTimelineItem } from "@/features/assistant/types";

type JobCardProps = {
  job: AssistantJobHit;
  /** Citation number shown as a badge ([n] in answers). */
  refNumber?: number;
  selected?: boolean;
  /** Briefly highlighted (citation click). */
  flash?: boolean;
  timeline?: AssistantTimelineItem[] | null;
  interviews?: AssistantInterview[] | null;
  id?: string;
  /** Narrow layout (inside an answer): shorter action labels. */
  dense?: boolean;
  onMouseEnter?: () => void;
};

/** A job from Search or an answer: company + position, status, profile, job ID and the card actions. */
export const JobCard = forwardRef<HTMLDivElement, JobCardProps>(function JobCard(
  { job, refNumber, selected = false, flash = false, timeline, interviews, id, dense = false, onMouseEnter },
  ref,
) {
  const t = useAssistantTokens();
  const added = relativeTime(job.addedAt);
  const changed = relativeTime(job.statusChangedAt);
  const hasLink = isHttpUrl(job.link);
  const hasResume = isHttpUrl(job.resumeUrl);
  const hasSheet = isHttpUrl(job.spreadsheetUrl);

  const meta = [
    job.profile || sourceLabel(job.source),
    job.profile && job.source !== "profile" ? sourceLabel(job.source) : null,
    changed && job.status ? `${job.status} ${changed}` : added ? `Added ${added}` : null,
  ].filter((part): part is string => Boolean(part));
  const metaTitle = [
    ...meta.slice(0, -1),
    changed && job.status ? `${job.status} ${shortDate(job.statusChangedAt)}` : added ? `Added ${shortDate(job.addedAt)}` : null,
  ].filter(Boolean).join(" · ");

  const open = (url: string) => {
    rememberJob(job);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <Box
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      onMouseEnter={onMouseEnter}
      sx={{
        position: "relative",
        borderRadius: `${t.radius.card}px`,
        border: `1px solid ${selected ? t.primary : t.divider}`,
        bgcolor: t.paper,
        px: 1.75,
        py: 1.5,
        boxShadow: flash
          ? `0 0 0 3px ${t.focusRing}`
          : selected
            ? `0 0 0 3px ${t.primarySoft}`
            : "none",
        transition: cssTransition("base", "border-color", "box-shadow", "background-color"),
        "&:hover": { borderColor: selected ? t.primary : t.dividerStrong },
        "&:hover .assistant-card-actions, &:focus-within .assistant-card-actions": { opacity: 1 },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
        {refNumber ? (
          <Box
            aria-label={`Result ${refNumber}`}
            sx={{
              flexShrink: 0,
              mt: "1px",
              minWidth: 20,
              height: 20,
              px: "5px",
              borderRadius: "6px",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color: t.primaryStrong,
              bgcolor: t.primarySoft,
            }}
          >
            {refNumber}
          </Box>
        ) : null}
        <Box sx={{ minWidth: 0, flex: 1, contain: "inline-size" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <Typography
              component="div"
              sx={{ fontSize: 14, lineHeight: "20px", fontWeight: 650, color: t.text, minWidth: 0, flex: 1 }}
              noWrap
              title={job.companyName}
            >
              {job.companyName || "Unknown company"}
            </Typography>
            {job.status ? <StatusChip status={job.status} /> : <StatusChip status="Not applied" tone="gray" plain />}
          </Box>
          <Typography
            component="div"
            sx={{ fontSize: 13, lineHeight: "18px", color: t.textSecondary, mt: "2px" }}
            noWrap
            title={job.position}
          >
            {job.position || "Untitled position"}
          </Typography>

          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1, minWidth: 0, fontSize: 12, lineHeight: "16px", color: t.textTertiary }}>
            {job.listingId ? <JobId id={job.listingId} /> : null}
            <Box
              component="span"
              title={metaTitle}
              sx={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {meta.join("  ·  ")}
            </Box>
          </Box>

          {timeline && timeline.length > 0 ? <Timeline items={timeline} interviews={interviews ?? []} /> : null}

          <Box
            className="assistant-card-actions"
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: 0.5,
              mt: 1.25,
              opacity: { xs: 1, md: selected ? 1 : 0.86 },
              transition: cssTransition("fast", "opacity"),
            }}
          >
            {hasLink ? <CardAction icon={<ExternalLink size={14} />} label="Open posting" short="Posting" dense={dense} hint="Open the job posting" onClick={() => open(job.link)} primary /> : null}
            {hasResume ? <CardAction icon={<FileText size={14} />} label="Resume" hint="Open the resume used for this job" onClick={() => open(job.resumeUrl)} /> : null}
            {hasSheet ? <CardAction icon={<Sheet size={14} />} label="Open in sheet" short="Sheet" dense={dense} hint="Open the row's spreadsheet" onClick={() => open(job.spreadsheetUrl)} /> : null}
            {!hasLink && !hasResume && !hasSheet ? (
              <Typography component="span" sx={{ fontSize: 12, color: t.textTertiary }}>No posting, resume or sheet link yet</Typography>
            ) : null}
          </Box>
        </Box>
      </Box>
    </Box>
  );
});

function JobId({ id }: { id: string }) {
  const t = useAssistantTokens();
  const [copied, setCopied] = useState(false);
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
      <Box component="span" sx={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11.5, color: t.textSecondary, fontWeight: 600 }}>
        {id}
      </Box>
      <Tooltip title={copied ? "Copied" : "Copy ID"} placement="top" enterDelay={400}>
        <IconButton
          size="small"
          aria-label={`Copy job ID ${id}`}
          onClick={async (event) => {
            event.stopPropagation();
            if (await copyText(id)) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            }
          }}
          sx={{ width: 22, height: 22, borderRadius: "6px", color: copied ? t.success : t.textTertiary }}
        >
          {copied ? <Check size={13} /> : <Copy size={12} />}
        </IconButton>
      </Tooltip>
    </Box>
  );
}

function CardAction({
  icon,
  label,
  short,
  dense = false,
  hint,
  onClick,
  primary = false,
}: {
  icon: ReactNode;
  label: string;
  /** Label used in dense cards and on phones. */
  short?: string;
  dense?: boolean;
  hint: string;
  onClick: () => void;
  primary?: boolean;
}) {
  const t = useAssistantTokens();
  return (
    <ButtonBase
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      tabIndex={-1}
      aria-label={hint}
      title={hint}
      sx={{
        height: 26,
        px: 1,
        gap: 0.625,
        whiteSpace: "nowrap",
        borderRadius: `${t.radius.control}px`,
        fontSize: 12,
        fontWeight: 600,
        fontFamily: "inherit",
        color: primary ? t.primaryStrong : t.textSecondary,
        bgcolor: primary ? t.primarySoft : "transparent",
        border: `1px solid ${primary ? "transparent" : t.divider}`,
        transition: cssTransition("instant", "background-color", "color", "border-color"),
        "&:hover": { bgcolor: primary ? t.primarySoft : t.subtle, color: primary ? t.primary : t.text },
        "&:active": { transform: "scale(.98)" },
        "&.Mui-focusVisible": { outline: `2px solid ${t.focusRing}`, outlineOffset: 1 },
      }}
    >
      {icon}
      {short && dense ? (
        short
      ) : short ? (
        <>
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{label}</Box>
          <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>{short}</Box>
        </>
      ) : (
        label
      )}
    </ButtonBase>
  );
}

function Timeline({ items, interviews }: { items: AssistantTimelineItem[]; interviews: AssistantInterview[] }) {
  const t = useAssistantTokens();
  return (
    <Box sx={{ mt: 1.25, pt: 1.25, borderTop: `1px dashed ${t.divider}` }}>
      <Typography sx={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", color: t.textTertiary, mb: 0.75 }}>
        Timeline
      </Typography>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.75 }}>
        {items.map((item, index) => (
          <Box component="li" key={`${item.status}-${item.at}`} sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: t.text }}>
            <Box
              aria-hidden
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                flexShrink: 0,
                bgcolor: index === items.length - 1 ? t.primary : t.dividerStrong,
                boxShadow: index === items.length - 1 ? `0 0 0 3px ${t.primarySoft}` : "none",
              }}
            />
            <Box component="span" sx={{ fontWeight: 600 }}>{item.status}</Box>
            <Box component="span" sx={{ color: t.textTertiary, ml: "auto", fontVariantNumeric: "tabular-nums" }}>{shortDate(item.at)}</Box>
          </Box>
        ))}
        {interviews.map((interview) => (
          <Box component="li" key={`${interview.title}-${interview.scheduledAt}`} sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: t.text }}>
            <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: "2px", flexShrink: 0, bgcolor: t.secondary }} />
            <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {interview.title || "Interview"} <Box component="span" sx={{ color: t.textTertiary }}>· {interview.status === "NotStarted" ? "scheduled" : interview.status.toLowerCase()}</Box>
            </Box>
            <Box component="span" sx={{ color: t.textTertiary, ml: "auto", fontVariantNumeric: "tabular-nums" }}>{shortDate(interview.scheduledAt)}</Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
