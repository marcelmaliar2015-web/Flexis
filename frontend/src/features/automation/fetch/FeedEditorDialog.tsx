import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Rss } from "lucide-react";
import { useState } from "react";
import { Note, SubSection } from "@/features/automation/automationUi";
import { FeedEngineList, engineLimitValid, lookupEngines, type EngineDraft } from "@/features/automation/fetch/FeedEngineList";
import { scheduleLabel } from "@/features/automation/fetch/fetchUi";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { listSourceLocations, sourceLocationsQueryKey } from "@/shared/api/jobCatalog";
import { createFetchFeed, fetchErrorMessage, jobFetchRootQueryKey, updateFetchFeed } from "@/shared/api/jobFetch";
import type { JobCatalogItem } from "@/shared/types/jobCatalog";
import type { FetchFeed, FetchFeedWrite, FetchOverview } from "@/shared/types/jobFetch";
import { LabeledControl, SettingRow, SettingRows } from "@/ui/page";

type FeedDraft = {
  name: string;
  enabled: boolean;
  sourceId: string;
  locationSheetId: string;
  presetId: string;
  engines: EngineDraft[];
  maxNewJobs: string;
  catchUp: boolean;
  intervalHours: number;
  learnCompanies: boolean;
};

function draftFrom(feed: FetchFeed | null, overview: FetchOverview): FeedDraft {
  const order = overview.engines.map((engine) => engine.key);
  if (feed) {
    const listed = feed.engines.map((engine) => engine.engine);
    const missing = order.filter((key) => !listed.includes(key));
    return {
      name: feed.name,
      enabled: feed.enabled,
      sourceId: feed.sourceId ?? "",
      locationSheetId: feed.locationSheetId === null ? "" : String(feed.locationSheetId),
      presetId: feed.presetId,
      engines: [
        ...feed.engines.map((engine) => ({
          engine: engine.engine,
          enabled: engine.enabled,
          limit: engine.maxNewJobs === null ? "" : String(engine.maxNewJobs),
          keywords: engine.keywords ?? [],
          lookup: engine.companyLookup ?? (engine.engine === "himalayas" && feed.companyLookups > 0 ? "matching" : "off"),
        })),
        ...missing.map((key) => ({ engine: key, enabled: false, limit: "", keywords: [], lookup: "off" })),
      ],
      maxNewJobs: String(feed.maxNewJobs),
      catchUp: feed.catchUpShortfall,
      intervalHours: feed.intervalHours,
      learnCompanies: feed.learnCompanies,
    };
  }

  const jobrightTaken = overview.feeds.some((item) => item.engines.some((engine) => engine.engine === "jobright" && engine.enabled));
  return {
    name: "",
    enabled: true,
    sourceId: "",
    locationSheetId: "",
    presetId: overview.presets[0]?.id ?? "",
    engines: overview.engines.map((engine) => ({
      engine: engine.key,
      enabled: engine.ready && !(engine.key === "jobright" && jobrightTaken),
      limit: "",
      keywords: [],
      lookup: "off",
    })),
    maxNewJobs: "50",
    catchUp: false,
    intervalHours: 0,
    learnCompanies: false,
  };
}

function writeFrom(draft: FeedDraft): FetchFeedWrite {
  return {
    name: draft.name.trim(),
    enabled: draft.enabled,
    sourceId: draft.sourceId === "" ? null : draft.sourceId,
    locationSheetId: draft.locationSheetId === "" ? null : Number(draft.locationSheetId),
    presetId: draft.presetId === "" ? null : draft.presetId,
    engines: draft.engines.map((engine) => ({
      engine: engine.engine,
      enabled: engine.enabled,
      maxNewJobs: engine.limit.trim() === "" ? null : Number(engine.limit),
      keywords: engine.engine === "himalayas" ? engine.keywords : [],
      companyLookup: lookupEngines.includes(engine.engine) ? engine.lookup : null,
    })),
    maxNewJobs: Number(draft.maxNewJobs),
    catchUpShortfall: draft.catchUp,
    intervalHours: draft.intervalHours,
    learnCompanies: draft.learnCompanies,
  };
}

