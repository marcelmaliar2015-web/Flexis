import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import FormLabel from "@mui/material/FormLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Switch from "@mui/material/Switch";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, FlaskConical, Sparkles } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { aiKeyModelsQueryKey, listAiKeyModels } from "@/shared/api/aiKeys";
import { transition } from "@/ui/motion";
import { Field } from "@/ui/page/Field";
import { SaveBar } from "@/ui/page/SaveBar";
import { SectionCard } from "@/ui/page/SectionCard";
import { StatusChip } from "@/ui/page/StatusChip";
import { assistantKeys, getAssistantSettings, testAssistant, updateAssistantSettings } from "@/features/assistant/api";
import { formatUsd } from "@/features/assistant/format";
import { useAssistantTokens } from "@/features/assistant/theme";
import type { AssistantSettings as Settings, AssistantSettingsUpdate, AssistantTestResult } from "@/features/assistant/types";

const providerNames: Record<string, string> = { anthropic: "Claude", openai: "OpenAI" };
const statusLabels: Record<Settings["status"], { label: string; tone: "green" | "gray" | "amber" | "red" }> = {
  ready: { label: "Ready", tone: "green" },
  disabled: { label: "Off", tone: "gray" },
  "no-key": { label: "Needs a key", tone: "amber" },
  problem: { label: "Needs attention", tone: "red" },
};

function toForm(settings: Settings): AssistantSettingsUpdate {
  return {
    enabled: settings.enabled,
    apiKeyId: settings.apiKeyId,
    model: settings.model || null,
    answerStyle: settings.answerStyle,
    maxResults: settings.maxResults,
    dailyMessageLimit: settings.dailyMessageLimit,
  };
}

/**
 * Settings → AI assistant (ADR 062). Group setting; editable with Integrations Edit, read-only otherwise.
 * Place it in the Settings page's "AI assistant" section.
 */
