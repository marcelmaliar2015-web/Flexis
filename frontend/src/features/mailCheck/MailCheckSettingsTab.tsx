import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, CircleAlert, KeyRound, ListChecks, RotateCcw, Tags, Timer } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MailCheckMailboxCard } from "@/features/mailCheck/MailCheckMailboxCard";
import { PinDeleteAfterSelect } from "@/features/mailCheck/PinDeleteAfterSelect";
import { mailLabelTone } from "@/features/mailCheck/mailCheckParts";
import { errorMessage } from "@/features/mailCheck/mailCheckUi";
import { AiModelSelect } from "@/features/aiKeys/AiModelSelect";
import { Link as RouterLink } from "react-router-dom";
import { appPaths } from "@/shared/config/paths";
import {
  bumpMailCheckSettingsRevision,
  getMailCheckSettings,
  mailCheckModelsQueryKey,
  mailCheckNeedActionQueryKey,
  mailCheckSettingsQueryKey,
  updateMailCheckSettings,
} from "@/shared/api/mailCheck";
import {
  mailCheckAiProviderNames,
  mailCheckLabels,
  mailCheckMailboxActions,
  type MailCheckAiProvider,
  type MailCheckLabelSlug,
  type MailCheckMailboxAction,
} from "@/shared/types/mailCheck";
import { CardSkeleton, SaveBar, SectionCard, SegmentedControl, SettingRow, SettingRows, StatusChip } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";

const defaultModels: Record<MailCheckAiProvider, string> = {
  openai: "gpt-4.1-mini",
  anthropic: "claude-opus-5-5",
};

function buildLabelActions(
  source: Record<MailCheckLabelSlug, MailCheckMailboxAction> | undefined,
  defaults?: Record<MailCheckLabelSlug, MailCheckMailboxAction>,
): Record<MailCheckLabelSlug, MailCheckMailboxAction> {
  const next = {} as Record<MailCheckLabelSlug, MailCheckMailboxAction>;
  for (const item of mailCheckLabels) {
    next[item.slug] = source?.[item.slug] ?? defaults?.[item.slug] ?? "keep";
  }
  return next;
}

function buildNeedActionLabels(source: MailCheckLabelSlug[] | undefined): MailCheckLabelSlug[] {
  if (!source || source.length === 0) {
    return ["schedule", "assessment", "availability", "ai_interview", "code", "need_action"];
  }

  return source;
}

