import InputAdornment from "@mui/material/InputAdornment";
import Switch from "@mui/material/Switch";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { userFacingError } from "@/shared/api/errors";
import {
  aiKeysQueryKey,
  assignMailCheckKey,
  assignResumeProfileKey,
  createAiKey,
  deleteAiKey,
  getAiKeyBoard,
  listAiKeyModels,
  updateAiKey,
} from "@/shared/api/aiKeys";
import { AiModelSelect } from "@/features/aiKeys/AiModelSelect";
import { mailCheckSettingsQueryKey } from "@/shared/api/mailCheck";
import { jobResumeQueryKey } from "@/shared/api/resume";
import {
  aiProviderNames,
  type AiApiKey,
  type AiApiKeyBoard,
  type AiKeyAssignment,
  type AiProvider,
} from "@/shared/types/aiKeys";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(3),
}));

type KeyEditor = { mode: "create" } | { mode: "edit"; key: AiApiKey };

type TestResult = { ok: boolean; message: string };

export function ApiKeysSettingsTab() {
  const queryClient = useQueryClient();
  const boardQuery = useQuery({ queryKey: aiKeysQueryKey, queryFn: getAiKeyBoard });
  const [editor, setEditor] = useState<KeyEditor | null>(null);
  const [deleting, setDeleting] = useState<AiApiKey | null>(null);
  const [tests, setTests] = useState<Record<string, TestResult | "running">>({});
  const [error, setError] = useState<string | null>(null);

  async function applyBoard(board: AiApiKeyBoard) {
    queryClient.setQueryData(aiKeysQueryKey, board);
    // Mail Check and Resume generation show the assigned key, so refresh them too.
    await queryClient.invalidateQueries({ queryKey: mailCheckSettingsQueryKey });
    await queryClient.invalidateQueries({ queryKey: jobResumeQueryKey });
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAiKey(id),
    onSuccess: async (board) => {
      setDeleting(null);
      setError(null);
      await applyBoard(board);
    },
    onError: (failure) => setError(userFacingError(failure)),
  });

  const limitMutation = useMutation({
    mutationFn: ({ id, enabled, usd }: { id: string; enabled: boolean; usd: number }) =>
      updateAiKey(id, { dailyLimitEnabled: enabled, dailyLimitUsd: usd }),
    onSuccess: async (board) => {
      setError(null);
      await applyBoard(board);
    },
    onError: (failure) => setError(userFacingError(failure)),
  });

  const assignMutation = useMutation({
    mutationFn: ({ profileId, apiKeyId, model }: { profileId: string | null; apiKeyId: string | null; model?: string }) =>
      profileId === null
        ? assignMailCheckKey(apiKeyId, model)
        : assignResumeProfileKey(profileId, apiKeyId, model),
    onSuccess: async (board) => {
      setError(null);
      await applyBoard(board);
    },
    onError: (failure) => setError(userFacingError(failure)),
  });

  async function testKey(key: AiApiKey) {
    setTests((current) => ({ ...current, [key.id]: "running" }));
    try {
      const result = await listAiKeyModels(key.id);
      setTests((current) => ({
        ...current,
        [key.id]: { ok: true, message: `Works · ${result.models.length} models available` },
      }));
    } catch (failure) {
      setTests((current) => ({
        ...current,
        [key.id]: { ok: false, message: userFacingError(failure) ?? "The key was rejected." },
      }));
    }
  }

  const board = boardQuery.data;
  const keys = board?.keys ?? [];
  const assignments = board ? [board.mailCheck, ...board.resumeProfiles] : [];

  return (
    <Stack spacing={4}>
      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {boardQuery.isError ? (
        <Alert severity="error">{userFacingError(boardQuery.error) ?? "Could not load API keys."}</Alert>
      ) : null}

      <Panel>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <Stack spacing={0.5}>
              <Typography variant="h6" component="h2">
                API keys
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Save your Claude and OpenAI API keys once, with a name. Assign them to Mail Check and to
                resume generation below. Keys are stored encrypted and never shown again.
              </Typography>
            </Stack>
            <Button onClick={() => setEditor({ mode: "create" })} sx={{ flexShrink: 0 }}>
              Add key
            </Button>
          </Stack>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Key</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Used by</TableCell>
                  <TableCell sx={{ minWidth: 250 }}>Daily limit</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {boardQuery.isPending ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography variant="body2" color="text.secondary">
                        Loading…
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : keys.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography variant="body2" color="text.secondary">
                        No API keys yet. Add a Claude or OpenAI key to use Mail Check and resume generation.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  keys.map((key) => {
                    const test = tests[key.id];
                    return (
                      <TableRow key={key.id}>
                        <TableCell>{key.name}</TableCell>
                        <TableCell>
                          <Chip size="small" variant="outlined" label={aiProviderNames[key.provider]} />
                        </TableCell>
                        <TableCell sx={{ fontFamily: "monospace", whiteSpace: "nowrap" }}>{key.hint}</TableCell>
                        <TableCell sx={{ maxWidth: 320 }}>
                          <Stack spacing={0.5}>
                            {key.warning ? (
                              <Tooltip title={key.warning}>
                                <Chip size="small" color="error" label="Wrong key" />
                              </Tooltip>
                            ) : test === "running" ? (
                              <Chip size="small" label="Testing…" />
                            ) : test ? (
                              <Tooltip title={test.message}>
                                <Chip size="small" color={test.ok ? "success" : "error"} label={test.ok ? "Works" : "Rejected"} />
                              </Tooltip>
                            ) : (
                              <Chip size="small" variant="outlined" label="Not tested" />
                            )}
                            {key.warning ? (
                              <Typography variant="caption" color="error">
                                {key.warning}
                              </Typography>
                            ) : test && test !== "running" && !test.ok ? (
                              <Typography variant="caption" color="error">
                                {test.message}
                              </Typography>
                            ) : null}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          {key.usedBy.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">
                              Not assigned
                            </Typography>
                          ) : (
                            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                              {key.usedBy.map((feature) => (
                                <Chip key={feature} size="small" label={feature} />
                              ))}
                            </Stack>
                          )}
                        </TableCell>
                        <TableCell>
                          <DailyLimitCell
                            apiKey={key}
                            saving={limitMutation.isPending && limitMutation.variables?.id === key.id}
                            onSave={(enabled, usd) => limitMutation.mutate({ id: key.id, enabled, usd })}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <Button
                            size="small"
                            variant="text"
                            disabled={test === "running" || key.warning !== null}
                            onClick={() => void testKey(key)}
                          >
                            Test
                          </Button>
                          <Button size="small" variant="text" onClick={() => setEditor({ mode: "edit", key })}>
                            Edit
                          </Button>
                          <Button size="small" variant="text" color="error" onClick={() => setDeleting(key)}>
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </Panel>

      <Panel>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Key assignments
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Choose which key and model each feature uses. Each resume profile can use its own key and
              model. The model can also be changed on the Mail Check tab and on Job Application → Resume
              generation.
            </Typography>
          </Stack>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Used for</TableCell>
                  <TableCell sx={{ minWidth: 240 }}>API key</TableCell>
                  <TableCell>Model</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {assignments.map((assignment) => (
                  <AssignmentRow
                    key={assignment.profileId ?? "mail-check"}
                    assignment={assignment}
                    keys={keys}
                    saving={
                      assignMutation.isPending
                      && assignMutation.variables?.profileId === assignment.profileId
                    }
                    onAssign={(apiKeyId) =>
                      assignMutation.mutate({ profileId: assignment.profileId, apiKeyId })
                    }
                    onModelChange={(model) =>
                      assignMutation.mutate({ profileId: assignment.profileId, apiKeyId: assignment.apiKeyId, model })
                    }
                  />
                ))}
                {board && board.resumeProfiles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <Typography variant="body2" color="text.secondary">
                        Resume generation rows appear here once you create profiles in Job Application → Profiles.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </Panel>

      {editor ? (
        <KeyEditorDialog
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={async (next) => {
            setEditor(null);
            await applyBoard(next);
          }}
        />
      ) : null}

      {deleting ? (
        <Dialog open onClose={() => setDeleting(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete API key</DialogTitle>
          <DialogContent>
            <Stack spacing={1}>
              <Typography variant="body2">{`Delete "${deleting.name}"?`}</Typography>
              {deleting.usedBy.length > 0 ? (
                <Alert severity="warning">
                  {`It is used by ${deleting.usedBy.join(", ")}. They will have no key until you assign another one.`}
                </Alert>
              ) : null}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button variant="text" onClick={() => setDeleting(null)} disabled={deleteMutation.isPending}>
              Cancel
            </Button>
            <Button
              color="error"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleting.id)}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function AssignmentRow({
  assignment,
  keys,
  saving,
  onAssign,
  onModelChange,
}: {
  assignment: AiKeyAssignment;
  keys: AiApiKey[];
  saving: boolean;
  onAssign: (apiKeyId: string | null) => void;
  onModelChange: (model: string) => void;
}) {
  const assignedKey = keys.find((key) => key.id === assignment.apiKeyId) ?? null;
  const value = assignedKey ? assignedKey.id : "";
  return (
    <TableRow>
      <TableCell>
        {assignment.profileId === null ? (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Mail Check
          </Typography>
        ) : (
          <Typography variant="body2">
            <Box component="span" sx={{ color: "text.secondary" }}>
              Resume ·{" "}
            </Box>
            {assignment.feature}
          </Typography>
        )}
      </TableCell>
      <TableCell>
        <TextField
          select
          size="small"
          value={value}
          onChange={(event) => onAssign(event.target.value === "" ? null : event.target.value)}
          disabled={saving}
          fullWidth
          slotProps={{ htmlInput: { "aria-label": `API key for ${assignment.feature}` } }}
        >
          <MenuItem value="">
            <em>Not assigned</em>
          </MenuItem>
          {keys.map((key) => (
            <MenuItem key={key.id} value={key.id}>
              {`${key.name} (${aiProviderNames[key.provider]})`}
            </MenuItem>
          ))}
        </TextField>
      </TableCell>
      <TableCell sx={{ minWidth: 240 }}>
        {assignedKey ? (
          <AiModelSelect
            apiKeyId={assignedKey.id}
            provider={assignedKey.provider}
            value={assignment.modelIsDefault ? "" : (assignment.model ?? "")}
            onChange={onModelChange}
            defaultModel={assignment.profileId === null ? undefined : (assignment.defaultModel ?? undefined)}
            label=""
            size="small"
            disabled={saving}
          />
        ) : (
          <Typography variant="body2" color="text.secondary">
            Assign a key first
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ maxWidth: 320 }}>
        {assignment.status === "ready" ? (
          <Chip size="small" color="success" label="Ready" />
        ) : assignment.status === "problem" ? (
          <Tooltip title={assignment.detail ?? ""}>
            <Chip size="small" color="error" label="Key problem" />
          </Tooltip>
        ) : (
          <Chip size="small" color="warning" variant="outlined" label="No key" />
        )}
      </TableCell>
    </TableRow>
  );
}

function KeyEditorDialog({
  editor,
  onClose,
  onSaved,
}: {
  editor: KeyEditor;
  onClose: () => void;
  onSaved: (board: AiApiKeyBoard) => Promise<void>;
}) {
  const editing = editor.mode === "edit" ? editor.key : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [provider, setProvider] = useState<AiProvider>(editing?.provider ?? "anthropic");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? updateAiKey(editing.id, {
            name: name.trim(),
            provider: secret.trim().length > 0 ? provider : null,
            key: secret.trim().length > 0 ? secret.trim() : null,
          })
        : createAiKey({ name: name.trim(), provider, key: secret.trim() }),
    onSuccess: async (board) => {
      setError(null);
      await onSaved(board);
    },
    onError: (failure) => setError(userFacingError(failure)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveMutation.mutate();
  }

  const typeLocked = editing !== null && secret.trim().length === 0;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle>{editing ? `Edit "${editing.name}"` : "Add API key"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Claude main, OpenAI work"
              required
              autoFocus
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />
            <TextField
              select
              label="Type"
              value={provider}
              onChange={(event) => setProvider(event.target.value as AiProvider)}
              disabled={typeLocked}
              helperText={typeLocked ? "Paste a new key to change the type." : undefined}
            >
              <MenuItem value="anthropic">Claude (Anthropic)</MenuItem>
              <MenuItem value="openai">OpenAI</MenuItem>
            </TextField>
            <TextField
              label={editing ? "New API key (optional)" : "API key"}
              type="password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              autoComplete="off"
              required={!editing}
              placeholder={
                editing ? `Leave blank to keep ${editing.hint}` : provider === "anthropic" ? "sk-ant-…" : "sk-…"
              }
              helperText={
                provider === "anthropic" ? (
                  <>
                    Claude keys start with sk-ant-. Press Test after saving to check it works. Create one at{" "}
                    <Link href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">
                      console.anthropic.com/settings/keys
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    Create one at{" "}
                    <Link href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">
                      platform.openai.com/api-keys
                    </Link>
                    .
                  </>
                )
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMutation.isPending}>
            {editing ? "Save" : "Add key"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/** Switch + amount. The amount saves when you leave the field or press Enter; the switch saves at once. */
function DailyLimitCell({
  apiKey,
  saving,
  onSave,
}: {
  apiKey: AiApiKey;
  saving: boolean;
  onSave: (enabled: boolean, usd: number) => void;
}) {
  const saved = apiKey.dailyLimitUsd > 0 ? String(apiKey.dailyLimitUsd) : "";
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? saved;
  const amount = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(amount) && amount >= 0.01 && amount <= 100000;

  function commit() {
    if (draft === null) return;
    if (valid && amount !== apiKey.dailyLimitUsd) {
      onSave(apiKey.dailyLimitEnabled, amount);
    }

    if (valid || !apiKey.dailyLimitEnabled) setDraft(null);
  }

  const spent = apiKey.spentTodayUsd;
  const spentText = `$${spent < 1 ? spent.toFixed(3) : spent.toFixed(2)}`;
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Switch
          size="small"
          checked={apiKey.dailyLimitEnabled}
          disabled={saving}
          onChange={(event) => {
            const usd = valid ? amount : apiKey.dailyLimitUsd > 0 ? apiKey.dailyLimitUsd : 5;
            setDraft(null);
            onSave(event.target.checked, usd);
          }}
          slotProps={{ input: { "aria-label": `Daily limit for ${apiKey.name}` } }}
        />
        <TextField
          size="small"
          type="number"
          placeholder="5.00"
          value={text}
          disabled={saving}
          error={draft !== null && !valid}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
          slotProps={{
            htmlInput: { min: 0.01, step: 0.5, "aria-label": `Daily limit amount for ${apiKey.name}` },
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
          }}
          sx={{ width: 120 }}
        />
        <Typography variant="caption" color="text.secondary">
          / day
        </Typography>
      </Stack>
      {apiKey.limitReached ? (
        <Tooltip title={`Flexis is not using this key until midnight (${apiKey.timeZone}). Raise or turn off the limit to continue now.`}>
          <Chip size="small" color="error" label={`Limit reached · ${spentText} today`} sx={{ alignSelf: "flex-start" }} />
        </Tooltip>
      ) : (
        <Typography variant="caption" color={apiKey.dailyLimitEnabled ? "text.secondary" : "text.disabled"}>
          {spentText} spent today
          {apiKey.dailyLimitEnabled && apiKey.dailyLimitUsd > 0
            ? ` of $${apiKey.dailyLimitUsd.toFixed(2)} (${Math.min(100, Math.round((spent / apiKey.dailyLimitUsd) * 100))}%)`
            : " · no limit"}
        </Typography>
      )}
    </Stack>
  );
}
