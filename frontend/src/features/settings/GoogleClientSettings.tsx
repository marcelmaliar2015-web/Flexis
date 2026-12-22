import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Cloud, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ConfirmDialog, DialogHeading, MutedText } from "@/features/settings/adminUi";
import { userFacingError } from "@/shared/api/errors";
import {
  createGoogleClient,
  deleteGoogleClient,
  googleClientQueryKey,
  googleClientsQueryKey,
  googleConnectionQueryKey,
  listGoogleClients,
  moveGoogleClient,
  updateGoogleClient,
} from "@/shared/api/google";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import type { GoogleClientItem, SaveGoogleClientRequest } from "@/shared/types/google";
import { ErrorState, Field, RowActionsMenu, SectionCard, StatusChip, TableSkeleton } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";

type ClientEditor = { mode: "create" } | { mode: "edit"; item: GoogleClientItem };

function maskClientId(clientId: string): string {
  return clientId.length > 28 ? `${clientId.slice(0, 18)}…${clientId.slice(-10)}` : clientId;
}

export function GoogleClientSettings() {
  const queryClient = useQueryClient();
  const clientsQuery = useQuery({
    queryKey: googleClientsQueryKey,
    queryFn: listGoogleClients,
  });
  const [editor, setEditor] = useState<ClientEditor | null>(null);
  const [toDelete, setToDelete] = useState<GoogleClientItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshClients() {
    await queryClient.invalidateQueries({ queryKey: googleClientsQueryKey });
    await queryClient.invalidateQueries({ queryKey: googleClientQueryKey });
    await queryClient.invalidateQueries({ queryKey: googleConnectionQueryKey });
  }

  const moveMutation = useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: "Up" | "Down" }) => moveGoogleClient(id, direction),
    onSuccess: async () => {
      setError(null);
      await refreshClients();
    },
    onError: (caught) => setError(userFacingError(caught)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteGoogleClient(id),
    onSuccess: async () => {
      setError(null);
      setToDelete(null);
      await refreshClients();
    },
    onError: (caught) => {
      setToDelete(null);
      setError(userFacingError(caught));
    },
  });

  const clients = clientsQuery.data ?? [];
  const canEdit = usePermissions().canEdit("Integrations");
  const busy = !canEdit || moveMutation.isPending || deleteMutation.isPending;
  const isFlexisGroup = useAuth().session?.activeGroup?.slug === "flexis";

  return (
    <SectionCard
      flush
      icon={<Cloud size={18} />}
      title="Google Cloud clients"
      description="The first client is the main client: new Gmail connections sign in with it. The others are fallbacks, tried in order when a client hits its Google Sheets quota. Each person links fallbacks once on Job Application Settings. Every client needs the same redirect URI and the Google Sheets API enabled."
      actions={
        <Button variant="outlined" startIcon={<Plus size={16} />} disabled={!canEdit} onClick={() => setEditor({ mode: "create" })}>
          Add client
        </Button>
      }
    >
      {error ? (
        <Box sx={{ px: 2.5, pt: 2 }}>
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        </Box>
      ) : null}
      {clientsQuery.isError ? (
        <ErrorState compact title="Clients could not be loaded" message={userFacingError(clientsQuery.error) ?? "Try again in a moment."} onRetry={() => void clientsQuery.refetch()} retrying={clientsQuery.isFetching} />
      ) : null}
      {clientsQuery.isPending ? <TableSkeleton rows={2} columns={5} /> : null}
      {clientsQuery.isSuccess && clients.length === 0 ? (
        <Box sx={{ p: 2.5 }}>
          <Alert severity="info">
            {isFlexisGroup
              ? "No Google Cloud client saved yet. Add one to let people connect Gmail."
              : "This group uses the Flexis group's Google Cloud clients. Add a client to give this group its own."}
          </Alert>
        </Box>
      ) : null}
      {clients.length > 0 ? (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 620 }}>
            <TableHead>
              <TableRow>
                <TableCell align="left">Label</TableCell>
                <TableCell align="left">Order</TableCell>
                <TableCell align="left">Client ID</TableCell>
                <TableCell align="right">Connections</TableCell>
                <TableCell align="right" sx={{ width: 56 }}>
                  <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                    Actions
                  </Box>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clients.map((client, index) => (
                <TableRow key={client.id} hover>
                  <TableCell align="left" sx={{ fontWeight: 600 }}>
                    {client.label}
                  </TableCell>
                  <TableCell align="left">
                    {index === 0 ? <StatusChip status="Main" tone="indigo" /> : <MutedText>Fallback {index}</MutedText>}
                  </TableCell>
                  <TableCell align="left" sx={{ fontFamily: monoFamily, fontSize: 12, color: "text.secondary" }} title={client.clientId}>
                    {maskClientId(client.clientId)}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {client.connectionCount}
                  </TableCell>
                  <TableCell align="right">
                    <RowActionsMenu
                      label={`Actions for ${client.label}`}
                      actions={[
                        { id: "up", label: "Move up", icon: ArrowUp, disabled: busy || index === 0, onSelect: () => moveMutation.mutate({ id: client.id, direction: "Up" }) },
                        {
                          id: "down",
                          label: "Move down",
                          icon: ArrowDown,
                          disabled: busy || index === clients.length - 1,
                          onSelect: () => moveMutation.mutate({ id: client.id, direction: "Down" }),
                        },
                        { id: "edit", label: "Edit", icon: Pencil, disabled: busy, onSelect: () => setEditor({ mode: "edit", item: client }) },
                        { id: "remove", label: "Remove client", icon: Trash2, danger: true, disabled: busy, onSelect: () => setToDelete(client) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      ) : null}

      {editor ? (
        <GoogleClientDialog
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={async () => {
            setEditor(null);
            await refreshClients();
          }}
        />
      ) : null}

      {toDelete ? (
        <ConfirmDialog
          title={`Remove ${toDelete.label}?`}
          confirmLabel="Remove client"
          pending={deleteMutation.isPending}
          onClose={() => setToDelete(null)}
          onConfirm={() => deleteMutation.mutate(toDelete.id)}
        >
          Fallback links made with this client are removed too. A client that Gmail connections use as their main
          client cannot be removed until they disconnect.
        </ConfirmDialog>
      ) : null}
    </SectionCard>
  );
}

type GoogleClientDialogProps = {
  editor: ClientEditor;
  onClose: () => void;
  onSaved: () => Promise<void>;
};

function GoogleClientDialog({ editor, onClose, onSaved }: GoogleClientDialogProps) {
  const isEdit = editor.mode === "edit";
  const [label, setLabel] = useState(isEdit ? editor.item.label : "");
  const [clientId, setClientId] = useState(isEdit ? editor.item.clientId : "");
  const [clientSecret, setClientSecret] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: (request: SaveGoogleClientRequest) =>
      isEdit ? updateGoogleClient(editor.item.id, request) : createGoogleClient(request),
    onSuccess: onSaved,
    onError: (caught) => setFormError(userFacingError(caught)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    saveMutation.mutate({
      label,
      clientId,
      clientSecret: clientSecret.length > 0 ? clientSecret : null,
    });
  }

  return (
    <Dialog open onClose={() => !saveMutation.isPending && onClose()} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogHeading
          title={isEdit ? `Edit ${editor.item.label}` : "Add Google Cloud client"}
          description="Use an OAuth client from Google Cloud with the Flexis redirect URI and the Google Sheets API enabled."
        />
        <DialogContent>
          <Stack spacing={2.5}>
            {formError ? <Alert severity="error">{formError}</Alert> : null}
            <Field label="Label" placeholder="e.g. Project B" value={label} onChange={(event) => setLabel(event.target.value)} helper="Leave blank for an automatic name." />
            <Field label="Client ID" value={clientId} onChange={(event) => setClientId(event.target.value)} required autoFocus={!isEdit} />
            <Field
              label="Client secret"
              type="password"
              autoComplete="new-password"
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
              required={!isEdit}
              helper={isEdit ? "Leave blank to keep the current secret." : undefined}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={saveMutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMutation.isPending} disabled={saveMutation.isPending}>
            {isEdit ? "Save" : "Add client"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
