import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Link from "@mui/material/Link";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, FileCode2, FileText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { Bone, ErrorState, StatusChip } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";
import { userFacingError } from "@/shared/api/errors";
import { getJobResumeContent } from "@/shared/api/resume";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

type ResumeContentDialogProps = {
  profileId: string;
  listingKey: string;
  title: string;
  onClose: () => void;
};

type ContentTab = "career-prompt" | "career-reply" | "career-text" | "prompt" | "reply" | "system";

/** Shows the full prompt Flexis sent for a listing's resume and the AI's raw reply. */
export function ResumeContentDialog({ profileId, listingKey, title, onClose }: ResumeContentDialogProps) {
  const timeZone = useTimeZone();
  const [tab, setTab] = useState<ContentTab>("prompt");
  const [copied, setCopied] = useState<ContentTab | null>(null);
  const contentQuery = useQuery({
    queryKey: ["job-application", "resume", "content", profileId, listingKey],
    queryFn: () => getJobResumeContent(profileId, listingKey),
  });
  const content = contentQuery.data;
  const twoStep = content?.careerPrompt != null;
  const text = !content
    ? ""
    : {
        "career-prompt": content.careerPrompt ?? "",
        "career-reply": content.careerResponse ?? "",
        "career-text": content.careerText ?? "",
        prompt: content.userPrompt,
        reply: content.response,
        system: content.systemPrompt,
      }[tab];

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tab);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg">
      <DialogHeading icon={FileCode2} title={title} description="The full prompt Flexis sent for this listing's resume and the AI's raw reply." onClose={onClose} />
      <DialogContent>
        {contentQuery.isPending ? (
          <Box role="status" aria-label="Loading prompt" sx={{ display: "grid", gap: 1.5 }}>
            <Box sx={{ display: "flex", gap: 1 }}>
              {[80, 120, 70, 90].map((width, index) => (
                <Bone key={index} width={width} height={22} radius={6} />
              ))}
            </Box>
            <Bone height={36} radius={8} />
            <Bone height={280} radius={10} />
          </Box>
        ) : contentQuery.isError ? (
          <ErrorState
            compact
            title="Couldn't load the prompt"
            message={userFacingError(contentQuery.error) ?? "Could not load the prompt."}
            onRetry={() => void contentQuery.refetch()}
            retrying={contentQuery.isFetching}
          />
        ) : content ? (
          <Box sx={{ display: "grid", gap: 2 }}>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
              <StatusChip status={content.succeeded ? "Generated" : "Failed"} tone={content.succeeded ? "green" : "red"} />
              <MetaTag>{content.model}</MetaTag>
              {twoStep ? <MetaTag>Two step</MetaTag> : null}
              <MetaTag>{`Style ${content.styleId}`}</MetaTag>
              <MetaTag>
                {`${content.promptTokens.toLocaleString()} in / ${content.completionTokens.toLocaleString()} out tokens · ~$${content.estimatedCostUsd.toFixed(4)}${twoStep ? " (both steps)" : ""}`}
              </MetaTag>
              <Typography variant="body2" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                {formatDateTime(content.generatedAt, timeZone)}
              </Typography>
              <Box sx={{ flex: 1 }} />
              {content.resumeUrl ? (
                <Link href={content.resumeUrl} target="_blank" rel="noopener noreferrer" sx={linkSx}>
                  <FileText size={14} /> Resume PDF
                </Link>
              ) : null}
              {content.promptFileUrl ? (
                <Link href={content.promptFileUrl} target="_blank" rel="noopener noreferrer" sx={linkSx}>
                  <ExternalLink size={14} /> Prompt file in Drive
                </Link>
              ) : null}
            </Box>
            {content.error ? <Alert severity={content.succeeded ? "warning" : "error"}>{content.error}</Alert> : null}
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, borderBottom: 1, borderColor: "divider", minWidth: 0 }}>
              <Tabs value={tab} onChange={(_event, value: ContentTab) => setTab(value)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile sx={{ flex: 1, minWidth: 0, borderBottom: 0, minHeight: 40, "& .MuiTab-root": { minHeight: 40 } }}>
                {twoStep ? <Tab label="Step 1 prompt" value="career-prompt" /> : null}
                {twoStep ? <Tab label="Step 1 reply" value="career-reply" /> : null}
                {twoStep ? <Tab label="Career text" value="career-text" /> : null}
                <Tab label={twoStep ? "Step 2 prompt" : "Prompt sent"} value="prompt" />
                <Tab label={twoStep ? "Step 2 reply" : "AI reply"} value="reply" />
                <Tab label="System prompt" value="system" />
              </Tabs>
              <Button
                size="small"
                variant="outlined"
                onClick={() => void copy()}
                disabled={text.length === 0}
                startIcon={copied === tab ? <Check size={14} /> : <Copy size={14} />}
                sx={{ flexShrink: 0, minWidth: 88 }}
              >
                {copied === tab ? "Copied" : "Copy"}
              </Button>
            </Box>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 2,
                maxHeight: "60vh",
                overflow: "auto",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: monoFamily,
                fontSize: 12.5,
                lineHeight: 1.6,
                bgcolor: (theme) => theme.palette.surface.subtle,
                border: 1,
                borderColor: "divider",
                borderRadius: "10px",
                color: text.length > 0 ? "text.primary" : "text.secondary",
              }}
            >
              {text.length > 0
                ? text
                : tab === "reply" || tab === "career-reply"
                  ? "No reply was received."
                  : twoStep && (tab === "prompt" || tab === "career-text")
                    ? "Not reached: step 1 did not finish."
                    : "(empty)"}
            </Box>
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

const linkSx = { display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 13.5, fontWeight: 550 } as const;

function MetaTag({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", height: 22, px: 1, borderRadius: "6px", fontSize: 12, fontWeight: 550, color: "text.secondary", border: 1, borderColor: "divider", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      {children}
    </Box>
  );
}
