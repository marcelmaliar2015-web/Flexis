import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import TextField from "@mui/material/TextField";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, LocateFixed } from "lucide-react";
import { useMemo, useState, type SyntheticEvent } from "react";
import { StatusPill, TopBarPopover } from "@/app/layout/topbar/TopBarPopover";
import { updateCurrentUser } from "@/shared/api/auth";
import { userFacingError } from "@/shared/api/errors";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatClockTime, formatClockTimeShort, formatFullDate } from "@/shared/time/formatTime";
import { useNow } from "@/shared/time/useNow";
import { useTimeZone } from "@/shared/time/useTimeZone";
import {
  browserTimeZoneId,
  formatTimeZoneAbbr,
  formatTimeZoneCity,
  formatTimeZoneLabel,
  formatTimeZoneOffset,
  listTimeZoneOptions,
  type TimeZoneOption,
} from "@/shared/time/timeZones";
import { cssTransition } from "@/ui/motion";

const QUICK_ZONE_IDS = ["UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London"] as const;

function ZoneChip({ label, selected, disabled, onClick, icon }: { label: string; selected: boolean; disabled: boolean; onClick: () => void; icon?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      sx={{
        height: 28,
        px: "10px",
        gap: "6px",
        borderRadius: 99,
        fontSize: 12.5,
        fontWeight: selected ? 650 : 550,
        color: selected ? (theme.palette.mode === "dark" ? "#e0e7ff" : theme.palette.primary.dark) : "text.secondary",
        bgcolor: selected ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.2 : 0.1) : "transparent",
        border: `1px solid ${selected ? alpha(theme.palette.primary.main, 0.35) : theme.palette.divider}`,
        transition: cssTransition("instant", "background-color", "border-color", "color"),
        "&:hover": { bgcolor: selected ? undefined : theme.palette.surface.subtle, color: "text.primary" },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${theme.palette.surface.focusRing}` },
        "&.Mui-disabled": { opacity: 0.6 },
      }}
    >
      {icon}
      {label}
    </ButtonBase>
  );
}

/** Workspace clock: "14:32 KST" in the top bar; the popover shows the full time and changes the zone. */
export function TimeZoneClock() {
  const theme = useTheme();
  const auth = useAuth();
  const user = auth.user;
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const now = useNow(1000);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draftZone, setDraftZone] = useState(timeZone);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => listTimeZoneOptions(), []);
  const open = Boolean(anchor);

  const saveMutation = useMutation({
    mutationFn: (nextZone: string) =>
      updateCurrentUser({
        displayName: user?.displayName ?? "",
        password: null,
        timeZoneId: nextZone,
      }),
    onSuccess: (nextUser) => {
      auth.replaceUser(nextUser);
      setError(null);
      setDraftZone(resolveSavedZone(nextUser.timeZoneId));
      // "Today" on Financial/Statistics/Dashboard starts at midnight in this zone: reload them.
      void queryClient.invalidateQueries();
    },
    onError: (saveError) => {
      setError(userFacingError(saveError) ?? "Could not save time zone.");
    },
  });

  if (!user) {
    return null;
  }

  const displayZone = open ? draftZone : timeZone;
  const abbr = formatTimeZoneAbbr(displayZone, now);
  const city = formatTimeZoneCity(displayZone);
  const selectedOption =
    options.find((option) => option.id === draftZone) ??
    ({ id: draftZone, label: formatTimeZoneLabel(draftZone, now), group: "All" } satisfies TimeZoneOption);

  function closePanel() {
    setAnchor(null);
    setError(null);
    setDraftZone(timeZone);
  }

  function applyZone(nextZone: string) {
    if (user && nextZone === resolveSavedZone(user.timeZoneId) && user.timeZoneId.trim().length > 0) {
      setDraftZone(nextZone);
      return;
    }
    setDraftZone(nextZone);
    saveMutation.mutate(nextZone);
  }

  function handleSelect(_event: SyntheticEvent, value: TimeZoneOption | null) {
    if (value) {
      applyZone(value.id);
    }
  }

  const deviceZone = browserTimeZoneId();

  return (
    <>
      <StatusPill
        tooltip={`${formatTimeZoneLabel(timeZone, now)} · change time zone`}
        ariaLabel={`Current time ${formatClockTimeShort(now, timeZone)} ${formatTimeZoneAbbr(timeZone, now)}. Change time zone.`}
        expanded={open}
        hideLabelBelow="md"
        onClick={(event) => {
          setDraftZone(timeZone);
          setError(null);
          setAnchor(event.currentTarget);
        }}
        icon={<Clock size={16} />}
        label={
          <>
            <Box component="span" sx={{ color: "text.primary", fontWeight: 600 }}>
              {formatClockTimeShort(now, timeZone)}
            </Box>{" "}
            <Box component="span" sx={{ fontSize: 12 }}>
              {formatTimeZoneAbbr(timeZone, now)}
            </Box>
          </>
        }
      />
      <TopBarPopover
        anchorEl={anchor}
        onClose={closePanel}
        width={372}
        icon={Clock}
        title="Workspace time"
        subtitle="Logs, charts and activity stamps follow this zone"
        labelledBy="time-zone-title"
      >
        <Box sx={{ p: 1.75, mb: 1.75, borderRadius: "12px", bgcolor: theme.palette.surface.subtle, border: `1px solid ${theme.palette.divider}` }}>
          <Box sx={{ fontSize: 30, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.5px", fontVariantNumeric: "tabular-nums" }}>{formatClockTime(now, displayZone)}</Box>
          <Box sx={{ mt: 0.25, fontSize: 13, color: "text.secondary" }}>{formatFullDate(now, displayZone)}</Box>
          <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1, fontSize: 12.5, color: "text.secondary", minWidth: 0 }}>
            <Box component="span" sx={{ px: "6px", height: 20, display: "inline-grid", placeItems: "center", borderRadius: "5px", fontWeight: 650, color: "text.primary", bgcolor: theme.palette.background.paper, border: `1px solid ${theme.palette.divider}`, flexShrink: 0 }}>
              {abbr}
            </Box>
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {city} · {formatTimeZoneOffset(displayZone, now)}
            </Box>
          </Box>
        </Box>

        <Box component="label" htmlFor="time-zone-search" sx={{ display: "block", fontSize: 13, fontWeight: 600, mb: 0.75 }}>
          Time zone
        </Box>
        <Autocomplete
          id="time-zone-search"
          options={options}
          groupBy={(option) => option.group}
          value={selectedOption}
          onChange={handleSelect}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          disableClearable
          fullWidth
          size="small"
          disabled={saveMutation.isPending}
          renderInput={(params) => <TextField {...params} placeholder="Search cities or regions" />}
        />
        <Box sx={{ mt: 1.25, display: "flex", flexWrap: "wrap", gap: 0.75 }}>
          <ZoneChip label="This device" icon={<LocateFixed size={13} />} selected={draftZone === deviceZone} disabled={saveMutation.isPending} onClick={() => applyZone(deviceZone)} />
          {QUICK_ZONE_IDS.map((zoneId) => (
            <ZoneChip key={zoneId} label={formatTimeZoneCity(zoneId)} selected={draftZone === zoneId} disabled={saveMutation.isPending} onClick={() => applyZone(zoneId)} />
          ))}
        </Box>
        <Box role="status" sx={{ mt: 1.5, minHeight: 18, fontSize: 12.5, lineHeight: "18px" }}>
          {error ? (
            <Box component="span" sx={{ color: "error.main" }}>
              {error}
            </Box>
          ) : saveMutation.isPending ? (
            <Box component="span" sx={{ color: "text.secondary" }}>
              Saving…
            </Box>
          ) : saveMutation.isSuccess ? (
            <Box component="span" sx={{ color: "success.main", display: "inline-flex", alignItems: "center", gap: 0.5 }}>
              <Check size={14} /> Saved. All Flexis timestamps use this zone.
            </Box>
          ) : (
            <Box component="span" sx={{ color: "text.secondary" }}>
              You can also change it in Settings → Account.
            </Box>
          )}
        </Box>
      </TopBarPopover>
    </>
  );
}

function resolveSavedZone(timeZoneId: string): string {
  const trimmed = timeZoneId.trim();
  return trimmed.length > 0 ? trimmed : browserTimeZoneId();
}
