import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormLabel from "@mui/material/FormLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Select from "@mui/material/Select";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, LockOpen, Timer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  createStatusUnlock,
  endStatusUnlock,
  extendStatusUnlock,
  getStatusUnlocks,
  statusUnlocksQueryKey,
} from "@/shared/api/automation";
import { userFacingError } from "@/shared/api/errors";
import { jobCatalogQueryKey, listJobCatalogItems } from "@/shared/api/jobCatalog";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { StatusUnlock, StatusUnlockScope, StatusUnlocks } from "@/shared/types/automation";
import { EmptyState, ErrorState, Field, LabeledControl, SectionCard, StatusChip, TableSkeleton } from "@/ui/page";

const durationOptions: { hours: number; label: string }[] = [
  { hours: 0.5, label: "30 minutes" },
  { hours: 1, label: "1 hour" },
  { hours: 2, label: "2 hours" },
  { hours: 6, label: "6 hours" },
  { hours: 12, label: "12 hours" },
  { hours: 24, label: "1 day" },
  { hours: 48, label: "2 days" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "7 days" },
];

const customDuration = -1;

function remaining(expiresAt: string, now: number): string {
  const minutes = Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 60_000));
  if (minutes < 60) {
    return `${minutes} min left`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours} h left` : `${hours} h ${rest} min left`;
  }
  return `${Math.round(hours / 24)} days left`;
}

function localInputToIso(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Temporarily opens profile Status cells past the 24-hour lock, for a chosen time. */
export function StatusUnlockCard() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const [profileId, setProfileId] = useState("");
  const [scope, setScope] = useState<StatusUnlockScope>("rows");
  const [rows, setRows] = useState("");
  const [addedFrom, setAddedFrom] = useState("");
  const [addedTo, setAddedTo] = useState("");
  const [duration, setDuration] = useState<number>(2);
  const [customHours, setCustomHours] = useState("4");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const profilesQuery = useQuery({
    queryKey: jobCatalogQueryKey("profiles"),
    queryFn: () => listJobCatalogItems("profiles"),
  });
  const unlocksQuery = useQuery({
    queryKey: statusUnlocksQueryKey,
    queryFn: getStatusUnlocks,
    refetchInterval: 60_000,
  });
  const profiles = profilesQuery.data ?? [];
  const maxHours = unlocksQuery.data?.maxHours ?? 720;
  const items = unlocksQuery.data?.items ?? [];
  const active = items.filter((item) => item.active && new Date(item.expiresAt).getTime() > now);
  const ended = items.filter((item) => !active.includes(item));

  useEffect(() => {
    if (!profileId && profiles.length > 0) {
      setProfileId(profiles[0].id);
    }
  }, [profileId, profiles]);

  const hours = duration === customDuration ? Number(customHours) : duration;
  const hoursValid = Number.isFinite(hours) && hours >= 0.25 && hours <= maxHours;
  const scopeValid =
    scope === "all" || (scope === "rows" ? rows.trim().length > 0 : Boolean(addedFrom || addedTo));
  const canSubmit = Boolean(profileId) && hoursValid && scopeValid;
  const untilPreview = useMemo(
    () => (hoursValid ? formatDateTime(now + hours * 3_600_000, timeZone) : null),
    [hours, hoursValid, now, timeZone],
  );

  function onResult(result: StatusUnlocks) {
    setError(null);
    setNotice(result.notice ?? null);
    queryClient.setQueryData(statusUnlocksQueryKey, result);
    setNow(Date.now());
  }

  function onFailure(failure: unknown) {
    setNotice(null);
    setError(userFacingError(failure) ?? "Could not update the unlock.");
  }

  const create = useMutation({
    mutationFn: () =>
      createStatusUnlock({
        profileId,
        scope,
        rows: scope === "rows" ? rows : null,
        addedFrom: scope === "added" ? localInputToIso(addedFrom) : null,
        addedTo: scope === "added" ? localInputToIso(addedTo) : null,
        hours,
      }),
    onSuccess: (result) => {
      onResult(result);
      setRows("");
    },
    onError: onFailure,
  });
  const end = useMutation({ mutationFn: endStatusUnlock, onSuccess: onResult, onError: onFailure });
  const extend = useMutation({
    mutationFn: ({ id, extendHours }: { id: string; extendHours: number }) => extendStatusUnlock(id, extendHours),
    onSuccess: onResult,
    onError: onFailure,
  });

  function describe(item: StatusUnlock): string {
    if (item.scope === "all") {
      return "All rows";
    }
    if (item.scope === "rows") {
      return `Rows ${item.rowsLabel} (${item.rowCount} job${item.rowCount === 1 ? "" : "s"})`;
    }
    const from = item.addedFrom ? formatDateTime(item.addedFrom, timeZone) : "any time";
    const to = item.addedTo ? formatDateTime(item.addedTo, timeZone) : "now";
    return `Added ${from} → ${to}`;
  }

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <SectionCard
        title="Status unlock"
        icon={<LockOpen size={18} />}
        description="Normally the Status column on a profile sheet locks 24 hours after a row's Added time. Open Status again on chosen rows for a while, for example to fix statuses on older jobs. When the time is up, Flexis locks them again on its own (within a minute). Issue stays editable on every row as usual."
        actions={<StatusChip status={active.length > 0 ? `${active.length} active` : "None active"} tone={active.length > 0 ? "amber" : "gray"} />}
      >
        <Box sx={{ display: "grid", gap: 2.5 }}>
          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 320px) minmax(0, 1fr)" }, alignItems: "start" }}>
            <LabeledControl label="Profile" htmlFor="unlock-profile">
              <Select
                id="unlock-profile"
                size="small"
                fullWidth
                displayEmpty
                value={profiles.some((item) => item.id === profileId) ? profileId : ""}
                onChange={(event) => setProfileId(event.target.value)}
                inputProps={{ "aria-label": "Profile" }}
              >
                {profiles.length === 0 ? (
                  <MenuItem value="" disabled>
                    {profilesQuery.isPending ? "Loading profiles…" : "No profiles"}
                  </MenuItem>
                ) : null}
                {profiles.map((profile) => (
                  <MenuItem key={profile.id} value={profile.id}>
                    {profile.title}
                  </MenuItem>
                ))}
              </Select>
            </LabeledControl>

            <Box sx={{ display: "grid", gap: 1, minWidth: 0 }}>
              <FormLabel id="unlock-scope-label">Which rows</FormLabel>
              <RadioGroup
                row
                aria-labelledby="unlock-scope-label"
                value={scope}
                onChange={(event) => setScope(event.target.value as StatusUnlockScope)}
                sx={{ columnGap: 1 }}
              >
                <FormControlLabel value="rows" control={<Radio size="small" />} label="Row numbers" />
                <FormControlLabel value="added" control={<Radio size="small" />} label="Added between" />
                <FormControlLabel value="all" control={<Radio size="small" />} label="All rows" />
              </RadioGroup>
              {scope === "rows" ? (
                <Box sx={{ maxWidth: 520 }}>
                  <Field
                    label="Rows"
                    size="small"
                    placeholder="2-40, 55, 60-62"
                    value={rows}
                    onChange={(event) => setRows(event.target.value)}
                    helper="Row numbers as shown in the sheet (row 1 is the header). Flexis remembers the jobs on those rows, so the unlock follows them if rows move."
                  />
                </Box>
              ) : null}
              {scope === "added" ? (
                <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 240px))" } }}>
                  <Field
                    label="Added from"
                    size="small"
                    type="datetime-local"
                    value={addedFrom}
                    onChange={(event) => setAddedFrom(event.target.value)}
                  />
                  <Field
                    label="Added to"
                    size="small"
                    type="datetime-local"
                    value={addedTo}
                    onChange={(event) => setAddedTo(event.target.value)}
                    helper="Leave empty for up to now"
                  />
                </Box>
              ) : null}
              {scope === "all" ? (
                <Typography variant="body2" color="textSecondary">
                  Every row&apos;s Status on this profile&apos;s main tab, including rows added while the unlock lasts.
                </Typography>
              ) : null}
            </Box>

            <LabeledControl label="Unlock for" htmlFor="unlock-duration">
              <Select
                id="unlock-duration"
                size="small"
                fullWidth
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                inputProps={{ "aria-label": "Unlock for" }}
              >
                {durationOptions.map((option) => (
                  <MenuItem key={option.hours} value={option.hours}>
                    {option.label}
                  </MenuItem>
                ))}
                <MenuItem value={customDuration}>Custom (hours)</MenuItem>
              </Select>
            </LabeledControl>

            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-end" }}>
              {duration === customDuration ? (
                <Box sx={{ width: 140 }}>
                  <Field
                    label="Hours"
                    size="small"
                    type="number"
                    value={customHours}
                    onChange={(event) => setCustomHours(event.target.value)}
                    error={hoursValid ? undefined : `0.25 to ${maxHours} hours`}
                    inputProps={{ min: 0.25, max: maxHours, step: 0.25 }}
                  />
                </Box>
              ) : null}
              <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", minHeight: 38 }}>
                <Button
                  startIcon={<LockOpen size={15} />}
                  disabled={!canSubmit || create.isPending}
                  loading={create.isPending}
                  onClick={() => create.mutate()}
                >
                  {create.isPending ? "Unlocking…" : "Unlock Status"}
                </Button>
                {untilPreview ? (
                  <Typography variant="body2" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    Locks again at {untilPreview}
                  </Typography>
                ) : null}
              </Box>
            </Box>
          </Box>

          {error ? <Alert severity="error">{error}</Alert> : null}
          {notice ? (
            <Alert severity="success" onClose={() => setNotice(null)}>
              {notice}
            </Alert>
          ) : null}
        </Box>
      </SectionCard>

      <SectionCard title="Active unlocks" icon={<Timer size={18} />} flush>
        {unlocksQuery.isPending ? (
          <TableSkeleton rows={2} columns={4} />
        ) : unlocksQuery.isError ? (
          <ErrorState compact message="Could not load the unlocks." onRetry={() => void unlocksQuery.refetch()} retrying={unlocksQuery.isFetching} />
        ) : active.length === 0 ? (
          <EmptyState compact animated={false} icon={Lock} title="Nothing is unlocked" description="Nothing is unlocked beyond the normal 24 hours." />
        ) : (
          <Box>
            {active.map((item, index) => (
              <Box
                key={item.id}
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", md: "row" },
                  alignItems: { xs: "flex-start", md: "center" },
                  gap: 1.5,
                  px: 2.5,
                  py: 1.5,
                  borderTop: index === 0 ? 0 : 1,
                  borderColor: "divider",
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {item.profileTitle}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {describe(item)} · until {formatDateTime(item.expiresAt, timeZone)}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <StatusChip status={remaining(item.expiresAt, now)} tone="amber" />
                  {!item.applied ? <StatusChip status="Waiting for sheet" tone="gray" /> : null}
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={extend.isPending}
                    onClick={() => extend.mutate({ id: item.id, extendHours: 1 })}
                  >
                    +1 hour
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={extend.isPending}
                    onClick={() => extend.mutate({ id: item.id, extendHours: 24 })}
                  >
                    +1 day
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    variant="outlined"
                    startIcon={<Lock size={14} />}
                    disabled={end.isPending}
                    onClick={() => end.mutate(item.id)}
                  >
                    Lock now
                  </Button>
                </Box>
              </Box>
            ))}
          </Box>
        )}
        {ended.length > 0 ? (
          <Box sx={{ px: 2.5, py: 1.75, borderTop: 1, borderColor: "divider", bgcolor: "surface.subtle", display: "grid", gap: 0.5 }}>
            <Typography variant="overline" component="h3" sx={{ color: "text.secondary", m: 0 }}>
              Ended in the last 3 days
            </Typography>
            {ended.map((item) => (
              <Typography key={item.id} variant="body2" color="textSecondary">
                {item.profileTitle}: {describe(item)} · {item.endedEarly ? "locked early" : "ended"}{" "}
                {formatDateTime(item.expiresAt, timeZone)}
                {item.relockedAt ? "" : " · locking…"}
              </Typography>
            ))}
          </Box>
        ) : null}
      </SectionCard>
    </Box>
  );
}
