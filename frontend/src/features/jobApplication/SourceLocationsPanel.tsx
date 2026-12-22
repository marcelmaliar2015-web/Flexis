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
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SheetUrl } from "@/features/jobApplication/CatalogItemsPanel";
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { userFacingError } from "@/shared/api/errors";
import { isQueryLoading } from "@/shared/api/queryState";
import {
  createSourceLocation,
  deleteSourceLocation,
  jobCatalogQueryKey,
  listJobCatalogItems,
  listSourceLocations,
  sourceLocationsQueryKey,
  updateSourceLocation,
} from "@/shared/api/jobCatalog";
import { jobPipelineQueryKey } from "@/shared/api/pipeline";
import type { JobCatalogItem, SourceLocation } from "@/shared/types/jobCatalog";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import {
  DataTableFrame,
  EmptyState,
  ErrorState,
  Field,
  NumericCell,
  PrimaryCell,
  RowActionsMenu,
  SectionCard,
  StatusChip,
  TableEmptyRow,
  TableSkeleton,
} from "@/ui/page";

const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

function errorMessage(error: unknown): string | null {
  return userFacingError(error);
}

export function SourceLocationsPanel({ actionsEnabled }: { actionsEnabled: boolean }) {
  const sourcesQuery = useQuery({
    queryKey: jobCatalogQueryKey("sources"),
    queryFn: () => listJobCatalogItems("sources"),
  });

  const sources = sourcesQuery.data ?? [];
  const sourcesLoading = isQueryLoading(sourcesQuery.data, sourcesQuery.isPending);

  return (
    <SectionCard
      flush
      icon={<MapPin size={17} />}
      title="Locations"
      description="Each location is a tab in the source workbook. New sources start with a US tab."
    >
      {sourcesLoading ? (
        <TableSkeleton rows={3} columns={4} />
      ) : sources.length === 0 ? (
        <EmptyState
          compact
          animated={false}
          icon={MapPin}
          title="No sources yet"
          description="Create a source first. Each source workbook starts with a US tab; add more locations here."
        />
      ) : (
        <Box>
          {sources.map((item, index) => (
            <SourceLocationCard key={item.id} item={item} actionsEnabled={actionsEnabled} first={index === 0} />
          ))}
        </Box>
      )}
    </SectionCard>
  );
}

