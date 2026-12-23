import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { CalendarPlus, Pencil } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { userFacingError } from "@/shared/api/errors";
import {
  createInterview,
  searchInterviewRows,
  updateInterview,
  type Interview,
  type InterviewRowOption,
  type InterviewStatus,
} from "@/shared/api/interviews";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { fromZonedInputValue, toZonedInputValue } from "@/shared/time/formatTime";

/**
 * Add / edit interview dialog, shared by Job Application → Interviews and the Calendar.
 */
export function interviewRowLabel(row: Pick<InterviewRowOption, "listingId" | "company" | "position">): string {
  return [row.listingId, row.company, row.position].filter((part) => part).join(" · ");
}

/** What the dialog edits; a suggestion pre-fills it. */
export type InterviewDraft = {
  id: string | null;
  suggestionId: string | null;
  profileId: string;
  row: InterviewRowOption | null;
  manual: boolean;
  company: string;
  position: string;
  link: string;
  title: string;
  when: string;
  duration: string;
  status: InterviewStatus;
  notes: string;
};

export function emptyInterviewDraft(profileId: string): InterviewDraft {
  return {
    id: null,
    suggestionId: null,
    profileId,
    row: null,
    manual: false,
    company: "",
    position: "",
    link: "",
    title: "",
    when: "",
    duration: "60",
    status: "not-started",
    notes: "",
  };
}


/** Dialog draft for editing an existing interview. */
export function draftFromInterview(item: Interview, timeZone: string): InterviewDraft {
  return {
    id: item.id,
    suggestionId: null,
    profileId: item.profileId,
    row: item.listingKey
      ? {
          profileId: item.profileId,
          profileTitle: item.profileTitle,
          listingKey: item.listingKey,
          listingId: item.listingId,
          company: item.company,
          position: item.position,
          link: item.link,
          status: "",
          tab: "",
          match: null,
        }
      : null,
    manual: !item.listingKey,
    company: item.company,
    position: item.position,
    link: item.link,
    title: item.title,
    when: item.scheduledAt ? toZonedInputValue(item.scheduledAt, timeZone) : "",
    duration: String(item.durationMinutes),
    status: item.status,
    notes: item.notes,
  };
}

