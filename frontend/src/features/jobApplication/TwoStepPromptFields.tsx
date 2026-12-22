import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Braces } from "lucide-react";
import { monoFamily } from "@/ui/theme/tokens";

const jdToken = "{${JD}$}";
const careerToken = "{${Career}$}";

const careerFormat = `{
  "career": [
    {
      "company": "string | null",
      "start_date": "string | null",
      "end_date": "string | null",
      "role": "string | null",
      "description": "string | null"
    }
  ]
}`;

type TwoStepPromptFieldsProps = {
  careerPrompt: string;
  resumePrompt: string;
  onCareerPromptChange: (value: string) => void;
  onResumePromptChange: (value: string) => void;
  disabled?: boolean;
};

const has = (prompt: string, token: string) => prompt.toLowerCase().includes(token.toLowerCase());

/** Two step generation: step 1 writes the career list, step 2 writes the resume from the JD and that career. */
export function TwoStepPromptFields({
  careerPrompt,
  resumePrompt,
  onCareerPromptChange,
  onResumePromptChange,
  disabled = false,
}: TwoStepPromptFieldsProps) {
  const careerMissingJd = careerPrompt.trim().length > 0 && !has(careerPrompt, jdToken);
  const resumeMissingCareer = resumePrompt.trim().length > 0 && !has(resumePrompt, careerToken);
  return (
    <Stack spacing={2}>
      <TextField
        label="Step 1 prompt (career)"
        value={careerPrompt}
        onChange={(event) => onCareerPromptChange(event.target.value)}
        multiline
        minRows={8}
        maxRows={18}
        disabled={disabled}
        fullWidth
        error={careerMissingJd}
        placeholder={`Instructions for writing the career list for this job. Put ${jdToken} where the job description goes.`}
        helperText={
          careerMissingJd
            ? `Add ${jdToken} where the job description goes.`
            : `${jdToken} is replaced with each listing's company, position, and JD, each labelled (optional: {\${COMPANY}$}, {\${POSITION}$}, {\${LINK}$}). The reply must be the career JSON below.`
        }
      />
      <Box sx={{ borderRadius: "10px", border: 1, borderColor: "divider", bgcolor: (theme) => theme.palette.surface.subtle, p: 1.5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1, color: "text.secondary" }}>
          <Braces size={15} />
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Step 1 reply format. Flexis turns it into readable text (company, role, dates, description per job) for{" "}
            <Box component="code" sx={{ fontFamily: monoFamily, fontSize: 12, color: "text.primary" }}>{careerToken}</Box>:
          </Typography>
        </Box>
        <Box component="pre" sx={{ m: 0, fontFamily: monoFamily, fontSize: 12, lineHeight: 1.5, whiteSpace: "pre-wrap", color: "text.primary" }}>
          {careerFormat}
        </Box>
      </Box>
      <TextField
        label="Step 2 prompt (resume)"
        value={resumePrompt}
        onChange={(event) => onResumePromptChange(event.target.value)}
        multiline
        minRows={8}
        maxRows={18}
        disabled={disabled}
        fullWidth
        error={resumeMissingCareer}
        placeholder={`Resume instructions. Put ${jdToken} where the job description goes and ${careerToken} where the career from step 1 goes.`}
        helperText={
          resumeMissingCareer
            ? `Add ${careerToken} where the career from step 1 goes.`
            : `${jdToken} (company, position, JD) and ${careerToken} are filled in and the prompt is sent as is. The reply is the same resume JSON as Generic.`
        }
      />
    </Stack>
  );
}
