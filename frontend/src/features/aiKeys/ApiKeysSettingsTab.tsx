import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { KeyRound, Pencil, Plus, Route, Trash2, Zap } from "lucide-react";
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
import { EmptyState, ErrorState, Field, LabeledControl, RowActionsMenu, SectionCard, StatusChip, TableEmptyRow, TableSkeleton } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";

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

  const srOnly = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" } as const;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <SectionCard
        flush
        icon={<KeyRound size={18} />}
        title="API keys"
        description="Save your Claude and OpenAI API keys once, with a name. Assign them to Mail Check and to resume generation below. Keys are stored encrypted and never shown again."
        actions={
          <Button startIcon={<Plus size={16} />} onClick={() => setEditor({ mode: "create" })}>
            Add key
          </Button>
        }
      >
        {boardQuery.isError ? (
          <ErrorState
            compact
            title="API keys could not be loaded"
            message={userFacingError(boardQuery.error) ?? "Could not load API keys."}
            onRetry={() => void boardQuery.refetch()}
            retrying={boardQuery.isFetching}
          />
        ) : boardQuery.isPending ? (
          <TableSkeleton rows={3} columns={4} />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Key</TableCell>
                  <TableCell align="left">Status</TableCell>
                  <TableCell align="left" sx={{ minWidth: 230 }}>Daily limit</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <Box component="span" sx={srOnly}>Actions</Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {keys.length === 0 ? (
                  <TableEmptyRow colSpan={4}>
                    <EmptyState
                      compact
                      icon={KeyRound}
                      title="No API keys yet"
                      description="Add a Claude or OpenAI key to use Mail Check and resume generation."
                      action={
                        <Button startIcon={<Plus size={16} />} onClick={() => setEditor({ mode: "create" })}>
                          Add key
                        </Button>
                      }
                    />
                  </TableEmptyRow>
                ) : (
                  keys.map((key) => {
                    const test = tests[key.id];
                    return (
                      <TableRow key={key.id} hover sx={{ verticalAlign: "top", "& > td": { py: 1.25 } }}>
                        <TableCell align="left">
                          <Typography sx={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap" }}>{key.name}</Typography>
                          <Typography sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
                            {aiProviderNames[key.provider]} ·{" "}
                            <Box component="span" sx={{ fontFamily: monoFamily }}>{key.hint}</Box>
                          </Typography>
                          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5, mt: 1 }}>
                            {key.usedBy.length === 0 ? (
                              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                                Not assigned
                              </Typography>
                            ) : (
                              key.usedBy.map((feature) => <StatusChip key={feature} status={feature} tone="indigo" plain />)
                            )}
                          </Box>
                        </TableCell>
                        <TableCell align="left" sx={{ maxWidth: 200 }}>
                          <Box sx={{ display: "grid", gap: 0.5, justifyItems: "start" }}>
                            {key.warning ? (
                              <Tooltip title={key.warning}>
                                <span><StatusChip status="Wrong key" tone="red" /></span>
                              </Tooltip>
                            ) : test === "running" ? (
                              <StatusChip status="Testing…" tone="sky" />
                            ) : test ? (
                              <Tooltip title={test.message}>
                                <span><StatusChip status={test.ok ? "Works" : "Rejected"} tone={test.ok ? "green" : "red"} /></span>
                              </Tooltip>
                            ) : (
                              <StatusChip status="Not tested" tone="gray" />
                            )}
                            {key.warning ? (
                              <Typography variant="caption" sx={{ color: "error.main" }}>
                                {key.warning}
                              </Typography>
                            ) : test && test !== "running" && !test.ok ? (
                              <Typography variant="caption" sx={{ color: "error.main" }}>
                                {test.message}
                              </Typography>
                            ) : null}
                          </Box>
                        </TableCell>
                        <TableCell align="left">
                          <DailyLimitCell
                            apiKey={key}
                            saving={limitMutation.isPending && limitMutation.variables?.id === key.id}
                            onSave={(enabled, usd) => limitMutation.mutate({ id: key.id, enabled, usd })}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <RowActionsMenu
                            label={`Actions for ${key.name}`}
                            actions={[
                              { id: "test", label: "Test key", icon: Zap, disabled: test === "running" || key.warning !== null, onSelect: () => void testKey(key) },
                              { id: "edit", label: "Edit", icon: Pencil, onSelect: () => setEditor({ mode: "edit", key }) },
                              { id: "delete", label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(key) },
                            ]}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Box>
        )}
      </SectionCard>

      <SectionCard
        flush
        icon={<Route size={18} />}
        title="Key assignments"
        description="Choose which key and model each feature uses. Each resume profile can use its own key and model. The model can also be changed on the Mail Check tab and on Job Application → Resume generation."
      >
        {boardQuery.isPending ? (
          <TableSkeleton rows={2} columns={4} />
        ) : board ? (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Used for</TableCell>
                  <TableCell align="left" sx={{ minWidth: 190 }}>API key</TableCell>
                  <TableCell align="left" sx={{ minWidth: 220 }}>Model</TableCell>
                  <TableCell align="left">Status</TableCell>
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
                {board.resumeProfiles.length === 0 ? (
                  <TableRow>
                    <TableCell align="left" colSpan={4} sx={{ borderBottom: 0 }}>
                      <Typography variant="body2" sx={{ color: "text.secondary" }}>
                        Resume generation rows appear here once you create profiles in Job Application → Profiles.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </Box>
        ) : null}
      </SectionCard>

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
        <Dialog open onClose={() => !deleteMutation.isPending && setDeleting(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete API key</DialogTitle>
          <DialogContent>
            <Box sx={{ display: "grid", gap: 1.5 }}>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {`Delete "${deleting.name}"? Flexis stops using it right away.`}
              </Typography>
              {deleting.usedBy.length > 0 ? (
                <Alert severity="warning">
                  {`It is used by ${deleting.usedBy.join(", ")}. They will have no key until you assign another one.`}
                </Alert>
              ) : null}
            </Box>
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
              Delete key
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Box>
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
    <TableRow hover>
      <TableCell align="left">
        {assignment.profileId === null ? (
          <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>Mail Check</Typography>
        ) : (
          <Box>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap" }}>{assignment.feature}</Typography>
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>Resume generation</Typography>
          </Box>
        )}
      </TableCell>
      <TableCell align="left">
        <Select
          size="small"
          displayEmpty
          value={value}
          onChange={(event) => onAssign(event.target.value === "" ? null : event.target.value)}
          disabled={saving}
          fullWidth
          inputProps={{ "aria-label": `API key for ${assignment.feature}` }}
        >
          <MenuItem value="">
            <Box component="span" sx={{ color: "text.secondary" }}>Not assigned</Box>
          </MenuItem>
          {keys.map((key) => (
            <MenuItem key={key.id} value={key.id}>
              {key.name}
              <Box component="span" sx={{ ml: 1, color: "text.secondary", fontSize: 12.5 }}>{aiProviderNames[key.provider]}</Box>
            </MenuItem>
          ))}
        </Select>
      </TableCell>
      <TableCell align="left">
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
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Assign a key first
          </Typography>
        )}
      </TableCell>
      <TableCell align="left" sx={{ maxWidth: 320 }}>
        {assignment.status === "ready" ? (
          <StatusChip status="Ready" tone="green" />
        ) : assignment.status === "problem" ? (
          <Tooltip title={assignment.detail ?? ""}>
            <span><StatusChip status="Key problem" tone="red" /></span>
          </Tooltip>
        ) : (
          <StatusChip status="No key" tone="amber" />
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
    <Dialog open onClose={() => !saveMutation.isPending && onClose()} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle>
          {editing ? `Edit "${editing.name}"` : "Add API key"}
          <Typography component="div" variant="body2" sx={{ color: "text.secondary", fontWeight: 400, mt: 0.5 }}>
            {editing ? "Rename the key, or paste a new one to replace it." : "The key is stored encrypted and never shown again."}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: "grid", gap: 2.5, pt: 0.5 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Field
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Claude main, OpenAI work"
              required
              autoFocus
              inputProps={{ maxLength: 80 }}
            />
            <LabeledControl label="Type" helper={typeLocked ? "Paste a new key to change the type." : undefined}>
              <Select
                size="small"
                value={provider}
                onChange={(event) => setProvider(event.target.value as AiProvider)}
                disabled={typeLocked}
                inputProps={{ "aria-label": "Type" }}
              >
                <MenuItem value="anthropic">Claude (Anthropic)</MenuItem>
                <MenuItem value="openai">OpenAI</MenuItem>
              </Select>
            </LabeledControl>
            <Field
              label={editing ? "New API key (optional)" : "API key"}
              type="password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              autoComplete="off"
              required={!editing}
              inputProps={{ spellCheck: false }}
              placeholder={
                editing ? `Leave blank to keep ${editing.hint}` : provider === "anthropic" ? "sk-ant-…" : "sk-…"
              }
              helper={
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
          </Box>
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
  const percent = apiKey.dailyLimitEnabled && apiKey.dailyLimitUsd > 0 ? Math.min(100, Math.round((spent / apiKey.dailyLimitUsd) * 100)) : null;
  return (
    <Box sx={{ display: "grid", gap: 0.75 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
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
            htmlInput: { min: 0.01, step: 0.5, "aria-label": `Daily limit amount for ${apiKey.name}`, style: { fontVariantNumeric: "tabular-nums" } },
            input: {
              startAdornment: <InputAdornment position="start">$</InputAdornment>,
              endAdornment: <InputAdornment position="end"><Box component="span" sx={{ fontSize: 12 }}>/day</Box></InputAdornment>,
            },
          }}
          sx={{ width: 132 }}
        />
      </Box>
      {apiKey.limitReached ? (
        <Tooltip title={`Flexis is not using this key until midnight (${apiKey.timeZone}). Raise or turn off the limit to continue now.`}>
          <span style={{ justifySelf: "start" }}><StatusChip status={`Limit reached · ${spentText} today`} tone="red" /></span>
        </Tooltip>
      ) : (
        <Box sx={{ display: "grid", gap: 0.5, maxWidth: 220 }}>
          {percent !== null ? (
            <Box
              role="meter"
              aria-label={`Daily limit used for ${apiKey.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              sx={{ height: 4, borderRadius: 2, bgcolor: "surface.subtle", overflow: "hidden" }}
            >
              <Box sx={{ height: "100%", width: `${percent}%`, borderRadius: 2, bgcolor: percent >= 80 ? "warning.main" : "primary.main", transition: "width 420ms cubic-bezier(.16,1,.3,1)" }} />
            </Box>
          ) : null}
          <Typography variant="caption" sx={{ color: apiKey.dailyLimitEnabled ? "text.secondary" : "text.disabled", fontVariantNumeric: "tabular-nums" }}>
            {spentText} spent today
            {apiKey.dailyLimitEnabled && apiKey.dailyLimitUsd > 0
              ? ` of $${apiKey.dailyLimitUsd.toFixed(2)} (${percent}%)`
              : " · no limit"}
          </Typography>
        </Box>
      )}
    </Box>
  );
}
