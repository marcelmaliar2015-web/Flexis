import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Database, ExternalLink, FileSpreadsheet, Link2, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import { formatRate } from "@/features/jobApplication/financialUi";
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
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
import { EmptyState, ErrorState, Field, PrimaryCell, RowActionsMenu, SectionCard, TableSkeleton } from "@/ui/page";

const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

type EditorState =
  | { mode: "create" }
  | { mode: "edit"; item: JobCatalogItem }
  | { mode: "created"; item: JobCatalogItem };

/** Compact sheet link: truncated URL with the full address in a tooltip and an external-link icon. */
export function SheetUrl({ url }: { url: string }) {
  const display = url.replace(/^https?:\/\//, "");
  return (
    <Tooltip title={url} enterDelay={400} placement="bottom-start">
      <Link
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        underline="hover"
        sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, maxWidth: "100%", minWidth: 0, fontSize: 13, verticalAlign: "middle" }}
      >
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {display}
        </Box>
        <ExternalLink size={13} style={{ flexShrink: 0 }} aria-hidden />
      </Link>
    </Tooltip>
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
      <Typography variant="body2" sx={{ color: "text.secondary", fontSize: 13 }}>
        Not paired. Add a pipeline row on Operations.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, alignItems: "flex-start" }}>
      {pairings.map((pairing) => (
        <Link
          key={pairing.entryId}
          component={RouterLink}
          to={appPaths.jobApplicationProfile(pairing.entryId)}
          underline="none"
          sx={(theme) => ({
            display: "inline-flex",
            alignItems: "center",
            gap: 1,
            px: 1,
            py: "3px",
            borderRadius: "6px",
            fontSize: 12.5,
            fontWeight: 550,
            color: "text.primary",
            bgcolor: theme.palette.surface.subtle,
            border: `1px solid ${theme.palette.divider}`,
            whiteSpace: "nowrap",
            transition: "border-color 140ms, background-color 140ms",
            "&:hover": { borderColor: theme.palette.primary.main, color: "primary.main" },
          })}
        >
          <Link2 size={13} aria-hidden />
          {pairing.sourceLabel}
          <Box component="span" sx={{ color: "text.secondary", fontWeight: 450, fontVariantNumeric: "tabular-nums" }}>
            {`apply ${formatRate(pairing.applyRate)} · bonus ${formatRate(pairing.bonusRate)}`}
          </Box>
        </Link>
      ))}
    </Box>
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
  const ItemIcon = kind === "profiles" ? UserRound : Database;
  const openCreate = () => {
    setFormError(null);
    setEditor({ mode: "create" });
  };

  return (
    <>
      <SectionCard
        flush
        icon={<ItemIcon size={17} />}
        title={
          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
            {heading}
            {!itemsLoading && items.length > 0 ? <CountPill value={items.length} /> : null}
          </Box>
        }
        description={description}
        actions={
          <Button size="small" startIcon={<Plus size={16} />} disabled={!actionsEnabled} onClick={openCreate} sx={{ whiteSpace: "nowrap" }}>
            {`New ${itemLabel}`}
          </Button>
        }
      >
        {itemsLoading ? (
          <TableSkeleton rows={3} columns={columnCount} />
        ) : itemsQuery.isError && items.length === 0 ? (
          <ErrorState
            compact
            title={`Could not load ${itemLabel}s`}
            message={errorMessage(itemsQuery.error) ?? "Check your connection and try again."}
            onRetry={() => void itemsQuery.refetch()}
            retrying={itemsQuery.isFetching}
          />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            animated={false}
            icon={ItemIcon}
            title={`No ${itemLabel}s yet`}
            description={`Create a ${itemLabel} to get its Google Sheet.`}
            action={
              actionsEnabled ? (
                <Button size="small" startIcon={<Plus size={16} />} onClick={openCreate}>
                  {`New ${itemLabel}`}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: pairings ? 760 : 560 }}>
              <TableHead>
                <TableRow>
                  <TableCell align="left">Title</TableCell>
                  {pairings ? <TableCell align="left">Pipeline</TableCell> : null}
                  <TableCell align="left">Created</TableCell>
                  <TableCell align="left">Sheet</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <Box component="span" sx={visuallyHidden}>
                      Actions
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} hover>
                    <PrimaryCell sx={{ maxWidth: 280 }}>{item.title}</PrimaryCell>
                    {pairings ? (
                      <TableCell align="left" sx={{ py: 1.25 }}>
                        <ProfilePairings pairings={pairings.filter((pairing) => pairing.profileId === item.id)} />
                      </TableCell>
                    ) : null}
                    <TableCell align="left" sx={{ whiteSpace: "nowrap", color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                      {formatDateMedium(item.createdAt, timeZone)}
                    </TableCell>
                    <TableCell align="left" sx={{ maxWidth: 280 }}>
                      {item.url ? (
                        <Link href={item.url} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 13, fontWeight: 550, whiteSpace: "nowrap" }}>
                          <FileSpreadsheet size={15} aria-hidden />
                          Open sheet
                          <ExternalLink size={12} aria-hidden />
                        </Link>
                      ) : (
                        <Box component="span" sx={{ color: "text.secondary" }}>—</Box>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <RowActionsMenu
                        label={`Actions for ${item.title}`}
                        actions={[
                          {
                            id: "edit",
                            label: `Rename ${itemLabel}`,
                            icon: Pencil,
                            disabled: !actionsEnabled,
                            onSelect: () => {
                              setFormError(null);
                              setEditor({ mode: "edit", item });
                            },
                          },
                          {
                            id: "delete",
                            label: `Delete ${itemLabel}`,
                            icon: Trash2,
                            danger: true,
                            disabled: !actionsEnabled,
                            onSelect: () => setItemToDelete(item),
                          },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </SectionCard>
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
      <ConfirmDialog
        open={itemToDelete !== null}
        title={`Delete ${itemLabel}?`}
        description={itemToDelete ? `${itemToDelete.title} will be removed. This cannot be undone.` : undefined}
        confirmLabel={`Delete ${itemLabel}`}
        pending={deleteMutation.isPending}
        onClose={() => setItemToDelete(null)}
        onConfirm={() => {
          if (itemToDelete) {
            deleteMutation.mutate(itemToDelete.id);
          }
        }}
      />
    </>
  );
}

/** Small count pill next to a card title. */
function CountPill({ value }: { value: number }) {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        minWidth: 22,
        height: 20,
        px: "7px",
        borderRadius: 99,
        display: "inline-grid",
        placeItems: "center",
        fontSize: 11.5,
        fontWeight: 650,
        fontVariantNumeric: "tabular-nums",
        color: "text.secondary",
        bgcolor: theme.palette.surface.subtle,
        border: `1px solid ${theme.palette.divider}`,
      })}
    >
      {value}
    </Box>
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
      <DialogHeading
        icon={CircleCheck}
        title={`${itemLabel.charAt(0).toUpperCase()}${itemLabel.slice(1)} created`}
        description="The Google Sheet is ready. Open it with this link."
        onClose={onClose}
      />
      <DialogContent>
        {url ? (
          <Box sx={(theme) => ({ p: 1.5, borderRadius: "8px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}`, minWidth: 0 })}>
            <SheetUrl url={url} />
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions>
        {url ? (
          <Button variant="outlined" href={url} target="_blank" rel="noopener noreferrer" startIcon={<ExternalLink size={15} />}>
            Open sheet
          </Button>
        ) : null}
        <Button onClick={onClose}>Done</Button>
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
        <DialogHeading
          icon={isEdit ? Pencil : Plus}
          title={isEdit ? `Rename ${itemLabel}` : `New ${itemLabel}`}
          description={
            isEdit
              ? "Saving a new title also renames the Google Sheet and the main listing tab."
              : `Creates a Google Sheet. Connect Gmail first. ${
                  itemLabel === "profile"
                    ? "The main tab is named after this title. A locked Profile info tab is added too."
                    : "The first location tab is US."
                }`
          }
          onClose={onClose}
          closeDisabled={isSaving}
        />
        <DialogContent dividers={isProfileCreate} sx={isProfileCreate ? { maxHeight: "70vh" } : undefined}>
          <Stack spacing={2.5} sx={{ pt: isProfileCreate ? 1 : 0 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Field
              label="Title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              autoFocus
              placeholder={itemLabel === "profile" ? "e.g. Senior backend" : "e.g. LinkedIn feed"}
              helper={isEdit ? `Created ${formatDateMedium(editor.item.createdAt, timeZone)}` : undefined}
            />
            {isEdit && editor.item.url ? <SheetUrl url={editor.item.url} /> : null}
            {isProfileCreate ? (
              <Stack spacing={2}>
                <Box>
                  <Typography variant="sectionTitle" component="h3" sx={{ m: 0 }}>
                    Profile info
                  </Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
                    Optional personal details written to the locked Profile tab in the new sheet.
                  </Typography>
                </Box>
                <ProfileInfoFields
                  value={profileInfo}
                  onChange={setProfileInfo}
                  disabled={isSaving}
                />
              </Stack>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving} loading={isSaving}>
            {isProfileCreate ? "Create profile" : isEdit ? "Save" : `Create ${itemLabel}`}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