/** Create or edit a feed. Mount with a `key` per feed so the form starts from its saved values. */
export function FeedEditorDialog({
  open,
  feed,
  overview,
  sources,
  readOnly,
  onClose,
  onEditPreset,
}: {
  open: boolean;
  feed: FetchFeed | null;
  overview: FetchOverview;
  sources: JobCatalogItem[];
  readOnly: boolean;
  onClose: () => void;
  onEditPreset: (presetId: string | null) => void;
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<FeedDraft>(() => draftFrom(feed, overview));
  const [error, setError] = useState<string | null>(null);
  const limit = overview.options.maxNewJobsLimit;

  const locationsQuery = useQuery({
    queryKey: sourceLocationsQueryKey(draft.sourceId),
    queryFn: () => listSourceLocations(draft.sourceId),
    enabled: draft.sourceId !== "",
  });

  const mutation = useMutation({
    mutationFn: () => (feed ? updateFetchFeed(feed.id, writeFrom(draft)) : createFetchFeed(writeFrom(draft))),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
      onClose();
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not save the feed.")),
  });

  function update(patch: Partial<FeedDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  const usable = sources.filter((item) => item.spreadsheetId.length > 0);
  const max = Number(draft.maxNewJobs);
  const maxValid = Number.isInteger(max) && max >= 1 && max <= limit;
  const enginesValid = draft.engines.every((engine) => engineLimitValid(engine.limit, limit));
  const anyEngine = draft.engines.some((engine) => engine.enabled);
  const jobrightTakenBy =
    overview.feeds.find((item) => item.id !== feed?.id && item.engines.some((engine) => engine.engine === "jobright" && engine.enabled))?.name ?? null;
  const blocker =
    draft.sourceId === "" || draft.locationSheetId === ""
      ? "Choose the source and location tab."
      : draft.presetId === ""
        ? "Choose a search preset."
        : !maxValid
          ? `New jobs per run must be 1 to ${limit}.`
          : !enginesValid
            ? "Fix the engine limits."
            : !anyEngine
              ? "Turn on at least one engine."
              : !lookupsValid(draft.companyLookups)
                ? `Himalayas company lookups must be 0 to ${maxCompanyLookups}.`
                : null;
  const running = Boolean(feed?.running);
  const disabled = readOnly || mutation.isPending;

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} fullWidth maxWidth="md" fullScreen={fullScreen} scroll="paper">
      <DialogHeading
        icon={Rss}
        title={feed ? `Edit feed · ${feed.name}` : "New feed"}
        description="A feed fills one source tab from one or more engines, using one search preset."
        onClose={onClose}
        closeDisabled={mutation.isPending}
      />
      <DialogContent dividers>
        <Box component="form" noValidate onSubmit={(event) => event.preventDefault()} sx={{ display: "grid", gap: 3 }}>
          {running ? <Alert severity="info">This feed is running. Save your changes after the run finishes.</Alert> : null}

          <SubSection title="Target">
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" } }}>
              <LabeledControl label="Name" htmlFor="feed-name" helper="Blank = source · tab.">
                <TextField id="feed-name" size="small" fullWidth value={draft.name} disabled={disabled} onChange={(event) => update({ name: event.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
              </LabeledControl>
              <LabeledControl label="Source" htmlFor="feed-source" helper={usable.length === 0 ? "Create a source on Job Application → Sources." : "Source sheet to add to."}>
                <TextField
                  select
                  id="feed-source"
                  size="small"
                  fullWidth
                  value={draft.sourceId}
                  disabled={disabled}
                  onChange={(event) => update({ sourceId: event.target.value, locationSheetId: "" })}
                >
                  <MenuItem value="">
                    <em>Not chosen</em>
                  </MenuItem>
                  {usable.map((item) => (
                    <MenuItem key={item.id} value={item.id}>
                      {item.title}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
              <LabeledControl
                label="Location tab"
                htmlFor="feed-location"
                helper={draft.sourceId === "" ? "Choose a source first." : locationsQuery.isPending ? "Loading tabs…" : "New jobs go at the bottom of this tab. One feed per tab."}
              >
                <TextField
                  select
                  id="feed-location"
                  size="small"
                  fullWidth
                  value={locationsQuery.data ? draft.locationSheetId : ""}
                  disabled={disabled || draft.sourceId === "" || locationsQuery.isPending}
                  onChange={(event) => update({ locationSheetId: event.target.value })}
                >
                  {(locationsQuery.data ?? []).map((location) => (
                    <MenuItem key={location.sheetId} value={String(location.sheetId)}>
                      {location.name}
                      {typeof location.rows === "number" ? ` (${location.rows} rows)` : ""}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
            </Box>
          </SubSection>

          <SubSection title="Search preset and volume">
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start" }}>
              <LabeledControl
                label="Search preset"
                htmlFor="feed-preset"
                helper="Filters every engine applies."
                action={
                  <Button size="small" variant="text" startIcon={<Pencil size={13} />} sx={{ py: 0, minHeight: 0 }} onClick={() => onEditPreset(draft.presetId || null)}>
                    {draft.presetId ? "Edit preset" : "New preset"}
                  </Button>
                }
              >
                <TextField select id="feed-preset" size="small" fullWidth value={draft.presetId} disabled={disabled} onChange={(event) => update({ presetId: event.target.value })}>
                  {overview.presets.map((preset) => (
                    <MenuItem key={preset.id} value={preset.id}>
                      {preset.name}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
              <LabeledControl label="New jobs per run" htmlFor="feed-max" helper={maxValid ? "Only jobs that pass and get added count." : `Enter 1 to ${limit}.`}>
                <TextField
                  id="feed-max"
                  size="small"
                  type="number"
                  fullWidth
                  value={draft.maxNewJobs}
                  error={!maxValid}
                  disabled={disabled}
                  onChange={(event) => update({ maxNewJobs: event.target.value })}
                  slotProps={{ htmlInput: { min: 1, max: limit, step: 1 } }}
                />
              </LabeledControl>
              <LabeledControl label="Schedule" htmlFor="feed-interval" helper="Counted from the start of the last run.">
                <TextField select id="feed-interval" size="small" fullWidth value={draft.intervalHours} disabled={disabled} onChange={(event) => update({ intervalHours: Number(event.target.value) })}>
                  {overview.options.intervalOptions.map((hours) => (
                    <MenuItem key={hours} value={hours}>
                      {scheduleLabel(hours)}
                    </MenuItem>
                  ))}
                </TextField>
              </LabeledControl>
            </Box>
            <SettingRows>
              <SettingRow
                title="Catch up on short runs"
                description={`When a run adds fewer than ${maxValid ? max : "New jobs per run"}, the shortfall is added to the next run (at most one extra run's worth). Failed or stopped runs count as short too.`}
                control={<Switch checked={draft.catchUp} disabled={disabled} onChange={(event) => update({ catchUp: event.target.checked })} slotProps={{ input: { "aria-label": "Catch up on short runs" } }} />}
              >
                {feed && feed.catchUpShortfall && !draft.catchUp && feed.carryOverJobs > 0 ? (
                  <Note color="warning.main">Saving with this off drops the {feed.carryOverJobs} carried-over job(s).</Note>
                ) : null}
              </SettingRow>
              <SettingRow
                title="Enabled"
                description="Off = the schedule is paused; Run now and Preview still work."
                control={<Switch checked={draft.enabled} disabled={disabled} onChange={(event) => update({ enabled: event.target.checked })} slotProps={{ input: { "aria-label": "Feed enabled" } }} />}
              />
            </SettingRows>
          </SubSection>

          <SubSection
            title="Engines"
            description="Engines run top to bottom; each adds up to its limit; the feed stops at its total; jobs found by several engines are added once."
          >
            <FeedEngineList
              engines={draft.engines}
              info={overview.engines}
              maxLimit={limit}
              jobrightTakenBy={jobrightTakenBy}
              disabled={disabled}
              onChange={(engines) => update({ engines })}
            />
          </SubSection>

          <SubSection
            title="Company directory"
            description="Greenhouse, Lever and Ashby are read company by company. To grow the directory from Himalayas or jobright, use the &quot;Add companies to the directory&quot; option on those engines above."
          >
            <SettingRows>
              <SettingRow
                title="Add companies from accepted jobs"
                description="After a run, companies whose accepted jobs link to Greenhouse, Lever or Ashby join the directory (no extra requests)."
                control={
                  <Switch
                    checked={draft.learnCompanies}
                    disabled={disabled}
                    onChange={(event) => update({ learnCompanies: event.target.checked })}
                    slotProps={{ input: { "aria-label": "Add companies from accepted jobs" } }}
                  />
                }
              />
            </SettingRows>
          </SubSection>
        </Box>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        {error ? (
          <Alert severity="error" sx={{ flex: "1 1 100%" }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
        {blocker && !error ? <Box sx={{ flex: 1, fontSize: 12.5, color: "text.secondary", pl: 1 }}>{blocker}</Box> : null}
        <Button variant="text" color="inherit" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button disabled={readOnly || blocker !== null || running || mutation.isPending} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          {feed ? "Save feed" : "Create feed"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
