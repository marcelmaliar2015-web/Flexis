import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import { formatRate } from "@/features/jobApplication/financialUi";
import { ProfileInfoFields } from "@/features/jobApplication/ProfileInfoFields";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import { jobResumeQueryKey } from "@/shared/api/resume";
import { userFacingError } from "@/shared/api/errors";
import {
  createJobCatalogItem,
  createProfileWithDetails,
  deleteJobCatalogItem,
  jobCatalogQueryKey,
  listJobCatalogItems,
  profileInfoQueryKey,
  updateJobCatalogItem,
  type ProfileCreateRequest,
} from "@/shared/api/jobCatalog";
import { jobPipelineQueryKey } from "@/shared/api/pipeline";
import { isQueryLoading } from "@/shared/api/queryState";
import { formatDateMedium } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { appPaths } from "@/shared/config/paths";
import type { JobFinancialRow } from "@/shared/types/jobApplication";
import { emptyProfileInfo, type JobCatalogItem, type JobCatalogKind } from "@/shared/types/jobCatalog";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  overflow: "hidden",
}));

type EditorState =
  | { mode: "create" }
  | { mode: "edit"; item: JobCatalogItem }
  | { mode: "created"; item: JobCatalogItem };

export function SheetUrl({ url }: { url: string }) {
  return (
    <Box sx={{ wordBreak: "break-all", minWidth: 0 }}>
      <Link href={url} target="_blank" rel="noopener noreferrer">
        {url}
      </Link>
    </Box>
  );
}

type CatalogItemsPanelProps = {
  kind: JobCatalogKind;
  heading: string;
  itemLabel: string;
  actionsEnabled: boolean;
  description?: string;
  pairings?: JobFinancialRow[];
};

function ProfilePairings({ pairings }: { pairings: JobFinancialRow[] }) {
  if (pairings.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Not paired. Add a pipeline row on Operations.
      </Typography>
    );
  }

  return (
    <Stack spacing={0.5}>
      {pairings.map((pairing) => (
        <Link
          key={pairing.entryId}
          component={RouterLink}
          to={appPaths.jobApplicationProfile(pairing.entryId)}
          variant="body2"
        >
          {`${pairing.sourceLabel} · apply ${formatRate(pairing.applyRate)} · bonus ${formatRate(pairing.bonusRate)}`}
        </Link>
      ))}
    </Stack>
  );
}

function errorMessage(error: unknown): string | null {
  return userFacingError(error);
}

