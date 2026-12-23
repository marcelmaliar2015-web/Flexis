import Alert from "@mui/material/Alert";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { AreaUnavailable } from "@/shared/auth/AreaGate";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Coins, ExternalLink, FileSearch, FileSpreadsheet, SquareArrowOutUpRight, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import {
  formatPrice,
  formatRate,
  parseRate,
} from "@/features/jobApplication/financialUi";
import { ProfileInfoPanel } from "@/features/jobApplication/ProfileInfoPanel";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import { DetailList } from "@/features/jobApplication/jobApplicationUi";
import { getJobFinancialBoard, jobFinancialQueryKey, updateJobFinancialRates } from "@/shared/api/financial";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import {
  listProfileBannedCompanies,
  profileBannedQueryKey,
} from "@/shared/api/jobCatalog";
import { getJobPipelineBoard, jobPipelineQueryKey } from "@/shared/api/pipeline";
import { isQueryLoading } from "@/shared/api/queryState";
import { appPaths } from "@/shared/config/paths";
import { userFacingError } from "@/shared/api/errors";
import {
  Bone,
  CardSkeleton,
  EmptyState,
  Field,
  NumericCell,
  PageContainer,
  PageHeader,
  PageStagger,
  SectionCard,
  StatusChip,
  TableSkeleton,
} from "@/ui/page";

const backLink = (
  <Link component={RouterLink} to={appPaths.jobApplication} underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, color: "text.secondary", fontWeight: 600 }}>
    <ArrowLeft size={14} /> Job Application
  </Link>
);

/** Part of the Profiles tab: hidden with it (ADR 066). */
export function JobApplicationProfilePage() {
  const canView = usePermissions().canViewTab("JobApplication", "profiles");
  if (!canView) {
    return <AreaUnavailable label="This page" detail="It belongs to a Job Application tab you don't have access to." />;
  }

  return <JobApplicationProfilePageContent />;
}

