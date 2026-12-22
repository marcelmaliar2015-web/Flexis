import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { ExternalLink, ImageOff, KeyRound } from "lucide-react";
import { Bone, StatusChip } from "@/ui/page";
import { useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { AiModelSelect } from "@/features/aiKeys/AiModelSelect";
import { jobResumeStylePreviewUrl } from "@/shared/api/resume";
import { appPaths } from "@/shared/config/paths";
import { aiProviderNames, type AiProvider } from "@/shared/types/aiKeys";
import type { JobResumeModelDefaults, JobResumeStyle } from "@/shared/types/resume";

const defaultStyleId = 1;

const PreviewFrame = styled(Box)(({ theme }) => ({
  position: "relative",
  width: "100%",
  aspectRatio: "8.5 / 11",
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: 12,
  backgroundColor: "#fff",
  overflow: "hidden",
  boxShadow: theme.palette.mode === "dark" ? "0 12px 28px -12px rgba(0, 0, 0, 0.6)" : "0 12px 28px -14px rgba(15, 18, 34, 0.25)",
}));

type GenericResumeFieldsProps = {
  /** Key assigned on Settings → API keys, or null. */
  apiKeyId: string | null;
  apiKeyName: string | null;
  provider: AiProvider | null;
  model: string;
  prompt: string;
  resumeStyle: number | "";
  styles: JobResumeStyle[];
  modelDefaults: JobResumeModelDefaults | undefined;
  onModelChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onResumeStyleChange: (value: number | "") => void;
  disabled?: boolean;
  /** Replaces the Generic prompt field (used by Two step generation for its two prompts). */
  promptFields?: ReactNode;
};

export function GenericResumeFields({
  apiKeyId,
  apiKeyName,
  provider,
  model,
  prompt,
  resumeStyle,
  styles,
  modelDefaults,
  onModelChange,
  onPromptChange,
  onResumeStyleChange,
  disabled = false,
  promptFields,
}: GenericResumeFieldsProps) {
  const defaultModel = provider === "openai" ? modelDefaults?.openAiDefaultModel : modelDefaults?.anthropicDefaultModel;
  const previewStyle = resumeStyle === "" ? defaultStyleId : resumeStyle;
  const previewInfo = styles.find((item) => item.id === previewStyle);

  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={3} sx={{ alignItems: { xs: "stretch", md: "flex-start" } }}>
      <Stack spacing={2} sx={{ flex: 1, minWidth: 0, width: "100%" }}>
        {apiKeyId && provider ? (
          <Stack spacing={2}>
            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, p: 1.25, pl: 1.5, borderRadius: "10px", border: 1, borderColor: "divider", bgcolor: (theme) => theme.palette.surface.subtle }}>
              <Box sx={{ display: "inline-flex", color: "text.secondary" }}>
                <KeyRound size={16} />
              </Box>
              <Typography variant="body2" sx={{ fontWeight: 550 }}>API key</Typography>
              <StatusChip status={`${apiKeyName ?? "Assigned key"} (${aiProviderNames[provider]})`} tone="green" />
              <Box sx={{ flex: 1 }} />
              <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=api-keys`}>
                Change on API keys
              </Button>
            </Box>
            <AiModelSelect
              apiKeyId={apiKeyId}
              provider={provider}
              value={model}
              onChange={onModelChange}
              defaultModel={defaultModel}
              helperText={model.length === 0 ? "Default is the cost-effective model for this key." : "Used for this profile only."}
              disabled={disabled}
            />
          </Stack>
        ) : (
          <Alert
            severity="warning"
            action={
              <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=api-keys`}>
                Open API keys
              </Button>
            }
          >
            No API key is assigned to this profile. Assign one on Settings → API keys to generate resumes.
          </Alert>
        )}
        {promptFields ?? (
        <TextField
          label="Generic prompt"
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
          multiline
          minRows={8}
          maxRows={18}
          disabled={disabled}
          fullWidth
          placeholder={
            "Who the candidate is and how to tailor the resume, for example:\n"
            + "Full name, contact details, real work history with dates, education, and tone. "
            + "Each job description is added automatically, together with the JSON format to return."
          }
          helperText={
            prompt.toLowerCase().includes("{${jd}$}")
              ? "Template mode: {${JD}$} is replaced with each listing's company, position, and JD (labelled) and the prompt is sent as is. Optional: {${COMPANY}$}, {${POSITION}$}, {${LINK}$}."
              : "No {${JD}$} placeholder: the prompt is sent as instructions and Flexis adds the JD and its JSON format. Put {${JD}$} where the JD should go to send your prompt as is."
          }
        />
        )}
        <TextField
          select
          label="Resume style"
          value={resumeStyle}
          onChange={(event) => {
            const next = event.target.value;
            onResumeStyleChange(next === "" ? "" : Number(next));
          }}
          disabled={disabled}
          fullWidth
          helperText={previewInfo?.description}
        >
          <MenuItem value="">{`Default (${styles.find((item) => item.id === defaultStyleId)?.name ?? "Classic"})`}</MenuItem>
          {styles.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                <Box
                  component="img"
                  src={jobResumeStylePreviewUrl(item.id)}
                  alt=""
                  loading="lazy"
                  sx={{ width: 34, height: 44, objectFit: "cover", objectPosition: "top", border: 1, borderColor: "divider", bgcolor: "#fff" }}
                />
                <span>{`${item.id}. ${item.name}`}</span>
              </Stack>
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Stack spacing={1} sx={{ width: { xs: "100%", md: 260, lg: 300 }, maxWidth: { xs: 340, md: "none" }, flexShrink: 0, alignSelf: { xs: "center", md: "flex-start" } }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {`Preview: ${previewInfo ? previewInfo.name : "Classic"}`}
        </Typography>
        <StylePreview styleId={previewStyle} />
        <Typography variant="caption" color="textSecondary">
          Sample resume with made-up details.{" "}
          <Link href={jobResumeStylePreviewUrl(previewStyle)} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            Open full size
            <ExternalLink size={12} />
          </Link>
        </Typography>
      </Stack>
    </Stack>
  );
}

function StylePreview({ styleId }: { styleId: number }) {
  const [loaded, setLoaded] = useState<number | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  return (
    <PreviewFrame>
      {loaded !== styleId && failed !== styleId ? (
        <Stack role="status" aria-label="Loading preview" spacing={1.25} sx={{ position: "absolute", inset: 0, p: 2.5, bgcolor: "#fff" }}>
          <Bone width="55%" height={14} sx={{ background: "rgba(15,18,34,0.07)" }} />
          <Bone width="35%" height={8} sx={{ background: "rgba(15,18,34,0.05)" }} />
          {[92, 84, 88, 70, 90, 76, 86, 60].map((width, index) => (
            <Bone key={index} width={`${width}%`} height={7} sx={{ background: "rgba(15,18,34,0.05)" }} />
          ))}
        </Stack>
      ) : null}
      {failed === styleId ? (
        <Stack spacing={1} sx={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", p: 2, color: "#5b6078" }}>
          <ImageOff size={22} />
          <Typography variant="body2" sx={{ color: "#5b6078" }}>
            Preview could not be loaded.
          </Typography>
        </Stack>
      ) : null}
      <Box
        key={styleId}
        component="img"
        src={jobResumeStylePreviewUrl(styleId)}
        alt={`Resume style ${styleId} preview`}
        onLoad={() => setLoaded(styleId)}
        onError={() => setFailed(styleId)}
        sx={{ width: "100%", height: "100%", objectFit: "contain", display: failed === styleId ? "none" : "block" }}
      />
    </PreviewFrame>
  );
}
