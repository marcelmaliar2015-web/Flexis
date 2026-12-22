import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormLabel from "@mui/material/FormLabel";
import Link from "@mui/material/Link";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, ExternalLink, FileText, RefreshCw, Search, SearchX, X } from "lucide-react";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { userFacingError } from "@/shared/api/errors";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import {
  jobFinancialQueryKey,
  jobStatisticsQueryKey,
} from "@/shared/api/financial";
import { reindexJobListingProjections } from "@/shared/api/jobListingProjection";
import {
  getJobSearchMeta,
  jobSearchMetaQueryKey,
  searchJobListings,
} from "@/shared/api/jobSearch";
import { isQueryLoading } from "@/shared/api/queryState";
import type { JobSearchHit, JobSearchRequest } from "@/shared/types/jobSearch";
import { DataTableFrame, EmptyState, Field, SectionCard, StatusChip } from "@/ui/page";
import { statusColors } from "@/ui/status";

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sourceLabel(source: string): string {
  if (source === "search-base") {
    return "Search base";
  }
  if (source === "profile") {
    return "Profile main";
  }
  if (source === "id-record") {
    return "No longer on a sheet";
  }
  if (source === "profile-archive") {
    return "Archive";
  }
  if (source.startsWith("profile-archive:")) {
    const tab = source.slice("profile-archive:".length).trim();
    return tab.length > 0 ? `Archive ${tab}` : "Archive";
  }
  return source;
}

function scoreTone(score: number): "green" | "amber" | "red" | "gray" {
  if (score >= 80) {
    return "green";
  }
  if (score >= 55) {
    return "amber";
  }
  if (score >= 28) {
    return "red";
  }
  return "gray";
}

function ScoreCell({ score }: { score: number }) {
  const theme = useTheme();
  const colors = statusColors(scoreTone(score), theme.palette.mode);
  const value = Math.min(100, Math.max(0, score));
  return (
    <Box sx={{ display: "grid", gap: "6px", minWidth: 96 }}>
      <Box component="span" sx={{ fontSize: 13, fontWeight: 650, fontVariantNumeric: "tabular-nums", color: colors.fg }}>
        {score.toFixed(1)}%
      </Box>
      <Box role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} aria-label="Similarity" sx={{ height: 6, borderRadius: 99, bgcolor: alpha(colors.solid, 0.16), overflow: "hidden" }}>
        <Box sx={{ width: `${value}%`, height: "100%", borderRadius: 99, bgcolor: colors.solid }} />
      </Box>
    </Box>
  );
}

function TruncatedText({ value, width }: { value: string; width: number }) {
  if (!value) {
    return <Box component="span" sx={{ color: "text.secondary" }}>—</Box>;
  }
  return (
    <Tooltip title={value} placement="top-start" enterDelay={400}>
      <Box component="span" sx={{ display: "block", maxWidth: width, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {value}
      </Box>
    </Tooltip>
  );
}

function JdPreview({ value }: { value: string }) {
  if (!value.trim()) {
    return <Box component="span" sx={{ color: "text.secondary" }}>—</Box>;
  }

  return (
    <Tooltip
      title={<Box sx={{ maxHeight: 280, overflow: "auto", whiteSpace: "pre-wrap" }}>{value.length > 1200 ? `${value.slice(0, 1200)}…` : value}</Box>}
      placement="left"
      enterDelay={400}
    >
      <Box
        sx={{
          maxWidth: 280,
          fontSize: 13,
          color: "text.secondary",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {value}
      </Box>
    </Tooltip>
  );
}

function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <FormControl fullWidth size="small" sx={{ display: "grid", gap: "6px" }}>
      <FormLabel id={id}>{label}</FormLabel>
      <Select labelId={id} value={value} displayEmpty onChange={(event) => onChange(event.target.value)}>
        {children}
      </Select>
    </FormControl>
  );
}

function ExternalCellLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontWeight: 550, whiteSpace: "nowrap" }}>
      {icon}
      {label}
    </Link>
  );
}

