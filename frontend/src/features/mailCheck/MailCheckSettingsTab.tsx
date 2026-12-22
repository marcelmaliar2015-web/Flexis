import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheckMailboxCard } from "@/features/mailCheck/MailCheckMailboxCard";
import { PinDeleteAfterSelect } from "@/features/mailCheck/PinDeleteAfterSelect";
import { Panel } from "@/features/mailCheck/mailCheckLayout";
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

  return (
    <Stack spacing={2}>
      {formError ? <Alert severity="error">{formError}</Alert> : null}
      {saved && !formError ? <Alert severity="success">Mail Check settings saved.</Alert> : null}
      <MailCheckMailboxCard />
      <Panel>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Auto check
            </Typography>
            <Typography variant="body2" color="text.secondary">
              When enabled, Flexis checks new mail every {settings?.autoCheckIntervalSeconds ?? 20}{" "}
              seconds while the Mail Check page is visible. Each run classifies up to three messages
              per mailbox when more mail is waiting.
            </Typography>
          </Stack>
          <FormControlLabel
            control={
              <Switch
                checked={settings?.autoCheckEnabled ?? true}
                onChange={(event) => autoCheckMutation.mutate(event.target.checked)}
                disabled={autoCheckMutation.isPending || settingsQuery.isLoading}
              />
            }
            label={settings?.autoCheckEnabled ? "Enabled" : "Disabled"}
          />
        </Stack>
      </Panel>
      <Panel>
        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2}>
            <Stack spacing={0.5}>
              <Typography variant="h6" component="h2">
                AI model
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Mail Check classifies mail with the API key assigned to it on Settings → API keys.
                Pick the model here.
              </Typography>
            </Stack>
            {assignedKeyId ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Typography variant="body2">API key:</Typography>
                <Chip color="success" label={`${settings?.apiKeyName ?? "Assigned key"} (${providerName})`} />
                <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=api-keys`}>
                  Change on API keys
                </Button>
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
                No API key is assigned to Mail Check. Add a key and assign it on Settings → API keys.
              </Alert>
            )}
            {assignedKeyId ? (
              <AiModelSelect
                apiKeyId={assignedKeyId}
                provider={provider}
                value={model}
                onChange={(value) => {
                  setSaved(false);
                  setModel(value);
                }}
                label={`${providerName} model`}
                helperText={
                  isClaude
                    ? "claude-haiku-5-5 is the cheapest; claude-opus-5-5 is the most accurate."
                    : "gpt-4.1-mini is a good low-cost choice."
                }
                disabled={saveMutation.isPending}
              />
            ) : null}
            <Stack direction="row" spacing={1}>
              <Button
                type="submit"
                disabled={saveMutation.isPending || settingsQuery.isLoading}
                loading={saveMutation.isPending}
              >
                Save
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Panel>
      <Panel>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Label actions
            </Typography>
            <Typography variant="body2" color="text.secondary">
              After the classifier picks a label, Flexis applies pin, trash, or keep. Pin creates a
              mailbox label or category; Gmail also stars the message. Outlook also pins to the top of the inbox. Trash moves it to trash.
              Keep leaves the message untouched. For Pin labels, "Delete pinned mail after" moves the mail
              to trash once it was received longer ago than the time you pick (days, hours, minutes and
              seconds with Custom). It is checked on every Mail Check run (about every 20 seconds while
              auto-check is on), so a deletion can come up to one run later than the exact time.
            </Typography>
          </Stack>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Label</TableCell>
                  <TableCell align="left">Action</TableCell>
                  <TableCell align="left">Delete pinned mail after</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {mailCheckLabels.map((item) => (
                  <TableRow key={item.slug}>
                    <TableCell align="left">{item.name}</TableCell>
                    <TableCell align="left">
                      <FormControl size="small" sx={{ minWidth: 140 }}>
                        <Select
                          value={labelActions[item.slug]}
                          onChange={(event) => {
                            setSaved(false);
                            setLabelActions((current) => ({
                              ...current,
                              [item.slug]: event.target.value as MailCheckMailboxAction,
                            }));
                          }}
                          disabled={saveMutation.isPending}
                        >
                          {mailCheckMailboxActions.map((action) => (
                            <MenuItem key={action.value} value={action.value}>
                              {action.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell align="left">
                      {labelActions[item.slug] === "pin" ? (
                        <PinDeleteAfterSelect
                          seconds={pinDeleteAfter[item.slug] ?? 0}
                          disabled={saveMutation.isPending}
                          onChange={(seconds) => {
                            setSaved(false);
                            setPinDeleteAfter((current) => ({ ...current, [item.slug]: seconds }));
                          }}
                        />
                      ) : (
                        <Typography variant="body2" color="text.disabled">
                          —
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack direction="row" spacing={1}>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => {
                setSaved(false);
                setLabelActions(buildLabelActions(settings?.defaultLabelActions));
                setPinDeleteAfter({});
              }}
            >
              Reset to defaults
            </Button>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save actions
            </Button>
          </Stack>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Need action labels
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Choose which classifier labels appear on the Need action tab. Matching labeled mail is
              listed whether the label action is Pin or Keep. Need Action defaults to Keep and is
              included here so ambiguous or important-decision mail stays visible. The tab badge
              counts matching messages across all connected mailboxes.
            </Typography>
          </Stack>
          <FormGroup>
            {mailCheckLabels.map((item) => (
              <FormControlLabel
                key={item.slug}
                control={
                  <Checkbox
                    checked={needActionLabels.includes(item.slug)}
                    onChange={(event) => {
                      setSaved(false);
                      setNeedActionLabels((current) => {
                        if (event.target.checked) {
                          return [...current, item.slug];
                        }

                        return current.filter((slug) => slug !== item.slug);
                      });
                    }}
                    disabled={saveMutation.isPending}
                  />
                }
                label={item.name}
              />
            ))}
          </FormGroup>
          <Stack direction="row" spacing={1}>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => {
                setSaved(false);
                setNeedActionLabels(buildNeedActionLabels(settings?.defaultNeedActionLabels));
              }}
            >
              Reset to defaults
            </Button>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save Need action
            </Button>
          </Stack>
        </Stack>
      </Panel>
      <Panel>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Classifier prompt
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Flexis classifies one message at a time and expects JSON with a single label field.
              Edit the prompt here to refine how messages are labeled before actions run.
            </Typography>
          </Stack>
          <TextField
            label="Prompt"
            value={classifierPrompt}
            onChange={(event) => {
              setSaved(false);
              setClassifierPrompt(event.target.value);
            }}
            multiline
            minRows={12}
            maxRows={24}
            disabled={saveMutation.isPending}
          />
          <Stack direction="row" spacing={1}>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => {
                setSaved(false);
                setClassifierPrompt(settings?.defaultClassifierPrompt ?? classifierPrompt);
              }}
            >
              Reset to default
            </Button>
            <Button
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save prompt
            </Button>
          </Stack>
        </Stack>
      </Panel>
    </Stack>
  );
}
