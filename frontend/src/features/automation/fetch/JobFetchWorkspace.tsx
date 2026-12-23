import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Rss } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EnginesSection } from "@/features/automation/fetch/EnginesSection";
import { FeedCard } from "@/features/automation/fetch/FeedCard";
import { FeedEditorDialog } from "@/features/automation/fetch/FeedEditorDialog";
import { PresetEditorDialog } from "@/features/automation/fetch/PresetEditorDialog";
import { PresetsSection } from "@/features/automation/fetch/PresetsSection";
import { RunHistorySection } from "@/features/automation/fetch/RunHistorySection";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { jobCatalogQueryKey, listJobCatalogItems } from "@/shared/api/jobCatalog";
import { getFetchOverview, jobFetchOverviewQueryKey, jobFetchRootQueryKey } from "@/shared/api/jobFetch";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { FetchFeed, FetchOverview, FetchPreset } from "@/shared/types/jobFetch";
import { CardSkeleton, EmptyState, ErrorState, SectionCard } from "@/ui/page";

/** Overview query shared by the Automation page (tab busy dot) and the workspace: 3 s while a feed runs, else 30 s. */
export function useJobFetchOverview() {
  return useQuery({
    queryKey: jobFetchOverviewQueryKey,
    queryFn: getFetchOverview,
    refetchInterval: (query) => (query.state.data?.feeds.some((feed) => feed.running) ? 3_000 : 30_000),
  });
}

type FeedEditorState = { feed: FetchFeed | null; key: number } | null;
type PresetEditorState = { preset: FetchPreset | null; key: number } | null;

/** Automation → Sources: feeds, search presets, engines & connections, and run history (ADR 064). */
export function JobFetchWorkspace() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const canEdit = permissions.canEditTab("Automation", "sources");
  const canEditSession = permissions.canEdit("Integrations");
  const overviewQuery = useJobFetchOverview();
  const sourcesQuery = useQuery({ queryKey: jobCatalogQueryKey("sources"), queryFn: () => listJobCatalogItems("sources") });
  const [feedEditor, setFeedEditor] = useState<FeedEditorState>(null);
  const [presetEditor, setPresetEditor] = useState<PresetEditorState>(null);
  const overview = overviewQuery.data;
  const anyRunning = Boolean(overview?.feeds.some((feed) => feed.running));

  // When a run ends, refresh the run history, the boards (last read) and the tab row counts.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !anyRunning) {
      void queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
      void queryClient.invalidateQueries({ queryKey: ["job-catalog", "sources"] });
    }
    wasRunning.current = anyRunning;
  }, [anyRunning, queryClient]);

  if (!overview) {
    return overviewQuery.isError ? (
      <SectionCard title="Job fetch" icon={<Rss size={18} />}>
        <ErrorState compact message="Could not load the job fetch settings." onRetry={() => void overviewQuery.refetch()} retrying={overviewQuery.isFetching} />
      </SectionCard>
    ) : (
      <Box sx={{ display: "grid", gap: 3 }}>
        <CardSkeleton lines={4} />
        <CardSkeleton lines={3} />
      </Box>
    );
  }

  const sources = sourcesQuery.data ?? [];
  const sourceTitle = (id: string | null) => sources.find((item) => item.id === id)?.title ?? null;
  const openPreset = (presetId: string | null) => {
    const preset = presetId ? overview.presets.find((item) => item.id === presetId) ?? null : null;
    setPresetEditor({ preset, key: Date.now() });
  };
  const jobrightExpired = overview.jobright.sessionState === "expired"
    && overview.feeds.some((feed) => feed.engines.some((engine) => engine.engine === "jobright" && engine.enabled));

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <SectionCard
        title="Job fetch feeds"
        icon={<Rss size={18} />}
        description="Each feed adds new jobs to one source tab from one or more engines, filtered by a search preset. Rows already in the tab are never changed."
        actions={
          <Button size="small" startIcon={<Plus size={15} />} disabled={!canEdit} onClick={() => setFeedEditor({ feed: null, key: Date.now() })}>
            New feed
          </Button>
        }
      >
        <Box sx={{ display: "grid", gap: 2 }}>
          {jobrightExpired ? (
            <Alert severity="warning">
              The jobright session expired, so feeds skip the jobright engine until you paste a fresh one under Engines &amp; connections below.
            </Alert>
          ) : null}
          {overview.feeds.length === 0 ? (
            <EmptyState
              compact
              icon={Rss}
              title="No feeds yet"
              description="Create a feed to choose a target tab, a search preset and the engines that fill it."
              action={
                <Button startIcon={<Plus size={15} />} disabled={!canEdit} onClick={() => setFeedEditor({ feed: null, key: Date.now() })}>
                  New feed
                </Button>
              }
            />
          ) : (
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", xl: overview.feeds.length > 1 ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)" } }}>
              {overview.feeds.map((feed) => (
                <FeedCard
                  key={feed.id}
                  feed={feed}
                  overview={overview}
                  sourceTitle={sourceTitle(feed.sourceId)}
                  readOnly={!canEdit}
                  timeZone={timeZone}
                  onEdit={() => setFeedEditor({ feed, key: Date.now() })}
                  onEditPreset={() => openPreset(feed.presetId)}
                />
              ))}
            </Box>
          )}
        </Box>
      </SectionCard>

      <PresetsSection overview={overview} readOnly={!canEdit} onEdit={(preset) => setPresetEditor({ preset, key: Date.now() })} />

      <EnginesSection overview={overview} canEdit={canEdit} canEditSession={canEditSession} timeZone={timeZone} />

      <RunHistorySection feeds={overview.feeds} timeZone={timeZone} anyRunning={anyRunning} />

      {feedEditor ? (
        <FeedEditorDialog
          key={feedEditor.key}
          open
          feed={feedEditor.feed ? latestFeed(overview, feedEditor.feed) : null}
          overview={overview}
          sources={sources}
          readOnly={!canEdit}
          onClose={() => setFeedEditor(null)}
          onEditPreset={openPreset}
        />
      ) : null}
      {presetEditor ? (
        <PresetEditorDialog
          key={presetEditor.key}
          open
          preset={presetEditor.preset}
          options={overview.options}
          readOnly={!canEdit}
          onClose={() => setPresetEditor(null)}
        />
      ) : null}
    </Box>
  );
}

function latestFeed(overview: FetchOverview, feed: FetchFeed): FetchFeed {
  return overview.feeds.find((item) => item.id === feed.id) ?? feed;
}