export function InterviewEditorDialog({
  draft: initial,
  profiles,
  timeZone,
  onClose,
  onSaved,
}: {
  draft: InterviewDraft;
  profiles: { id: string; title: string }[];
  timeZone: string;
  onClose: () => void;
  onSaved: (saved?: Interview) => Promise<void>;
}) {
  const [draft, setDraft] = useState<InterviewDraft>(initial);
  const [rowQuery, setRowQuery] = useState("");
  const deferredRowQuery = useDeferredValue(rowQuery);
  const [error, setError] = useState<string | null>(null);
  const rowsQuery = useQuery({
    queryKey: ["job-interviews", "rows", deferredRowQuery, draft.profileId],
    queryFn: () => searchInterviewRows(deferredRowQuery, draft.profileId || null),
    enabled: !draft.manual,
    staleTime: 30_000,
  });
  const options = useMemo(() => {
    const list = rowsQuery.data ?? [];
    return draft.row && !list.some((row) => row.listingKey === draft.row!.listingKey && row.profileId === draft.row!.profileId)
      ? [draft.row, ...list]
      : list;
  }, [draft.row, rowsQuery.data]);

  const save = useMutation({
    mutationFn: () => {
      const scheduledAt = draft.when ? fromZonedInputValue(draft.when, timeZone) : null;
      if (draft.when && !scheduledAt) {
        throw new Error("Enter a valid date and time.");
      }
      const duration = Number(draft.duration);
      const request = {
        profileId: draft.profileId,
        listingKey: draft.manual ? null : (draft.row?.listingKey ?? null),
        company: draft.manual ? draft.company : null,
        position: draft.manual ? draft.position : null,
        link: draft.manual ? draft.link : null,
        title: draft.title,
        scheduledAt,
        durationMinutes: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 60,
        notes: draft.notes,
        status: draft.status,
        suggestionId: draft.suggestionId,
      };
      if (!draft.manual && !request.listingKey) {
        throw new Error("Pick the application, or switch on “Not on the profile sheet”.");
      }
      return draft.id ? updateInterview(draft.id, request) : createInterview(request);
    },
    onSuccess: (saved) => onSaved(saved),
    onError: (e) => setError(e instanceof ApiError ? (userFacingError(e) ?? e.message) : e instanceof Error ? e.message : "Couldn't save the interview."),
  });

  const set = (patch: Partial<InterviewDraft>) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogHeading
        icon={draft.id ? Pencil : CalendarPlus}
        title={draft.id ? "Edit interview" : draft.suggestionId ? "Add interview from mail" : "Add interview"}
        description="Only finished interviews count on Financial and invoices."
        onClose={onClose}
        closeDisabled={save.isPending}
      />
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1.5 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <FormControl size="small" fullWidth>
            <InputLabel id="interview-profile">Profile</InputLabel>
            <Select
              labelId="interview-profile"
              label="Profile"
              value={draft.profileId}
              onChange={(event) =>
                set({
                  profileId: event.target.value,
                  row: draft.row?.profileId === event.target.value ? draft.row : null,
                })
              }
            >
              {profiles.map((profile) => (
                <MenuItem key={profile.id} value={profile.id}>
                  {profile.title}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {draft.manual ? (
            <>
              <TextField size="small" label="Company" required value={draft.company} onChange={(e) => set({ company: e.target.value })} />
              <TextField size="small" label="Position" value={draft.position} onChange={(e) => set({ position: e.target.value })} />
              <TextField size="small" label="Job link" value={draft.link} onChange={(e) => set({ link: e.target.value })} />
            </>
          ) : (
            <Autocomplete
              size="small"
              options={options}
              value={draft.row}
              loading={rowsQuery.isFetching}
              filterOptions={(list) => list}
              isOptionEqualToValue={(a, b) => a.listingKey === b.listingKey && a.profileId === b.profileId}
              getOptionLabel={(row) => interviewRowLabel(row)}
              getOptionKey={(row) => `${row.profileId}|${row.tab}|${row.listingKey}`}
              renderOption={(props, row) => (
                <li {...props} key={`${row.profileId}|${row.tab}|${row.listingKey}`}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {row.listingId ? `${row.listingId} · ` : ""}
                      {row.company}
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      {row.position || "—"}
                      {row.status ? ` · ${row.status}` : ""}
                      {row.tab ? ` · ${row.tab}` : ""}
                    </Typography>
                  </Box>
                </li>
              )}
              onInputChange={(_event, value, reason) => {
                if (reason === "input") {
                  setRowQuery(value);
                }
              }}
              onChange={(_event, row) => set({ row, profileId: row?.profileId ?? draft.profileId })}
              noOptionsText={rowQuery ? "No application matches" : "Type a job ID, company or position"}
              renderInput={(params) => (
                <TextField {...params} label="Application" placeholder="FX-00123, company or position" required />
              )}
            />
          )}
          <FormControlLabel
            control={<Switch checked={draft.manual} onChange={(e) => set({ manual: e.target.checked })} />}
            label="Not on the profile sheet"
          />
          <TextField
            size="small"
            label="Interview"
            placeholder="Phone screen, technical round, final…"
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              size="small"
              type="datetime-local"
              label="Date and time"
              value={draft.when}
              onChange={(e) => set({ when: e.target.value })}
              helperText={timeZone}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ flex: 2 }}
            />
            <TextField
              size="small"
              type="number"
              label="Length (min)"
              value={draft.duration}
              onChange={(e) => set({ duration: e.target.value })}
              slotProps={{ htmlInput: { min: 5, max: 1440, step: 5 } }}
              sx={{ flex: 1 }}
            />
          </Stack>
          <FormControl size="small" fullWidth>
            <InputLabel id="interview-status">Status</InputLabel>
            <Select
              labelId="interview-status"
              label="Status"
              value={draft.status}
              onChange={(e) => set({ status: e.target.value as InterviewStatus })}
            >
              <MenuItem value="not-started">Not started</MenuItem>
              <MenuItem value="finished">Finished — counted on Financial</MenuItem>
              <MenuItem value="not-billed">Finished, not billed — not counted on Financial</MenuItem>
              <MenuItem value="cancelled">Cancelled — not counted</MenuItem>
            </Select>
          </FormControl>
          <TextField
            size="small"
            label="Notes"
            multiline
            minRows={2}
            value={draft.notes}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" loading={save.isPending} onClick={() => save.mutate()}>
          {draft.id ? "Save" : "Add interview"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