export function JobApplicationSearchTab() {
  const queryClient = useQueryClient();
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;
  const metaQuery = useQuery({
    queryKey: jobSearchMetaQueryKey,
    queryFn: getJobSearchMeta,
    enabled: connected,
  });
  const [listingId, setListingId] = useState("");
  const [profile, setProfile] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [position, setPosition] = useState("");
  const [link, setLink] = useState("");
  const [jd, setJd] = useState("");
  const [status, setStatus] = useState("");
  const [resultError, setResultError] = useState<string | null>(null);
  const [hits, setHits] = useState<JobSearchHit[] | null>(null);
  const [scanned, setScanned] = useState(0);
  const [reindexNotice, setReindexNotice] = useState<string | null>(null);

  const meta = metaQuery.data;
  const metaLoading = isQueryLoading(metaQuery.data, metaQuery.isPending);

  const searchMutation = useMutation({
    mutationFn: (request: JobSearchRequest) => searchJobListings(request),
    onSuccess: (result) => {
      setHits(result.items);
      setScanned(result.scanned);
      setResultError(null);
    },
    onError: (error) => {
      setResultError(userFacingError(error) ?? "Search failed.");
      setHits(null);
    },
  });

  const reindexMutation = useMutation({
    mutationFn: reindexJobListingProjections,
    onSuccess: async (result) => {
      setReindexNotice(`Reindexed ${result.pulled} spreadsheet${result.pulled === 1 ? "" : "s"} from Drive.`);
      setResultError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: jobSearchMetaQueryKey }),
        queryClient.invalidateQueries({ queryKey: jobFinancialQueryKey }),
        queryClient.invalidateQueries({ queryKey: jobStatisticsQueryKey }),
      ]);
    },
    onError: (error) => {
      setReindexNotice(null);
      setResultError(userFacingError(error) ?? "Reindex failed.");
    },
  });

  const profiles = meta?.profiles ?? [];
  const statuses = meta?.statuses ?? [];

  const hasQuery = useMemo(
    () =>
      [listingId, profile, companyName, position, link, jd, status].some((value) => value.trim().length > 0),
    [companyName, jd, link, listingId, position, profile, status],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const idText = listingId.trim();
    if (idText && !/^(fx)?[-\s#_]*\d{1,9}$/i.test(idText)) {
      setResultError(`"${idText}" isn't a job ID. Enter it like FX-00123 (or just 123).`);
      setHits(null);
      return;
    }
    searchMutation.mutate({
      profile: blankToNull(profile),
      companyName: blankToNull(companyName),
      position: blankToNull(position),
      link: blankToNull(link),
      jd: blankToNull(jd),
      status: blankToNull(status),
      id: blankToNull(listingId),
    });
  }

  function handleClear() {
    setListingId("");
    setProfile("");
    setCompanyName("");
    setPosition("");
    setLink("");
    setJd("");
    setStatus("");
    setHits(null);
    setScanned(0);
    setResultError(null);
    setReindexNotice(null);
  }

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      {!connected ? (
        <Alert severity="info">Connect Gmail on Settings (Job Application) to search listings.</Alert>
      ) : null}
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <SectionCard
          icon={<Search size={17} />}
          title="Listing search"
          description="ID, Profile and Status are exact filters; Company, Position, Link and JD use weighted fuzzy ranking. Every job with a resume and a link has a permanent ID (e.g. FX-00123), also in the profile sheet's ID column."
          actions={
            meta?.searchBaseUrl ? (
              <Button variant="text" size="small" component="a" href={meta.searchBaseUrl} target="_blank" rel="noopener noreferrer" endIcon={<ExternalLink size={14} />}>
                Search base sheet
              </Button>
            ) : undefined
          }
          footer={
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Tooltip title="Rebuild the listing index after editing sheets outside Flexis">
                <span>
                  <Button
                    type="button"
                    variant="text"
                    color="inherit"
                    startIcon={<RefreshCw size={15} />}
                    onClick={() => reindexMutation.mutate()}
                    disabled={!connected || reindexMutation.isPending || searchMutation.isPending}
                    loading={reindexMutation.isPending}
                  >
                    Reindex from Sheets
                  </Button>
                </span>
              </Tooltip>
              <Box sx={{ flex: 1 }} />
              <Button type="button" variant="outlined" startIcon={<X size={15} />} onClick={handleClear} disabled={searchMutation.isPending}>
                Clear
              </Button>
              <Button
                type="submit"
                startIcon={<Search size={15} />}
                disabled={!connected || searchMutation.isPending}
                loading={searchMutation.isPending}
              >
                {hasQuery ? "Search" : "Browse all"}
              </Button>
            </Box>
          }
        >
          <Box sx={{ display: "grid", gap: 2 }}>
            {metaLoading && connected ? <LinearProgress aria-label="Loading search filters" /> : null}
            {reindexNotice ? (
              <Alert severity="success" icon={<CircleCheck size={18} />}>
                {reindexNotice}
              </Alert>
            ) : null}
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" } }}>
              <Field
                label="Job ID"
                placeholder="FX-00123"
                value={listingId}
                onChange={(event) => setListingId(event.target.value)}
                size="small"
                inputProps={{ spellCheck: false }}
              />
              <SelectField label="Profile" value={profile} onChange={setProfile}>
                <MenuItem value="">All profiles</MenuItem>
                {profiles.map((item) => (
                  <MenuItem key={`${item.profileId ?? "name"}:${item.title}`} value={item.title}>
                    {item.title}
                  </MenuItem>
                ))}
              </SelectField>
              <SelectField label="Status" value={status} onChange={setStatus}>
                <MenuItem value="">Any status</MenuItem>
                {statuses.map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))}
              </SelectField>
            </Box>
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, alignItems: "start" }}>
              <Field label="Company name" value={companyName} onChange={(event) => setCompanyName(event.target.value)} size="small" />
              <Field label="Position" value={position} onChange={(event) => setPosition(event.target.value)} size="small" />
              <Field label="Link" value={link} onChange={(event) => setLink(event.target.value)} size="small" inputProps={{ spellCheck: false }} />
              <Field label="JD" helper="Paste a few lines of the job description." value={jd} onChange={(event) => setJd(event.target.value)} size="small" multiline minRows={2} />
            </Box>
            {resultError ? <Alert severity="error">{resultError}</Alert> : null}
          </Box>
        </SectionCard>
      </Box>

      {hits ? (
        <SectionCard
          title="Results"
          description={`${hits.length} match${hits.length === 1 ? "" : "es"} · scanned ${scanned} listing${scanned === 1 ? "" : "s"}`}
          flush
        >
          {hits.length === 0 ? (
            <EmptyState compact animated={false} icon={SearchX} title="No listings matched" description="Broaden the text fields or clear the Profile / Status filters." />
          ) : (
            <Box sx={{ p: { xs: 1.5, md: 2 } }}>
              <DataTableFrame maxHeight={640}>
                <Table stickyHeader size="small" sx={{ minWidth: 1240 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell align="right" sx={{ width: 56 }}>Rank</TableCell>
                      <TableCell align="left">ID</TableCell>
                      <TableCell align="left">Similarity</TableCell>
                      <TableCell align="left">Company</TableCell>
                      <TableCell align="left">Position</TableCell>
                      <TableCell align="left">Profile</TableCell>
                      <TableCell align="left">Status</TableCell>
                      <TableCell align="left">Source</TableCell>
                      <TableCell align="left">Links</TableCell>
                      <TableCell align="left">JD</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {hits.map((hit) => (
                      <TableRow hover key={`${hit.source}:${hit.rank}:${hit.profile}:${hit.link}:${hit.companyName}`}>
                        <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums", color: "text.secondary", fontWeight: 600 }}>
                          {hit.rank}
                        </TableCell>
                        <TableCell align="left" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontWeight: 650 }}>
                          {hit.listingId || "—"}
                        </TableCell>
                        <TableCell align="left">
                          <ScoreCell score={hit.score} />
                        </TableCell>
                        <TableCell align="left" sx={{ fontWeight: 600 }}>
                          <TruncatedText value={hit.companyName} width={200} />
                        </TableCell>
                        <TableCell align="left">
                          <TruncatedText value={hit.position} width={240} />
                        </TableCell>
                        <TableCell align="left" sx={{ color: "text.secondary" }}>
                          <TruncatedText value={hit.profile} width={160} />
                        </TableCell>
                        <TableCell align="left">{hit.status ? <StatusChip status={hit.status} /> : <Box component="span" sx={{ color: "text.secondary" }}>—</Box>}</TableCell>
                        <TableCell align="left">
                          <SourceTag label={sourceLabel(hit.source)} />
                        </TableCell>
                        <TableCell align="left">
                          <Box sx={{ display: "flex", gap: 1.5 }}>
                            {hit.link ? <ExternalCellLink href={hit.link} label="Posting" icon={<ExternalLink size={13} />} /> : null}
                            {hit.resumeUrl ? <ExternalCellLink href={hit.resumeUrl} label="Resume" icon={<FileText size={13} />} /> : null}
                            {!hit.link && !hit.resumeUrl ? <Box component="span" sx={{ color: "text.secondary" }}>—</Box> : null}
                          </Box>
                        </TableCell>
                        <TableCell align="left">
                          <JdPreview value={hit.jd} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </DataTableFrame>
            </Box>
          )}
        </SectionCard>
      ) : null}
    </Box>
  );
}

function SourceTag({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", height: 22, px: 1, borderRadius: "6px", fontSize: 12, fontWeight: 550, whiteSpace: "nowrap", color: "text.secondary", border: `1px solid ${theme.palette.divider}` }}>
      {label}
    </Box>
  );
}
