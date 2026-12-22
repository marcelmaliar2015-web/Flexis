import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  CircleCheck,
  FileSearch,
  Forward,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { googleSyncIntervalMs } from "@/shared/api/googleSync";
import {
  createProfileBannedCompany,
  deleteProfileBannedCompany,
  getProfileBannedMatches,
  listProfileBannedCompanies,
  profileBannedMatchesQueryKey,
  profileBannedQueryKey,
  updateProfileBannedCompany,
} from "@/shared/api/jobCatalog";
import {
  applyJobPipelineEntry,
  deleteJobPipelineEntry,
  forwardJobPipelineEntry,
  getJobPipelineBoard,
  jobPipelineApplyMutationKey,
  jobPipelineForwardMutationKey,
  jobPipelineQueryKey,
  updateJobPipelineEntry,
} from "@/shared/api/pipeline";
import { appPaths } from "@/shared/config/paths";
import type { ProfileBannedCompany, ProfileBannedMatch } from "@/shared/types/jobCatalog";
import type { JobPipelineWriteRequest } from "@/shared/types/pipeline";
import { ProfileInfoPanel } from "@/features/jobApplication/ProfileInfoPanel";
import {
  errorMessage,
  forwardNotice,
  listingsNotice,
  parseSourceChoice,
  profileTitle,
  sourceChoiceValue,
  sourceLabel,
  sourceChoicesFromBoard,
} from "@/features/jobApplication/pipelineUi";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import {
  CardSkeleton,
  DataTableFrame,
  EmptyState,
  PageContainer,
  PageHeader,
  PageStagger,
  PrimaryCell,
  RowActionsMenu,
  SectionCard,
  StatusChip,
  TableEmptyRow,
  TableSkeleton,
} from "@/ui/page";