function SourceLocationCard({
  item,
  actionsEnabled,
  first,
}: {
  item: JobCatalogItem;
  actionsEnabled: boolean;
  first: boolean;
}) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const locationsQuery = useQuery({
    queryKey: sourceLocationsQueryKey(item.id),
    queryFn: () => listSourceLocations(item.id),
    enabled: actionsEnabled && item.spreadsheetId.length > 0,
  });
  const [editor, setEditor] = useState<{ mode: "create" } | { mode: "edit"; location: SourceLocation } | null>(
    null,
  );
  const [toDelete, setToDelete] = useState<SourceLocation | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function refreshLocations() {
    await queryClient.invalidateQueries({ queryKey: sourceLocationsQueryKey(item.id) });
    await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
    await refreshJobApplicationWorkspace(queryClient);
  }

  const createMutation = useMutation({
    mutationFn: (name: string) => createSourceLocation(item.id, name),
    onSuccess: async () => {
      await refreshLocations();
      setEditor(null);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ sheetId, name }: { sheetId: number; name: string }) =>
      updateSourceLocation(item.id, sheetId, name),
    onSuccess: async () => {
      await refreshLocations();
      setEditor(null);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (sheetId: number) => deleteSourceLocation(item.id, sheetId),
    onSuccess: async () => {
      await refreshLocations();
      setToDelete(null);
    },
  });

  const hasSheet = item.spreadsheetId.length > 0;
  const locations = locationsQuery.data ?? [];
  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <Box component="section" aria-label={item.title} sx={{ borderTop: first ? 0 : `1px solid ${theme.palette.divider}` }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2.5, py: 1.75, flexWrap: "wrap" }}>
        <Box sx={{ flex: "1 1 240px", minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 650, lineHeight: "20px" }} noWrap>
            {item.title}
          </Typography>
          {item.url ? <SheetUrl url={item.url} /> : null}
        </Box>
        {hasSheet ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Plus size={15} />}
            disabled={!actionsEnabled}
            onClick={() => {
              setFormError(null);
              setEditor({ mode: "create" });
            }}
          >
            New location
          </Button>
        ) : null}
      </Box>
      <Box sx={{ px: 2.5, pb: 2.5 }}>
        {hasSheet && !actionsEnabled ? (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Connect Gmail to load locations.
          </Typography>
        ) : hasSheet ? (
          <DataTableFrame>
            {isQueryLoading(locationsQuery.data, locationsQuery.isPending) ? (
              <TableSkeleton rows={2} columns={4} />
            ) : locationsQuery.isError && locations.length === 0 ? (
              <ErrorState
                compact
                title="Could not load locations"
                message={errorMessage(locationsQuery.error) ?? "The source workbook could not be read. Try again in a moment."}
                onRetry={() => void locationsQuery.refetch()}
                retrying={locationsQuery.isFetching}
              />
            ) : (
              <Table size="small" sx={{ minWidth: 520 }}>
                <TableHead>
                  <TableRow>
                    <TableCell align="left">Location</TableCell>
                    <TableCell align="right">Rows</TableCell>
                    <TableCell align="left">Last added</TableCell>
                    <TableCell align="right" sx={{ width: 56 }}>
                      <Box component="span" sx={visuallyHidden}>
                        Actions
                      </Box>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {locations.length === 0 ? (
                    <TableEmptyRow colSpan={4}>
                      <Typography variant="body2" sx={{ color: "text.secondary", py: 1.5 }}>
                        {locationsQuery.isError ? errorMessage(locationsQuery.error) ?? "Could not load locations." : "No location tabs yet."}
                      </Typography>
                    </TableEmptyRow>
                  ) : (
                    locations.map((location) => (
                      <TableRow key={location.sheetId} hover>
                        <PrimaryCell>{location.name}</PrimaryCell>
                        <NumericCell>{location.rows ?? "—"}</NumericCell>
                        <TableCell align="left" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                          {location.addedColumn === false ? (
                            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                              <StatusChip status="Not tracked" tone="amber" />
                              <Box component="span" sx={{ fontSize: 12.5 }}>Column E is in use</Box>
                            </Box>
                          ) : (
                            location.lastAdded ?? "—"
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <RowActionsMenu
                            label={`Actions for ${location.name}`}
                            actions={[
                              {
                                id: "rename",
                                label: "Rename location",
                                icon: Pencil,
                                disabled: !actionsEnabled,
                                onSelect: () => {
                                  setFormError(null);
                                  setEditor({ mode: "edit", location });
                                },
                              },
                              {
                                id: "delete",
                                label: "Delete location",
                                icon: Trash2,
                                danger: true,
                                disabled: !actionsEnabled,
                                onSelect: () => setToDelete(location),
                              },
                            ]}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            )}
          </DataTableFrame>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            No Google Sheet
          </Typography>
        )}
      </Box>
      {editor ? (
        <Dialog open onClose={() => setEditor(null)} fullWidth maxWidth="xs">
          <Box
            component="form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const name = String(data.get("name") ?? "");
              if (editor.mode === "create") {
                createMutation.mutate(name);
                return;
              }
              updateMutation.mutate({ sheetId: editor.location.sheetId, name });
            }}
          >
            <DialogHeading
              icon={editor.mode === "create" ? MapPin : Pencil}
              title={editor.mode === "create" ? "New location" : "Rename location"}
              description={editor.mode === "create" ? `Adds a tab to ${item.title}.` : `Renames the tab in ${item.title}.`}
              onClose={() => setEditor(null)}
              closeDisabled={saving}
            />
            <DialogContent>
              <Stack spacing={2}>
                {formError ? <Alert severity="error">{formError}</Alert> : null}
                <Field
                  name="name"
                  label="Location"
                  placeholder="e.g. Canada"
                  defaultValue={editor.mode === "edit" ? editor.location.name : ""}
                  required
                  autoFocus
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button variant="text" color="inherit" onClick={() => setEditor(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} loading={saving}>
                {editor.mode === "create" ? "Add location" : "Save"}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete location?"
        description={toDelete ? `The ${toDelete.name} tab will be deleted from ${item.title}. This cannot be undone.` : undefined}
        confirmLabel="Delete location"
        pending={deleteMutation.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) {
            deleteMutation.mutate(toDelete.sheetId);
          }
        }}
      />
    </Box>
  );
}
