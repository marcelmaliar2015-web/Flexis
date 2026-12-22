import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {contentQuery.isPending ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">
              Loading…
            </Typography>
          </Stack>
        ) : contentQuery.isError ? (
          <Alert severity="error">{userFacingError(contentQuery.error) ?? "Could not load the prompt."}</Alert>
        ) : content ? (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
              <Chip
                size="small"
                color={content.succeeded ? "success" : "error"}
                label={content.succeeded ? "Generated" : "Failed"}
              />
              <Chip size="small" variant="outlined" label={content.model} />
              {twoStep ? <Chip size="small" variant="outlined" label="Two step" /> : null}
              <Chip size="small" variant="outlined" label={`Style ${content.styleId}`} />
              <Chip
                size="small"
                variant="outlined"
                label={`${content.promptTokens.toLocaleString()} in / ${content.completionTokens.toLocaleString()} out tokens · ~$${content.estimatedCostUsd.toFixed(4)}${twoStep ? " (both steps)" : ""}`}
              />
              <Typography variant="body2" color="text.secondary">
                {formatDateTime(content.generatedAt, timeZone)}
              </Typography>
              {content.resumeUrl ? (
                <Link href={content.resumeUrl} target="_blank" rel="noopener noreferrer">
                  Resume PDF
                </Link>
              ) : null}
              {content.promptFileUrl ? (
                <Link href={content.promptFileUrl} target="_blank" rel="noopener noreferrer">
                  Prompt file in Drive
                </Link>
              ) : null}
            </Stack>
            {content.error ? <Alert severity={content.succeeded ? "warning" : "error"}>{content.error}</Alert> : null}
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
              <Tabs value={tab} onChange={(_event, value: ContentTab) => setTab(value)}>
                {twoStep ? <Tab label="Step 1 prompt" value="career-prompt" /> : null}
                {twoStep ? <Tab label="Step 1 reply" value="career-reply" /> : null}
                {twoStep ? <Tab label="Career text" value="career-text" /> : null}
                <Tab label={twoStep ? "Step 2 prompt" : "Prompt sent"} value="prompt" />
                <Tab label={twoStep ? "Step 2 reply" : "AI reply"} value="reply" />
                <Tab label="System prompt" value="system" />
              </Tabs>
              <Button size="small" variant="outlined" onClick={() => void copy()} disabled={text.length === 0}>
                {copied === tab ? "Copied" : "Copy"}
              </Button>
            </Stack>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 2,
                maxHeight: "60vh",
                overflow: "auto",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "monospace",
                fontSize: 13,
                bgcolor: "action.hover",
                borderRadius: 1,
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
          </Stack>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