export function JobApplicationPipelineEntryPage() {
  const { entryId } = useParams<{ entryId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;
  const boardQuery = useQuery({
    queryKey: jobPipelineQueryKey,
    queryFn: getJobPipelineBoard,
    enabled: Boolean(entryId),
  });
  const entry = boardQuery.data?.entries.find((item) => item.id === entryId);
  const profileId = entry?.profileId ?? "";
  const board = boardQuery.data;
  const sourceChoices = board ? sourceChoicesFromBoard(board) : [];

  const bannedQuery = useQuery({
    queryKey: profileBannedQueryKey(profileId),
    queryFn: () => listProfileBannedCompanies(profileId),
    enabled: Boolean(profileId),
  });
  const matchesQuery = useQuery({
    queryKey: profileBannedMatchesQueryKey(profileId),
    queryFn: () => getProfileBannedMatches(profileId),
    enabled: connected && Boolean(profileId),
    refetchInterval: googleSyncIntervalMs,
    refetchOnWindowFocus: true,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState(false);
  const [banEditor, setBanEditor] = useState<
    { mode: "create" } | { mode: "edit"; item: ProfileBannedCompany } | null
  >(null);
  const [banToDelete, setBanToDelete] = useState<ProfileBannedCompany | null>(null);
  const [banError, setBanError] = useState<string | null>(null);

  const updateRowMutation = useMutation({
    mutationFn: (request: JobPipelineWriteRequest) => updateJobPipelineEntry(entryId ?? "", request),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  const applyMutation = useMutation({
    mutationKey: jobPipelineApplyMutationKey(entryId ?? ""),
    mutationFn: () => applyJobPipelineEntry(entryId ?? ""),
    onSuccess: async (result) => {
      setNotice(listingsNotice(result, false));
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  const forwardMutation = useMutation({
    mutationKey: jobPipelineForwardMutationKey(entryId ?? ""),
    mutationFn: () => forwardJobPipelineEntry(entryId ?? ""),
    onSuccess: async (result) => {
      setNotice(forwardNotice(result));
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteJobPipelineEntry(entryId ?? ""),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: jobPipelineQueryKey });
      await refreshJobApplicationWorkspace(queryClient);
      navigate(appPaths.jobApplication);
    },
  });

  const createBanMutation = useMutation({
    mutationFn: (companyName: string) => createProfileBannedCompany(profileId, { companyName }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileBannedQueryKey(profileId) });
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      setBanEditor(null);
      setBanError(null);
      await refreshJobApplicationWorkspace(queryClient);
    },
    onError: (error) => setBanError(errorMessage(error)),
  });

  const updateBanMutation = useMutation({
    mutationFn: ({ companyId, companyName }: { companyId: string; companyName: string }) =>
      updateProfileBannedCompany(profileId, companyId, { companyName }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileBannedQueryKey(profileId) });
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      setBanEditor(null);
      setBanError(null);
      await refreshJobApplicationWorkspace(queryClient);
    },
    onError: (error) => setBanError(errorMessage(error)),
  });

  const deleteBanMutation = useMutation({
    mutationFn: (companyId: string) => deleteProfileBannedCompany(profileId, companyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileBannedQueryKey(profileId) });
      await queryClient.invalidateQueries({ queryKey: profileBannedMatchesQueryKey(profileId) });
      setBanToDelete(null);
      await refreshJobApplicationWorkspace(queryClient);
    },
  });

  const applyRunning = useIsMutating({ mutationKey: jobPipelineApplyMutationKey(entryId ?? "") }) > 0;
  const forwardRunning = useIsMutating({ mutationKey: jobPipelineForwardMutationKey(entryId ?? "") }) > 0;
  const actionsBusy = applyRunning || forwardRunning;
  const bans = bannedQuery.data ?? [];
  const matches = matchesQuery.data?.matches ?? [];

  const rowDisabled = !connected || updateRowMutation.isPending || actionsBusy;
  const title = entry && board ? profileTitle(board, entry.profileId) : "Pipeline entry";
  const subtitle =
    entry && board
      ? `Source: ${sourceLabel(board, entry.sourceId, entry.locationSheetId, entry.locationName)}`
      : "Profile, source, banned companies and matches for one pipeline row.";

  return (
    <PageContainer maxWidth={1200}>
      <PageStagger id="job-application-pipeline-entry">
        <PageHeader
          overline={
            <Link component={RouterLink} to={appPaths.jobApplication} underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, color: "text.secondary", fontWeight: 600 }}>
              <ArrowLeft size={14} /> Job Application · Pipeline
            </Link>
          }
          title={title}
          description={subtitle}
          actions={
            entry && board ? (
              <>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<Trash2 size={16} />}
                  disabled={deleteMutation.isPending || actionsBusy}
                  onClick={() => setToDelete(true)}
                >
                  Delete
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<Forward size={16} />}
                  disabled={!connected || actionsBusy}
                  loading={forwardRunning}
                  onClick={() => {
                    setNotice(null);
                    forwardMutation.mutate();
                  }}
                >
                  Forward
                </Button>
                <Button
                  startIcon={<RefreshCw size={16} />}
                  disabled={!connected || actionsBusy}
                  loading={applyRunning}
                  onClick={() => {
                    setNotice(null);
                    applyMutation.mutate();
                  }}
                >
                  Update
                </Button>
              </>
            ) : undefined
          }
        />
        <Box sx={{ display: "grid", gap: 3 }}>
          {!connected && connectionQuery.isSuccess ? (
            <Alert severity="info">Connect Gmail on Settings to update, forward and scan sheets.</Alert>
          ) : null}
          {notice ? (
            <Alert severity="success" icon={<CircleCheck size={18} />} onClose={() => setNotice(null)}>
              {notice}
            </Alert>
          ) : null}
          {boardQuery.isPending ? (
            <>
              <CardSkeleton lines={2} />
              <CardSkeleton lines={4} />
            </>
          ) : boardQuery.isError ? (
            <SectionCard>
              <EmptyState
                animated={false}
                icon={FileSearch}
                title="Couldn't load the pipeline"
                description={errorMessage(boardQuery.error)}
                action={<Button variant="outlined" onClick={() => void boardQuery.refetch()}>Try again</Button>}
              />
            </SectionCard>
          ) : boardQuery.isSuccess && !entry ? (
            <SectionCard>
              <EmptyState
                animated={false}
                icon={FileSearch}
                title="Pipeline entry was not found"
                description="It may have been deleted. Go back to the pipeline to pick another row."
                action={
                  <Button component={RouterLink} to={appPaths.jobApplication} startIcon={<ArrowLeft size={16} />}>
                    Back to pipeline
                  </Button>
                }
              />
            </SectionCard>
          ) : null}
          {entry && board ? (
            <>
              <SectionCard
                icon={<SlidersHorizontal size={17} />}
                title="Row settings"
                description="Changes save immediately. Update pulls new listings from the source; Forward archives the main sheet."
              >
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
                  <TextField
                    select
                    label="Profile"
                    value={entry.profileId}
                    disabled={rowDisabled}
                    onChange={(event) =>
                      updateRowMutation.mutate({
                        profileId: String(event.target.value),
                        sourceId: entry.sourceId,
                        locationSheetId: entry.locationSheetId,
                      })
                    }
                    fullWidth
                  >
                    {board.profiles.map((profile) => (
                      <MenuItem key={profile.id} value={profile.id}>
                        {profile.title}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Source"
                    value={sourceChoiceValue(entry.sourceId, entry.locationSheetId)}
                    disabled={rowDisabled}
                    onChange={(event) => {
                      const parsed = parseSourceChoice(String(event.target.value));
                      if (!parsed) {
                        return;
                      }
                      updateRowMutation.mutate({
                        profileId: entry.profileId,
                        sourceId: parsed.sourceId,
                        locationSheetId: parsed.locationSheetId,
                      });
                    }}
                    fullWidth
                  >
                    {sourceChoices.map((choice) => (
                      <MenuItem key={choice.value} value={choice.value}>
                        {choice.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
                {updateRowMutation.isError ? (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    {errorMessage(updateRowMutation.error)}
                  </Alert>
                ) : null}
              </SectionCard>

              <ProfileInfoPanel actionsEnabled={connected} profileId={profileId} />

              <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 3fr)" }, alignItems: "start" }}>
                <SectionCard
                  icon={<Ban size={17} />}
                  title="Banned companies"
                  description="Listings from these companies are skipped on Update."
                  actions={
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Plus size={15} />}
                      disabled={!connected}
                      onClick={() => {
                        setBanError(null);
                        setBanEditor({ mode: "create" });
                      }}
                    >
                      New
                    </Button>
                  }
                  flush
                >
                  <Box sx={{ overflowX: "auto" }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell align="left">Company</TableCell>
                          <TableCell align="right" sx={{ width: 56 }}>
                            <Box component="span" sx={visuallyHidden}>Actions</Box>
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {bannedQuery.isPending ? (
                          <TableEmptyRow colSpan={2}>
                            <Box sx={{ mx: -2, my: -1 }}>
                              <TableSkeleton rows={3} columns={1} />
                            </Box>
                          </TableEmptyRow>
                        ) : bans.length === 0 ? (
                          <TableEmptyRow colSpan={2}>
                            <EmptyState compact animated={false} icon={Ban} title="No banned companies" description="Add companies you never want to apply to." />
                          </TableEmptyRow>
                        ) : (
                          bans.map((item) => (
                            <TableRow key={item.id} hover>
                              <PrimaryCell sx={{ maxWidth: 320 }} title={item.companyName}>{item.companyName}</PrimaryCell>
                              <TableCell align="right">
                                <RowActionsMenu
                                  label={`Actions for ${item.companyName}`}
                                  actions={[
                                    {
                                      id: "edit",
                                      label: "Edit",
                                      icon: Pencil,
                                      onSelect: () => {
                                        setBanError(null);
                                        setBanEditor({ mode: "edit", item });
                                      },
                                    },
                                    { id: "delete", label: "Delete", icon: Trash2, danger: true, onSelect: () => setBanToDelete(item) },
                                  ]}
                                />
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </Box>
                </SectionCard>

                <SectionCard
                  icon={<ShieldCheck size={17} />}
                  title="Banned matches"
                  description="Rows on the profile main sheet whose company matches a ban."
                  actions={matches.length > 0 ? <StatusChip status={`${matches.length} found`} tone="amber" /> : undefined}
                  flush
                >
                  {!connected ? (
                    <EmptyState compact animated={false} icon={ShieldCheck} title="Not connected" description="Connect Gmail on Settings to scan sheets." />
                  ) : bans.length === 0 ? (
                    <EmptyState compact animated={false} icon={ShieldCheck} title="Nothing to scan yet" description="Add banned companies to scan the profile main sheet." />
                  ) : matchesQuery.isPending ? (
                    <TableSkeleton rows={3} columns={3} />
                  ) : matchesQuery.isError ? (
                    <Box sx={{ p: 2.5 }}>
                      <Alert severity="error">{errorMessage(matchesQuery.error)}</Alert>
                    </Box>
                  ) : matches.length === 0 ? (
                    <EmptyState compact animated={false} icon={CircleCheck} title="All clear" description="No banned companies on the profile main sheet." />
                  ) : (
                    <Box sx={{ p: { xs: 1.5, md: 2 } }}>
                      <DataTableFrame maxHeight={420}>
                        <Table stickyHeader size="small" sx={{ minWidth: 480 }}>
                          <TableHead>
                            <TableRow>
                              <TableCell align="left">Company</TableCell>
                              <TableCell align="left">Position</TableCell>
                              <TableCell align="left">Ban</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {matches.map((match) => (
                              <MatchRow key={`${match.link}-${match.companyName}-${match.position}`} match={match} />
                            ))}
                          </TableBody>
                        </Table>
                      </DataTableFrame>
                    </Box>
                  )}
                </SectionCard>
              </Box>
            </>
          ) : null}
        </Box>
      </PageStagger>
      <ConfirmDialog
        open={toDelete}
        title="Delete pipeline entry?"
        description="Listings already on the profile sheet stay."
        confirmLabel="Delete entry"
        pending={deleteMutation.isPending}
        onClose={() => setToDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
      >
        {deleteMutation.isError ? <Alert severity="error">{errorMessage(deleteMutation.error)}</Alert> : null}
      </ConfirmDialog>
      {banEditor ? (
        <BannedCompanyDialog
          title={banEditor.mode === "create" ? "New banned company" : "Edit banned company"}
          initialName={banEditor.mode === "edit" ? banEditor.item.companyName : ""}
          error={banError}
          isSaving={createBanMutation.isPending || updateBanMutation.isPending}
          onClose={() => setBanEditor(null)}
          onSave={(companyName) => {
            if (banEditor.mode === "create") {
              createBanMutation.mutate(companyName);
              return;
            }
            updateBanMutation.mutate({ companyId: banEditor.item.id, companyName });
          }}
        />
      ) : null}
      <ConfirmDialog
        open={banToDelete !== null}
        title="Delete banned company?"
        description={banToDelete ? `Remove ${banToDelete.companyName} from this profile?` : undefined}
        confirmLabel="Delete company"
        pending={deleteBanMutation.isPending}
        onClose={() => setBanToDelete(null)}
        onConfirm={() => banToDelete && deleteBanMutation.mutate(banToDelete.id)}
      />
    </PageContainer>
  );
}

const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

function MatchRow({ match }: { match: ProfileBannedMatch }) {
  return (
    <TableRow hover>
      <PrimaryCell sx={{ maxWidth: 220 }} title={match.companyName}>{match.companyName}</PrimaryCell>
      <TableCell align="left" sx={{ maxWidth: 280, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={match.position}>
        {match.position}
      </TableCell>
      <TableCell align="left">
        <StatusChip status={match.matchedBan} tone="red" />
      </TableCell>
    </TableRow>
  );
}

function BannedCompanyDialog({
  title,
  initialName,
  error,
  isSaving,
  onClose,
  onSave,
}: {
  title: string;
  initialName: string;
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (companyName: string) => void;
}) {
  const [companyName, setCompanyName] = useState(initialName);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(companyName);
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogHeading icon={Ban} title={title} description="Listings from this company are skipped for this profile." onClose={onClose} closeDisabled={isSaving} />
        <DialogContent>
          <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              autoFocus
              fullWidth
              required
              label="Company name"
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving || companyName.trim().length === 0} loading={isSaving}>
            Save
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
