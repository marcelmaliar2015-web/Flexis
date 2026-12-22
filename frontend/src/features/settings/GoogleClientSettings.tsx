import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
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

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(3),
}));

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
    <Panel>
      <Stack spacing={2}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              Google Cloud clients
            </Typography>
            <Typography variant="body2" color="text.secondary">
              The first client is the main client: new Gmail connections sign in with it. The others are
              fallbacks, tried in order when a client hits its Google Sheets quota. Each person links
              fallbacks once on Job Application Settings. Every client needs the same redirect URI and the
              Google Sheets API enabled.
            </Typography>
          </Stack>
          <Button sx={{ flexShrink: 0 }} disabled={!canEdit} onClick={() => setEditor({ mode: "create" })}>
            Add client
          </Button>
        </Stack>
        {error ? (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
        {clientsQuery.isError ? <Alert severity="error">{userFacingError(clientsQuery.error)}</Alert> : null}
        {clientsQuery.isSuccess && clients.length === 0 ? (
          <Alert severity="info">
            {isFlexisGroup
              ? "No Google Cloud client saved yet. Add one to let people connect Gmail."
              : "This group uses the Flexis group's Google Cloud clients. Add a client to give this group its own."}
          </Alert>
        ) : null}
        {clients.length > 0 ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Order</TableCell>
                <TableCell>Label</TableCell>
                <TableCell>Client ID</TableCell>
                <TableCell>Connections</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clients.map((client, index) => (
                <TableRow key={client.id}>
                  <TableCell>
                    {index === 0 ? <Chip size="small" color="primary" label="Main" /> : `Fallback ${index}`}
                  </TableCell>
                  <TableCell>{client.label}</TableCell>
                  <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }} title={client.clientId}>
                    {maskClientId(client.clientId)}
                  </TableCell>
                  <TableCell>{client.connectionCount}</TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                      <Button
                        size="small"
                        variant="text"
                        disabled={busy || index === 0}
                        onClick={() => moveMutation.mutate({ id: client.id, direction: "Up" })}
                      >
                        Up
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        disabled={busy || index === clients.length - 1}
                        onClick={() => moveMutation.mutate({ id: client.id, direction: "Down" })}
                      >
                        Down
                      </Button>
                      <Button size="small" variant="text" disabled={busy} onClick={() => setEditor({ mode: "edit", item: client })}>
                        Edit
                      </Button>
                      <Button size="small" variant="text" color="error" disabled={busy} onClick={() => setToDelete(client)}>
                        Remove
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </Stack>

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
        <Dialog open onClose={() => !deleteMutation.isPending && setToDelete(null)} fullWidth maxWidth="xs">
          <DialogTitle>Remove {toDelete.label}?</DialogTitle>
          <DialogContent>
            <Typography variant="body2">
              Fallback links made with this client are removed too. A client that Gmail connections use as
              their main client cannot be removed until they disconnect.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button variant="text" disabled={deleteMutation.isPending} onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button
              color="error"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(toDelete.id)}
            >
              Remove
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Panel>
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
        <DialogTitle>{isEdit ? `Edit ${editor.item.label}` : "Add Google Cloud client"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {formError ? <Alert severity="error">{formError}</Alert> : null}
            <TextField
              label="Label"
              placeholder="e.g. Project B"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              helperText="Leave blank for an automatic name."
              fullWidth
            />
            <TextField
              label="Client ID"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              required
              fullWidth
            />
            <TextField
              label={isEdit ? "Client secret (leave blank to keep current)" : "Client secret"}
              type="password"
              autoComplete="new-password"
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
              required={!isEdit}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" disabled={saveMutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMutation.isPending} disabled={saveMutation.isPending}>
            Save
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
