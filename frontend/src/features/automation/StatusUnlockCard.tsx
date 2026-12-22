import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    <Card>
      <CardContent>
        <Stack spacing={2.5}>
          <Stack spacing={0.75}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Typography variant="h6" component="h2">
                Status unlock
              </Typography>
              <Chip
                size="small"
                color={active.length > 0 ? "warning" : "default"}
                label={active.length > 0 ? `${active.length} active` : "None active"}
              />
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 900 }}>
              Normally the Status column on a profile sheet locks 24 hours after a row's Added time. Here you can open
              Status again on chosen rows for a while, for example to fix statuses on older jobs. When the time is up,
              Flexis locks them again on its own (within a minute). Issue stays editable on every row as usual.
            </Typography>
          </Stack>

          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 320px) 1fr" },
              alignItems: "start",
            }}
          >
            <FormControl size="small" fullWidth>
              <InputLabel id="unlock-profile">Profile</InputLabel>
              <Select
                labelId="unlock-profile"
                label="Profile"
                value={profiles.some((item) => item.id === profileId) ? profileId : ""}
                onChange={(event) => setProfileId(event.target.value)}
              >
                {profiles.map((profile) => (
                  <MenuItem key={profile.id} value={profile.id}>
                    {profile.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Stack spacing={1}>
              <Typography variant="subtitle2">Which rows</Typography>
              <RadioGroup
                row
                value={scope}
                onChange={(event) => setScope(event.target.value as StatusUnlockScope)}
              >
                <FormControlLabel value="rows" control={<Radio size="small" />} label="Row numbers" />
                <FormControlLabel value="added" control={<Radio size="small" />} label="Added between" />
                <FormControlLabel value="all" control={<Radio size="small" />} label="All rows" />
              </RadioGroup>
              {scope === "rows" ? (
                <TextField
                  size="small"
                  label="Rows"
                  placeholder="2-40, 55, 60-62"
                  value={rows}
                  onChange={(event) => setRows(event.target.value)}
                  helperText="Row numbers as shown in the sheet (row 1 is the header). Flexis remembers the jobs on those rows, so the unlock follows them if rows move."
                  sx={{ maxWidth: 520 }}
                />
              ) : null}
              {scope === "added" ? (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <TextField
                    size="small"
                    type="datetime-local"
                    label="Added from"
                    value={addedFrom}
                    onChange={(event) => setAddedFrom(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                  <TextField
                    size="small"
                    type="datetime-local"
                    label="Added to"
                    value={addedTo}
                    onChange={(event) => setAddedTo(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    helperText="Leave empty for up to now"
                  />
                </Stack>
              ) : null}
              {scope === "all" ? (
                <Typography variant="body2" color="text.secondary">
                  Every row's Status on this profile's main tab, including rows added while the unlock lasts.
                </Typography>
              ) : null}
            </Stack>

            <FormControl size="small" fullWidth>
              <InputLabel id="unlock-duration">Unlock for</InputLabel>
              <Select
                labelId="unlock-duration"
                label="Unlock for"
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
              >
                {durationOptions.map((option) => (
                  <MenuItem key={option.hours} value={option.hours}>
                    {option.label}
                  </MenuItem>
                ))}
                <MenuItem value={customDuration}>Custom (hours)</MenuItem>
              </Select>
            </FormControl>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" } }}>
              {duration === customDuration ? (
                <TextField
                  size="small"
                  type="number"
                  label="Hours"
                  value={customHours}
                  onChange={(event) => setCustomHours(event.target.value)}
                  error={!hoursValid}
                  helperText={hoursValid ? " " : `0.25 to ${maxHours} hours`}
                  slotProps={{ htmlInput: { min: 0.25, max: maxHours, step: 0.25 } }}
                  sx={{ width: 140 }}
                />
              ) : null}
              <Button
                variant="contained"
                disabled={!canSubmit || create.isPending}
                onClick={() => create.mutate()}
              >
                {create.isPending ? "Unlocking…" : "Unlock Status"}
              </Button>
              {untilPreview ? (
                <Typography variant="body2" color="text.secondary">
                  Locks again at {untilPreview}
                </Typography>
              ) : null}
            </Stack>
          </Box>

          {error ? <Alert severity="error">{error}</Alert> : null}
          {notice ? (
            <Alert severity="success" onClose={() => setNotice(null)}>
              {notice}
            </Alert>
          ) : null}

          <Divider />

          <Stack spacing={1}>
            <Typography variant="subtitle2">Active unlocks</Typography>
            {active.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Nothing is unlocked beyond the normal 24 hours.
              </Typography>
            ) : (
              active.map((item) => (
                <Stack
                  key={item.id}
                  direction={{ xs: "column", md: "row" }}
                  spacing={1.5}
                  sx={{
                    alignItems: { md: "center" },
                    p: 1.5,
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 1,
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {item.profileTitle}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {describe(item)} · until {formatDateTime(item.expiresAt, timeZone)}
                    </Typography>
                  </Box>
                  <Chip size="small" color="warning" label={remaining(item.expiresAt, now)} />
                  {!item.applied ? <Chip size="small" label="Waiting for sheet" /> : null}
                  <Button
                    size="small"
                    disabled={extend.isPending}
                    onClick={() => extend.mutate({ id: item.id, extendHours: 1 })}
                  >
                    +1 hour
                  </Button>
                  <Button
                    size="small"
                    disabled={extend.isPending}
                    onClick={() => extend.mutate({ id: item.id, extendHours: 24 })}
                  >
                    +1 day
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    variant="outlined"
                    disabled={end.isPending}
                    onClick={() => end.mutate(item.id)}
                  >
                    Lock now
                  </Button>
                </Stack>
              ))
            )}
          </Stack>

          {ended.length > 0 ? (
            <Stack spacing={0.5}>
              <Typography variant="subtitle2" color="text.secondary">
                Ended in the last 3 days
              </Typography>
              {ended.map((item) => (
                <Typography key={item.id} variant="body2" color="text.secondary">
                  {item.profileTitle}: {describe(item)} · {item.endedEarly ? "locked early" : "ended"}{" "}
                  {formatDateTime(item.expiresAt, timeZone)}
                  {item.relockedAt ? "" : " · locking…"}
                </Typography>
              ))}
            </Stack>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