export function AssistantSettings() {
  const t = useAssistantTokens();
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: assistantKeys.settings, queryFn: getAssistantSettings });
  const [form, setForm] = useState<AssistantSettingsUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const limitId = useId();

  useEffect(() => {
    if (settings.data && form === null) {
      setForm(toForm(settings.data));
    }
  }, [settings.data, form]);

  const saved = settings.data ? toForm(settings.data) : null;
  const dirty = Boolean(form && saved && JSON.stringify(form) !== JSON.stringify(saved));
  const key = settings.data?.keys.find((item) => item.id === form?.apiKeyId) ?? null;
  const canEdit = settings.data?.canEdit ?? false;

  const models = useQuery({
    queryKey: aiKeyModelsQueryKey(key?.id ?? "none"),
    queryFn: () => listAiKeyModels(key!.id),
    enabled: Boolean(key && canEdit),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const save = useMutation({
    mutationFn: (update: AssistantSettingsUpdate) => updateAssistantSettings(update),
    onSuccess: (next) => {
      queryClient.setQueryData(assistantKeys.settings, next);
      void queryClient.invalidateQueries({ queryKey: assistantKeys.status });
      setForm(toForm(next));
      setError(null);
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Could not save the settings."),
  });

  const test = useMutation({ mutationFn: testAssistant });

  const defaultModel = key ? settings.data?.defaultModels[key.provider] ?? "" : "";
  const modelOptions = useMemo(() => {
    const ids = (models.data?.models ?? []).map((item) => ({ id: item.id, recommended: item.recommended }));
    const sorted = [...ids].sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.id.localeCompare(b.id));
    if (form?.model && !sorted.some((item) => item.id === form.model)) {
      sorted.unshift({ id: form.model, recommended: false });
    }
    return sorted;
  }, [models.data, form?.model]);

  if (settings.isLoading || !form || !settings.data) {
    return (
      <SectionCard title="AI assistant" icon={<Sparkles size={18} />}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, color: t.textSecondary, fontSize: 13 }}>
          <CircularProgress size={16} /> Loading assistant settings…
        </Box>
      </SectionCard>
    );
  }

  if (settings.isError) {
    return (
      <SectionCard title="AI assistant" icon={<Sparkles size={18} />}>
        <Alert severity="error">{settings.error instanceof Error ? settings.error.message : "Could not load the assistant settings."}</Alert>
      </SectionCard>
    );
  }

  const status = statusLabels[settings.data.status];
  const update = (patch: Partial<AssistantSettingsUpdate>) => setForm((current) => (current ? { ...current, ...patch } : current));

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <SectionCard
        title="AI assistant"
        icon={<Sparkles size={18} />}
        description="Ask AI in the floating assistant answers questions about this group's jobs with one of the group's AI keys. Search works without AI."
        actions={<StatusChip status={status.label} tone={status.tone} />}
      >
        <Box sx={{ display: "grid", gap: 3 }}>
          {!canEdit ? (
            <Alert severity="info" variant="outlined">
              You can view these settings. Changing them needs edit access to Integrations.
            </Alert>
          ) : null}
          {settings.data.statusDetail && settings.data.status !== "ready" ? (
            <Typography sx={{ fontSize: 13, color: t.textSecondary }}>{settings.data.statusDetail}</Typography>
          ) : null}

          <Row
            label="Turn on Ask AI"
            helper="Members with access to Job Application can ask questions. Every question is billed to the chosen key and counts toward its daily limit."
          >
            <Switch
              checked={form.enabled}
              onChange={(event) => update({ enabled: event.target.checked })}
              disabled={!canEdit}
              slotProps={{ input: { "aria-label": "Turn on Ask AI" } }}
            />
          </Row>

          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
            <Labeled label="AI key" helper="Keys are managed on Settings → API keys. The provider follows the key.">
              <Select
                size="small"
                displayEmpty
                value={form.apiKeyId ?? ""}
                disabled={!canEdit}
                onChange={(event) => update({ apiKeyId: event.target.value || null, model: null })}
                inputProps={{ "aria-label": "AI key" }}
              >
                <MenuItem value="">
                  <Box component="span" sx={{ color: t.textTertiary }}>Choose a key</Box>
                </MenuItem>
                {settings.data.keys.map((option) => (
                  <MenuItem key={option.id} value={option.id}>
                    {option.name}
                    <Box component="span" sx={{ ml: 1, color: t.textTertiary, fontSize: 12.5 }}>{providerNames[option.provider] ?? option.provider}</Box>
                  </MenuItem>
                ))}
              </Select>
            </Labeled>

            <Labeled
              label="Model"
              helper={
                key
                  ? models.isError
                    ? "Couldn't list this key's models; the default is used unless you pick one."
                    : `Default: ${defaultModel}, the newest general ${providerNames[key.provider]} model.`
                  : "Pick a key first."
              }
            >
              <Select
                size="small"
                displayEmpty
                value={form.model ?? ""}
                disabled={!canEdit || !key}
                onChange={(event) => update({ model: event.target.value || null })}
                inputProps={{ "aria-label": "Model" }}
                endAdornment={models.isFetching ? <CircularProgress size={14} sx={{ mr: 3 }} /> : undefined}
                MenuProps={{ slotProps: { paper: { sx: { maxHeight: 320 } } } }}
              >
                <MenuItem value="">Default{defaultModel ? ` (${defaultModel})` : ""}</MenuItem>
                {modelOptions.map((option) => (
                  <MenuItem key={option.id} value={option.id}>
                    {option.id}
                    {option.recommended ? <Box component="span" sx={{ ml: 1, color: t.textTertiary, fontSize: 12 }}>recommended</Box> : null}
                  </MenuItem>
                ))}
              </Select>
            </Labeled>
          </Box>

          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
            <Labeled label="Answer style" helper="Concise answers in 1–3 sentences; Detailed explains more.">
              <ToggleButtonGroup
                exclusive
                size="small"
                value={form.answerStyle}
                disabled={!canEdit}
                onChange={(_, value: "concise" | "detailed" | null) => value && update({ answerStyle: value })}
                aria-label="Answer style"
                sx={{ "& .MuiToggleButton-root": { px: 2, textTransform: "none", fontWeight: 600 } }}
              >
                <ToggleButton value="concise">Concise</ToggleButton>
                <ToggleButton value="detailed">Detailed</ToggleButton>
              </ToggleButtonGroup>
            </Labeled>

            <Labeled label={`Max results per answer: ${form.maxResults}`} helper="More results give fuller answers and cost a little more.">
              <Slider
                value={form.maxResults}
                min={5}
                max={20}
                step={1}
                marks={[{ value: 5, label: "5" }, { value: 10, label: "10" }, { value: 20, label: "20" }]}
                disabled={!canEdit}
                onChange={(_, value) => update({ maxResults: value as number })}
                aria-label="Max results per answer"
                sx={{ mx: 1, width: "calc(100% - 16px)" }}
              />
            </Labeled>
          </Box>

          <Box sx={{ maxWidth: { md: "calc(50% - 10px)" } }}>
            <Field
              id={limitId}
              label="Daily questions per member"
              helper="Leave empty for no limit. Resets at midnight in the group's time zone."
              type="number"
              size="small"
              placeholder="No limit"
              disabled={!canEdit}
              value={form.dailyMessageLimit ?? ""}
              onChange={(event) => {
                const raw = event.target.value.trim();
                const value = raw === "" ? null : Math.max(1, Math.min(1000, Math.round(Number(raw))));
                update({ dailyMessageLimit: Number.isFinite(value) ? value : null });
              }}
              inputProps={{ min: 1, max: 1000 }}
            />
          </Box>

          {error ? <Alert severity="error">{error}</Alert> : null}
        </Box>
      </SectionCard>

      <SectionCard
        title="Test assistant"
        icon={<FlaskConical size={18} />}
        description="Runs a sample question with the saved settings (also while Ask AI is off) and shows the answer, latency and estimated cost."
        actions={
          <Button
            variant="outlined"
            size="small"
            onClick={() => test.mutate()}
            disabled={!canEdit || test.isPending || dirty || !settings.data.apiKeyId}
            startIcon={test.isPending ? <CircularProgress size={14} /> : <FlaskConical size={15} />}
          >
            {test.isPending ? "Testing…" : "Test assistant"}
          </Button>
        }
      >
        {dirty ? (
          <Typography sx={{ fontSize: 13, color: t.textSecondary }}>Save your changes first; the test uses the saved settings.</Typography>
        ) : !settings.data.apiKeyId ? (
          <Typography sx={{ fontSize: 13, color: t.textSecondary }}>Choose an AI key to run a test.</Typography>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            {test.data ? (
              <motion.div key="result" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: transition.base }}>
                <TestResult result={test.data} />
              </motion.div>
            ) : test.isError ? (
              <Alert severity="error">{test.error instanceof Error ? test.error.message : "The test failed."}</Alert>
            ) : (
              <Typography sx={{ fontSize: 13, color: t.textSecondary }}>
                Sample question: “How many jobs did I apply to in the last 7 days? Name the most recent one.”
              </Typography>
            )}
          </AnimatePresence>
        )}
      </SectionCard>

      <SaveBar
        open={dirty && canEdit}
        saving={save.isPending}
        onDiscard={() => {
          setForm(saved);
          setError(null);
        }}
        onSave={() => form && save.mutate(form)}
        saveDisabled={form.enabled && !form.apiKeyId}
      />
    </Box>
  );
}