export function CatalogItemsPanel({
  kind,
  heading,
  itemLabel,
  actionsEnabled,
  description,
  pairings,
}: CatalogItemsPanelProps) {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const queryKey = jobCatalogQueryKey(kind);
  const itemsQuery = useQuery({
    queryKey,
    queryFn: () => listJobCatalogItems(kind),
  });
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [itemToDelete, setItemToDelete] = useState<JobCatalogItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (request: ProfileCreateRequest | { title: string }) =>
      kind === "profiles" && "info" in request
        ? createProfileWithDetails(request)
        : createJobCatalogItem(kind, { title: request.title }),
    onSuccess: async (item) => {
      await queryClient.invalidateQueries({ queryKey });
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      if (kind === "profiles") {
        await queryClient.invalidateQueries({ queryKey: profileInfoQueryKey(item.id) });
        await queryClient.invalidateQueries({ queryKey: jobResumeQueryKey });
      }
      await refreshJobApplicationWorkspace(queryClient);
      setFormError(null);
      setEditor({ mode: "created", item });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, request }: { id: string; request: { title: string } }) =>
      updateJobCatalogItem(kind, id, request),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      await refreshJobApplicationWorkspace(queryClient);
      setEditor(null);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteJobCatalogItem(kind, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      await refreshJobApplicationWorkspace(queryClient);
      setItemToDelete(null);
    },
  });

  const items = itemsQuery.data ?? [];
  const itemsLoading = isQueryLoading(itemsQuery.data, itemsQuery.isPending);
  const columnCount = pairings ? 5 : 4;

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
      >
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2">
            {heading}
          </Typography>
          {description ? (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          ) : null}
        </Stack>
        <Button
          sx={{ flexShrink: 0 }}
          disabled={!actionsEnabled}
          onClick={() => {
            setFormError(null);
            setEditor({ mode: "create" });
          }}
        >
          {`New ${itemLabel}`}
        </Button>
      </Stack>
      <Panel>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell>
                {pairings ? <TableCell>Pipeline</TableCell> : null}
                <TableCell>Created</TableCell>
                <TableCell>URL</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {itemsLoading ? (
                <TableRow>
                  <TableCell colSpan={columnCount}>
                    <Typography variant="body2" color="text.secondary">
                      Loading…
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columnCount}>
                    <Typography variant="body2" color="text.secondary">
                      {`No ${itemLabel}s yet.`}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell>{item.title}</TableCell>
                  {pairings ? (
                    <TableCell>
                      <ProfilePairings pairings={pairings.filter((pairing) => pairing.profileId === item.id)} />
                    </TableCell>
                  ) : null}
                  <TableCell>{formatDateMedium(item.createdAt, timeZone)}</TableCell>
                  <TableCell>
                    {item.url ? <SheetUrl url={item.url} /> : "—"}
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} sx={{ justifyContent: "center" }}>
                      <Button
                        variant="text"
                        disabled={!actionsEnabled}
                        onClick={() => {
                          setFormError(null);
                          setEditor({ mode: "edit", item });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="text"
                        disabled={!actionsEnabled}
                        onClick={() => setItemToDelete(item)}
                      >
                        Delete
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Panel>
      {editor?.mode === "created" ? (
        <CreatedSheetDialog
          itemLabel={itemLabel}
          url={editor.item.url}
          onClose={() => setEditor(null)}
        />
      ) : editor ? (
        <CatalogEditorDialog
          kind={kind}
          editor={editor}
          itemLabel={itemLabel}
          error={formError}
          isSaving={createMutation.isPending || updateMutation.isPending}
          onClose={() => setEditor(null)}
          onCreate={(request) => createMutation.mutate(request)}
          onUpdate={(id, request) => updateMutation.mutate({ id, request })}
        />
      ) : null}
      {itemToDelete ? (
        <Dialog open onClose={() => setItemToDelete(null)} fullWidth maxWidth="xs">
          <DialogTitle>{`Delete ${itemLabel}`}</DialogTitle>
          <DialogContent>
            <Typography variant="body2">
              {`Delete ${itemToDelete.title}? This cannot be undone.`}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button variant="text" onClick={() => setItemToDelete(null)} disabled={deleteMutation.isPending}>
              Cancel
            </Button>
            <Button
              disabled={deleteMutation.isPending}
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(itemToDelete.id)}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Stack>
  );
}

function CreatedSheetDialog({
  itemLabel,
  url,
  onClose,
}: {
  itemLabel: string;
  url: string;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{`Created ${itemLabel}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 1 }}>
          <Typography variant="body2">Open the Google Sheet with this URL.</Typography>
          {url ? <SheetUrl url={url} /> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

type CatalogEditorDialogProps = {
  kind: JobCatalogKind;
  editor: Exclude<EditorState, { mode: "created"; item: JobCatalogItem }>;
  itemLabel: string;
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (request: ProfileCreateRequest | { title: string }) => void;
  onUpdate: (id: string, request: { title: string }) => void;
};

function CatalogEditorDialog({
  kind,
  editor,
  itemLabel,
  error,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: CatalogEditorDialogProps) {
  const isEdit = editor.mode === "edit";
  const isProfileCreate = kind === "profiles" && !isEdit;
  const timeZone = useTimeZone();
  const [title, setTitle] = useState(isEdit ? editor.item.title : "");
  const [profileInfo, setProfileInfo] = useState(emptyProfileInfo);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editor.mode === "create") {
      if (isProfileCreate) {
        onCreate({
          title,
          info: profileInfo,
        });
        return;
      }

      onCreate({ title });
      return;
    }

    onUpdate(editor.item.id, { title });
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth={isProfileCreate ? "md" : "sm"}>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle>{isEdit ? `Edit ${itemLabel}` : `New ${itemLabel}`}</DialogTitle>
        <DialogContent dividers={isProfileCreate} sx={isProfileCreate ? { maxHeight: "70vh" } : undefined}>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              label="Title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              fullWidth
            />
            {isProfileCreate ? (
              <>
                <Stack spacing={0.5}>
                  <Typography variant="subtitle1" component="h3">
                    Profile info
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Optional personal details written to the locked Profile tab in the new sheet.
                  </Typography>
                </Stack>
                <ProfileInfoFields
                  value={profileInfo}
                  onChange={setProfileInfo}
                  disabled={isSaving}
                />
              </>
            ) : null}
            <Typography variant="body2" color="text.secondary">
              {isEdit
                ? "Saving a new title also renames the Google Sheet and the main listing tab."
                : `Creates a Google Sheet. Connect Gmail first. ${
                    itemLabel === "profile"
                      ? "The main tab is named after this title. A locked Profile info tab is added too."
                      : "The first location tab is US."
                  }`}
            </Typography>
            {isEdit && editor.item.url ? <SheetUrl url={editor.item.url} /> : null}
            {isEdit ? (
              <Typography variant="body2" color="text.secondary">
                {`Created ${formatDateMedium(editor.item.createdAt, timeZone)}`}
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving} loading={isSaving}>
            {isProfileCreate ? "Create profile" : "Save"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