function JobApplicationProfilePageContent() {
  const { entryId } = useParams<{ entryId: string }>();
  const queryClient = useQueryClient();
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;
  const financialQuery = useQuery({
    queryKey: jobFinancialQueryKey,
    queryFn: getJobFinancialBoard,
    enabled: Boolean(entryId),
  });
  const pipelineQuery = useQuery({
    queryKey: jobPipelineQueryKey,
    queryFn: getJobPipelineBoard,
    enabled: Boolean(entryId),
  });
  const row = financialQuery.data?.rows.find((item) => item.entryId === entryId);
  const entry = pipelineQuery.data?.entries.find((item) => item.id === entryId);
  const profileId = row?.profileId ?? entry?.profileId ?? "";
  const bannedQuery = useQuery({
    queryKey: profileBannedQueryKey(profileId),
    queryFn: () => listProfileBannedCompanies(profileId),
    enabled: Boolean(profileId),
  });
  const [applyRate, setApplyRate] = useState("");
  const [bonusRate, setBonusRate] = useState("");
  const [rateError, setRateError] = useState<string | null>(null);

  useEffect(() => {
    if (!row) {
      return;
    }

    setApplyRate(formatRate(row.applyRate));
    setBonusRate(formatRate(row.bonusRate));
    setRateError(null);
  }, [row]);

  const ratesMutation = useMutation({
    mutationFn: ({ applyRate: nextApply, bonusRate: nextBonus }: { applyRate: number; bonusRate: number }) =>
      updateJobFinancialRates(entryId ?? "", {
        applyRate: nextApply,
        bonusRate: nextBonus,
      }),
    onSuccess: async () => {
      setRateError(null);
      await refreshJobApplicationWorkspace(queryClient);
    },
    onError: (error) => {
      setRateError(userFacingError(error) ?? "Could not save rates.");
    },
  });

  function saveRates() {
    const nextApply = parseRate(applyRate);
    const nextBonus = parseRate(bonusRate);
    if (nextApply === null || nextBonus === null) {
      setRateError("Rates must be numbers from 0 to 10000.");
      return;
    }

    ratesMutation.mutate({ applyRate: nextApply, bonusRate: nextBonus });
  }

  const loading = isQueryLoading(financialQuery.data, financialQuery.isPending)
    || isQueryLoading(pipelineQuery.data, pipelineQuery.isPending);

  if (!entryId) {
    return null;
  }

  if (!loading && !row) {
    return (
      <PageContainer maxWidth={1200}>
        <PageHeader overline={backLink} title="Profile" />
        <SectionCard>
          <EmptyState
            animated={false}
            icon={FileSearch}
            title="Profile row not found"
            description="This profile row was not found. It may have been deleted."
            action={
              <Button component={RouterLink} to={appPaths.jobApplication} startIcon={<ArrowLeft size={16} />}>
                Back to Job Application
              </Button>
            }
          />
        </SectionCard>
      </PageContainer>
    );
  }

  const periods = row
    ? [
        { label: "Today", applied: row.todayApplied, interviews: row.todayInterviews, total: row.todayTotal, price: row.todayPrice },
        { label: "Main", applied: row.applied, interviews: row.interviews, total: row.total, price: row.price },
        { label: "Archived", applied: row.archivedApplied, interviews: row.archivedInterviews, total: row.archivedTotal, price: row.archivedPrice },
        { label: "Lifetime", applied: row.lifetimeApplied, interviews: row.lifetimeInterviews, total: row.lifetimeTotal, price: row.lifetimePrice, strong: true },
      ]
    : [];
  const bans = bannedQuery.data ?? [];

  return (
    <PageContainer maxWidth={1200}>
      <PageStagger id="job-application-profile">
        <PageHeader
          overline={backLink}
          title={row?.profileTitle ?? <Bone width={220} height={28} radius={8} />}
          description={row?.sourceLabel ?? "Loading source…"}
          actions={
            <>
              {row?.profileUrl ? (
                <Button variant="outlined" component="a" href={row.profileUrl} target="_blank" rel="noopener noreferrer" startIcon={<FileSpreadsheet size={16} />}>
                  Open sheet
                </Button>
              ) : null}
              <Button component={RouterLink} to={appPaths.jobApplicationPipeline(entryId)} startIcon={<Workflow size={16} />}>
                Open pipeline row
              </Button>
            </>
          }
        />
        <Box sx={{ display: "grid", gap: 3 }}>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(0, 2fr)" }, alignItems: "start" }}>
            <SectionCard icon={<FileSpreadsheet size={17} />} title="Sheet and pairing" description="Where listings for this profile come from and go to.">
              {loading ? (
                <Box sx={{ display: "grid", gap: 1.5 }}>
                  <Bone width="40%" height={10} />
                  <Bone width="70%" height={12} />
                  <Bone width="40%" height={10} />
                  <Bone width="85%" height={12} />
                </Box>
              ) : (
                <DetailList
                  columns={1}
                  items={[
                    { label: "Source", value: row?.sourceLabel ?? "—" },
                    {
                      label: "Profile sheet",
                      value: row?.profileUrl ? (
                        <Link href={row.profileUrl} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, wordBreak: "break-all" }}>
                          {row.profileUrl}
                          <ExternalLink size={13} style={{ flexShrink: 0 }} />
                        </Link>
                      ) : (
                        <Box component="span" sx={{ color: "text.secondary" }}>
                          No sheet URL yet. Connect Gmail on Settings, then create the profile on Job Application → Profiles.
                        </Box>
                      ),
                    },
                  ]}
                />
              )}
            </SectionCard>

            <SectionCard
              icon={<Coins size={17} />}
              title="Rates"
              description="Price per applied row and per finished interview for this pipeline row."
              footer={
                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button onClick={saveRates} disabled={!row || ratesMutation.isPending} loading={ratesMutation.isPending}>
                    Save rates
                  </Button>
                </Box>
              }
            >
              <Box sx={{ display: "grid", gap: 2 }}>
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                  <Field
                    size="small"
                    label="Apply rate"
                    value={applyRate}
                    onChange={(event) => setApplyRate(event.target.value)}
                    disabled={!row || ratesMutation.isPending}
                    startAdornment={<InputAdornment position="start">$</InputAdornment>}
                    inputProps={{ inputMode: "decimal" }}
                  />
                  <Field
                    size="small"
                    label="Bonus rate"
                    value={bonusRate}
                    onChange={(event) => setBonusRate(event.target.value)}
                    disabled={!row || ratesMutation.isPending}
                    startAdornment={<InputAdornment position="start">$</InputAdornment>}
                    inputProps={{ inputMode: "decimal" }}
                  />
                </Box>
                {rateError ? <Alert severity="error">{rateError}</Alert> : null}
              </Box>
            </SectionCard>
          </Box>

          <SectionCard
            title="Apply status"
            description="Today is since midnight: rows marked Applied and interviews finished today. Main is the full profile sheet. Applied and Interview drive price with the rates above."
            flush
          >
            {row ? (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small" sx={{ minWidth: 520 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell align="left">Period</TableCell>
                      <TableCell align="right">Applied</TableCell>
                      <TableCell align="right">Interviews</TableCell>
                      <TableCell align="right">Listings</TableCell>
                      <TableCell align="right">Price</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {periods.map((period) => (
                      <TableRow key={period.label} hover>
                        <TableCell align="left" sx={{ fontWeight: 600 }}>{period.label}</TableCell>
                        <NumericCell>{period.applied}</NumericCell>
                        <NumericCell>{period.interviews}</NumericCell>
                        <NumericCell>{period.total}</NumericCell>
                        <NumericCell sx={{ fontWeight: period.strong ? 700 : 600 }}>{formatPrice(period.price)}</NumericCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            ) : (
              <TableSkeleton rows={4} columns={5} />
            )}
          </SectionCard>

          {profileId ? <ProfileInfoPanel actionsEnabled={connected} profileId={profileId} /> : <CardSkeleton lines={4} />}

          <SectionCard
            icon={<Ban size={17} />}
            title="Banned companies"
            description="Listings from these companies are skipped for this profile."
            actions={
              <Button component={RouterLink} to={appPaths.jobApplicationPipeline(entryId)} variant="text" size="small" endIcon={<SquareArrowOutUpRight size={14} />}>
                Manage on pipeline row
              </Button>
            }
          >
            {bannedQuery.isPending && profileId ? (
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {[90, 120, 70].map((width, index) => (
                  <Bone key={index} width={width} height={22} radius={6} />
                ))}
              </Box>
            ) : bans.length === 0 ? (
              <Box sx={{ color: "text.secondary", fontSize: 14 }}>No banned companies for this profile.</Box>
            ) : (
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {bans.map((item) => (
                  <StatusChip key={item.id} status={item.companyName} tone="red" plain />
                ))}
              </Box>
            )}
          </SectionCard>
        </Box>
      </PageStagger>
    </PageContainer>
  );
}