function TestResult({ result }: { result: AssistantTestResult }) {
  const t = useAssistantTokens();
  if (!result.ok) {
    return <Alert severity="warning">{result.error ?? "The assistant did not answer."}</Alert>;
  }
  const stats: [string, string][] = [
    ["Latency", `${(result.latencyMs / 1000).toFixed(1)} s`],
    ["Model", result.model],
    ["Tokens", `${result.inputTokens.toLocaleString()} in · ${result.outputTokens.toLocaleString()} out`],
    ["Est. cost", formatUsd(result.costUsd)],
    ["Tool calls", String(result.toolCalls)],
  ];
  return (
    <Box sx={{ display: "grid", gap: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: t.success, fontSize: 13.5, fontWeight: 600 }}>
        <CircleCheck size={16} /> The assistant answered.
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(5, auto)" }, gap: 2, justifyContent: "start" }}>
        {stats.map(([label, value]) => (
          <Box key={label}>
            <Typography sx={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", color: t.textTertiary }}>{label}</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: t.text, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
          </Box>
        ))}
      </Box>
      <Box sx={{ p: 1.5, borderRadius: "10px", bgcolor: t.subtle, border: `1px solid ${t.divider}`, fontSize: 13.5, color: t.text, whiteSpace: "pre-wrap" }}>
        {result.answer || "(empty answer)"}
      </Box>
    </Box>
  );
}

function Row({ label, helper, children }: { label: string; helper: string; children: ReactNode }) {
  const t = useAssistantTokens();
  return (
    <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 3 }}>
      <Box>
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: t.text }}>{label}</Typography>
        <Typography sx={{ fontSize: 13, color: t.textSecondary, mt: 0.25, maxWidth: 560 }}>{helper}</Typography>
      </Box>
      {children}
    </Box>
  );
}

function Labeled({ label, helper, children }: { label: string; helper?: string; children: ReactNode }) {
  const t = useAssistantTokens();
  return (
    <Box sx={{ display: "grid", gap: "6px", alignContent: "start" }}>
      <FormLabel sx={{ fontSize: 13.5, fontWeight: 600, color: t.text }}>{label}</FormLabel>
      {children}
      {helper ? <Typography sx={{ fontSize: 12.5, color: t.textSecondary }}>{helper}</Typography> : null}
    </Box>
  );
}