export function MailCheckSettingsTab() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const [openAiModel, setOpenAiModel] = useState(defaultModels.openai);
  const [claudeModel, setClaudeModel] = useState(defaultModels.anthropic);
  const [classifierPrompt, setClassifierPrompt] = useState("");
  const [labelActions, setLabelActions] = useState<Record<MailCheckLabelSlug, MailCheckMailboxAction>>(
    () => buildLabelActions(undefined),
  );
  const [pinDeleteAfter, setPinDeleteAfter] = useState<Partial<Record<MailCheckLabelSlug, number>>>({});
  const [needActionLabels, setNeedActionLabels] = useState<MailCheckLabelSlug[]>(() =>
    buildNeedActionLabels(undefined),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settingsQuery.data) {
      setOpenAiModel(settingsQuery.data.model);
      setClaudeModel(settingsQuery.data.anthropicModel);
      setClassifierPrompt(settingsQuery.data.classifierPrompt);
      setLabelActions(
        buildLabelActions(settingsQuery.data.labelActions, settingsQuery.data.defaultLabelActions),
      );
      setPinDeleteAfter(settingsQuery.data.pinDeleteAfterSeconds ?? {});
      setNeedActionLabels(buildNeedActionLabels(settingsQuery.data.needActionLabels));
    }
  }, [settingsQuery.data]);

  // The key (and so the provider) is assigned on Settings → API keys.
  const assignedKeyId = settingsQuery.data?.apiKeyId ?? null;
  const provider: MailCheckAiProvider = settingsQuery.data?.provider ?? "openai";
  const isClaude = provider === "anthropic";
  const providerName = mailCheckAiProviderNames[provider];
  const model = isClaude ? claudeModel : openAiModel;
  const setModel = isClaude ? setClaudeModel : setOpenAiModel;

  const saveMutation = useMutation({
    mutationFn: () => {
      return updateMailCheckSettings({
        model: openAiModel.trim(),
        anthropicModel: claudeModel.trim(),
        classifierPrompt: classifierPrompt.trim(),
        labelActions,
        // Only Pin labels keep a time; 0 tells the server "never".
        pinDeleteAfterSeconds: Object.fromEntries(
          mailCheckLabels.map((item) => [
            item.slug,
            labelActions[item.slug] === "pin" ? (pinDeleteAfter[item.slug] ?? 0) : 0,
          ]),
        ),
        needActionLabels,
      });
    },
    onSuccess: async (result) => {
      setOpenAiModel(result.model);
      setClaudeModel(result.anthropicModel);
      setClassifierPrompt(result.classifierPrompt);
      setLabelActions(buildLabelActions(result.labelActions, result.defaultLabelActions));
      setPinDeleteAfter(result.pinDeleteAfterSeconds ?? {});
      setNeedActionLabels(buildNeedActionLabels(result.needActionLabels));
      setFormError(null);
      setSaved(true);
      bumpMailCheckSettingsRevision(queryClient);
      await queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
      await queryClient.invalidateQueries({ queryKey: mailCheckModelsQueryKey });
      await queryClient.invalidateQueries({ queryKey: mailCheckNeedActionQueryKey });
    },
    onError: (error) => {
      setSaved(false);
      setFormError(errorMessage(error));
    },
  });

  const autoCheckMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      updateMailCheckSettings({
        autoCheckEnabled: enabled,
      }),
    onSuccess: async () => {
      setFormError(null);
      bumpMailCheckSettingsRevision(queryClient);
      await queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
    },
    onError: (error) => {
      setFormError(errorMessage(error));
    },
  });

  const settings = settingsQuery.data;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function submit() {
    if (model.trim().length === 0) {
      setSaved(false);
      setFormError("Choose a model.");
      return;
    }

    if (classifierPrompt.trim().length === 0) {
      setSaved(false);
      setFormError("Classifier prompt cannot be empty.");
      return;
    }

    if (needActionLabels.length === 0) {
      setSaved(false);
      setFormError("Choose at least one Need action label.");
      return;
    }

    saveMutation.mutate();
  }

  const theme = useTheme();
  // Unsaved changes: compare the form with what the server last returned.
  const baseline = useMemo(() => {
    if (!settings) return null;
    return JSON.stringify({
      model: settings.model,
      anthropicModel: settings.anthropicModel,
      classifierPrompt: settings.classifierPrompt,
      labelActions: buildLabelActions(settings.labelActions, settings.defaultLabelActions),
      pin: normalizePins(buildLabelActions(settings.labelActions, settings.defaultLabelActions), settings.pinDeleteAfterSeconds ?? {}),
      needActionLabels: [...buildNeedActionLabels(settings.needActionLabels)].sort(),
    });
  }, [settings]);
  const current = JSON.stringify({
    model: openAiModel,
    anthropicModel: claudeModel,
    classifierPrompt,
    labelActions,
    pin: normalizePins(labelActions, pinDeleteAfter),
    needActionLabels: [...needActionLabels].sort(),
  });
  const dirty = baseline !== null && baseline !== current;
  const [shake, setShake] = useState(0);
  const busy = saveMutation.isPending || settingsQuery.isLoading;

  function discard() {
    if (!settings) return;
    setOpenAiModel(settings.model);
    setClaudeModel(settings.anthropicModel);
    setClassifierPrompt(settings.classifierPrompt);
    setLabelActions(buildLabelActions(settings.labelActions, settings.defaultLabelActions));
    setPinDeleteAfter(settings.pinDeleteAfterSeconds ?? {});
    setNeedActionLabels(buildNeedActionLabels(settings.needActionLabels));
    setFormError(null);
  }

  if (settingsQuery.isPending) {
    return (
      <Box sx={{ display: "grid", gap: 2 }}>
        <CardSkeleton lines={3} />
        <CardSkeleton lines={4} />
        <CardSkeleton lines={6} />
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: "grid", gap: 2.5 }}>
      {formError ? (
        <Alert severity="error" onClose={() => setFormError(null)}>
          {formError}
        </Alert>
      ) : null}
      {saved && !formError && !dirty ? (
        <Alert severity="success" onClose={() => setSaved(false)}>
          Mail Check settings saved.
        </Alert>
      ) : null}
      {settingsQuery.isError ? <Alert severity="error">{errorMessage(settingsQuery.error) ?? "Mail Check settings could not be loaded."}</Alert> : null}

      <MailCheckMailboxCard />

      <SectionCard icon={<Timer size={17} />} title="Auto check" description="Classify new mail in the background on the server.">
        <SettingRows>
          <SettingRow
            title="Check new mail automatically"
            description={`Every ${settings?.autoCheckIntervalSeconds ?? 20} seconds, up to three messages per mailbox per run when more mail is waiting.`}
            control={
              <Switch
                checked={settings?.autoCheckEnabled ?? true}
                onChange={(event) => autoCheckMutation.mutate(event.target.checked)}
                disabled={autoCheckMutation.isPending || settingsQuery.isLoading}
                slotProps={{ input: { "aria-label": "Auto check" } }}
              />
            }
          />
        </SettingRows>
      </SectionCard>

      <SectionCard icon={<Bot size={17} />} title="AI model" description="Mail Check classifies mail with the API key assigned to it on Settings → API keys.">
        <Box sx={{ display: "grid", gap: 2 }}>
          {assignedKeyId ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap", p: 1.5, borderRadius: "10px", bgcolor: theme.palette.surface.subtle }}>
              <KeyRound size={16} />
              <Box sx={{ fontSize: 13.5, fontWeight: 600 }}>{settings?.apiKeyName ?? "Assigned key"}</Box>
              <StatusChip status={providerName} tone="green" />
              <Box sx={{ flex: 1 }} />
              <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=api-keys`}>
                Change on API keys
              </Button>
            </Box>
          ) : (
            <Alert
              severity="warning"
              action={
                <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=api-keys`}>
                  Open API keys
                </Button>
              }
            >
              No API key is assigned to Mail Check. Add a key and assign it on Settings → API keys.
            </Alert>
          )}
          {assignedKeyId ? (
            <Box sx={{ maxWidth: 480 }}>
              <AiModelSelect
                apiKeyId={assignedKeyId}
                provider={provider}
                value={model}
                onChange={(value) => {
                  setSaved(false);
                  setModel(value);
                }}
                label={`${providerName} model`}
                helperText={isClaude ? "claude-haiku-5-5 is the cheapest; claude-opus-5-5 is the most accurate." : "gpt-4.1-mini is a good low-cost choice."}
                disabled={saveMutation.isPending}
              />
            </Box>
          ) : null}
        </Box>
      </SectionCard>

      <SectionCard
        icon={<Tags size={17} />}
        title="Label actions"
        description="After the classifier picks a label, Flexis pins, trashes or keeps the mail."
        actions={
          <Button
            size="small"
            variant="text"
            startIcon={<RotateCcw size={14} />}
            disabled={busy}
            onClick={() => {
              setSaved(false);
              setLabelActions(buildLabelActions(settings?.defaultLabelActions));
              setPinDeleteAfter({});
            }}
          >
            Reset to defaults
          </Button>
        }
        flush
      >
        <Box sx={{ px: 2.5, py: 1.5, fontSize: 12.5, color: "text.secondary", borderBottom: `1px solid ${theme.palette.divider}` }}>
          Pin creates a mailbox label or category (Gmail also stars it, Outlook pins it to the top). Trash moves it to trash. Keep leaves it untouched. For Pin labels, "Delete after"
          trashes the mail once it was received longer ago than the time you pick; it is checked on every Mail Check run, so a deletion can come up to one run later.
        </Box>
        <Box component="ul" aria-label="Label actions" sx={{ listStyle: "none", m: 0, p: 0, "& > li + li": { borderTop: `1px solid ${theme.palette.divider}` } }}>
          {mailCheckLabels.map((item) => (
            <Box
              component="li"
              key={item.slug}
              sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(160px, 1fr) auto minmax(220px, 1.2fr)" }, alignItems: "center", gap: { xs: 1, md: 2 }, px: 2.5, py: 1.25 }}
            >
              <Box>
                <StatusChip status={item.name} tone={mailLabelTone(item.slug)} size="medium" />
              </Box>
              <SegmentedControl
                aria-label={`Action for ${item.name}`}
                value={labelActions[item.slug]}
                onChange={(value) => {
                  setSaved(false);
                  setLabelActions((currentActions) => ({ ...currentActions, [item.slug]: value as MailCheckMailboxAction }));
                }}
                options={mailCheckMailboxActions.map((action) => ({ value: action.value, label: action.label }))}
              />
              <Box sx={{ minHeight: 40, display: "flex", alignItems: "center" }}>
                {labelActions[item.slug] === "pin" ? (
                  <PinDeleteAfterSelect
                    seconds={pinDeleteAfter[item.slug] ?? 0}
                    disabled={saveMutation.isPending}
                    onChange={(seconds) => {
                      setSaved(false);
                      setPinDeleteAfter((currentPins) => ({ ...currentPins, [item.slug]: seconds }));
                    }}
                  />
                ) : (
                  <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>No automatic delete</Box>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      </SectionCard>

      <SectionCard
        icon={<CircleAlert size={17} />}
        title="Need action labels"
        description="Labels listed on the Need action tab (Pin or Keep). The tab badge counts matching mail across all mailboxes."
        actions={
          <Button
            size="small"
            variant="text"
            startIcon={<RotateCcw size={14} />}
            disabled={busy}
            onClick={() => {
              setSaved(false);
              setNeedActionLabels(buildNeedActionLabels(settings?.defaultNeedActionLabels));
            }}
          >
            Reset to defaults
          </Button>
        }
      >
        <Box role="group" aria-label="Need action labels" sx={{ display: "grid", gap: 0.5, gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
          {mailCheckLabels.map((item) => (
            <FormControlLabel
              key={item.slug}
              sx={{ m: 0, px: 1, py: 0.25, borderRadius: "8px", "&:hover": { bgcolor: theme.palette.surface.subtle } }}
              control={
                <Checkbox
                  size="small"
                  checked={needActionLabels.includes(item.slug)}
                  onChange={(event) => {
                    setSaved(false);
                    setNeedActionLabels((currentLabels) => {
                      if (event.target.checked) {
                        return [...currentLabels, item.slug];
                      }

                      return currentLabels.filter((slug) => slug !== item.slug);
                    });
                  }}
                  disabled={saveMutation.isPending}
                />
              }
              label={<Box sx={{ fontSize: 13.5 }}>{item.name}</Box>}
            />
          ))}
        </Box>
        {needActionLabels.length === 0 ? <Box sx={{ mt: 1, fontSize: 12.5, color: "error.main" }}>Choose at least one Need action label.</Box> : null}
      </SectionCard>

      <SectionCard
        icon={<ListChecks size={17} />}
        title="Classifier prompt"
        description="Flexis classifies one message at a time and expects JSON with a single label field."
        actions={
          <Button
            size="small"
            variant="text"
            startIcon={<RotateCcw size={14} />}
            disabled={busy}
            onClick={() => {
              setSaved(false);
              setClassifierPrompt(settings?.defaultClassifierPrompt ?? classifierPrompt);
            }}
          >
            Reset to default
          </Button>
        }
      >
        <TextField
          aria-label="Classifier prompt"
          value={classifierPrompt}
          onChange={(event) => {
            setSaved(false);
            setClassifierPrompt(event.target.value);
          }}
          multiline
          minRows={12}
          maxRows={24}
          fullWidth
          disabled={saveMutation.isPending}
          error={classifierPrompt.trim().length === 0}
          helperText={classifierPrompt.trim().length === 0 ? "Classifier prompt cannot be empty." : undefined}
          slotProps={{ input: { sx: { fontFamily: monoFamily, fontSize: 12.5, lineHeight: 1.6 } } }}
        />
      </SectionCard>

      <SaveBar
        open={dirty || saveMutation.isPending}
        saving={saveMutation.isPending}
        onDiscard={discard}
        shakeSignal={shake}
        onSave={() => {
          if (model.trim().length === 0 || classifierPrompt.trim().length === 0 || needActionLabels.length === 0) {
            setShake((value) => value + 1);
          }
          submit();
        }}
        saveLabel="Save Mail Check settings"
      />
    </Box>
  );
}

/** Pin delete times that matter (only Pin labels keep one; 0 = never). */
function normalizePins(actions: Record<MailCheckLabelSlug, MailCheckMailboxAction>, pins: Partial<Record<MailCheckLabelSlug, number>>) {
  return mailCheckLabels.map((item) => (actions[item.slug] === "pin" ? (pins[item.slug] ?? 0) : 0));
}
