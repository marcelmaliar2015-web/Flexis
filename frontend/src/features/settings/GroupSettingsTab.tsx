import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { GoogleClientSettings } from "@/features/settings/GoogleClientSettings";
import { MicrosoftClientSettings } from "@/features/settings/MicrosoftClientSettings";
import { userFacingError } from "@/shared/api/errors";
import { getGroupSettings, groupSettingsQueryKey, updateGroupSettings } from "@/shared/api/groups";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import { formatTimeZoneLabel, listTimeZoneOptions, type TimeZoneOption } from "@/shared/time/timeZones";

const Panel = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(3),
}));

type TimeZoneFieldProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  helperText?: string;
};

export function TimeZoneField({ value, onChange, disabled, helperText }: TimeZoneFieldProps) {
  const options = useMemo(() => listTimeZoneOptions(), []);
  const selected: TimeZoneOption | null = value
    ? (options.find((option) => option.id === value) ?? { id: value, label: formatTimeZoneLabel(value), group: "All" })
    : null;

  return (
    <Autocomplete
      options={options}
      groupBy={(option) => option.group}
      value={selected}
      onChange={(_event, next) => onChange(next?.id ?? "")}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, other) => option.id === other.id}
      disabled={disabled}
      fullWidth
      renderInput={(params) => <TextField {...params} label="Group time zone" helperText={helperText} />}
    />
  );
}

/** Settings → Group: the active group's name and time zone, then its Google and Microsoft clients (ADR 061). */
export function GroupSettingsTab() {
  const { refreshSession } = useAuth();
  const permissions = usePermissions();
  const canEdit = permissions.canEdit("Integrations");
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({ queryKey: groupSettingsQueryKey, queryFn: getGroupSettings });
  const [name, setName] = useState("");
  const [timeZoneId, setTimeZoneId] = useState("");
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (settingsQuery.data) {
      setName(settingsQuery.data.name);
      setTimeZoneId(settingsQuery.data.timeZoneId);
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => updateGroupSettings({ name, timeZoneId: timeZoneId || null }),
    onSuccess: async () => {
      setSaved(true);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: groupSettingsQueryKey });
      await refreshSession();
    },
    onError: (error) => {
      setSaved(false);
      setFormError(userFacingError(error));
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveMutation.mutate();
  }

  const settings = settingsQuery.data;

  return (
    <Stack spacing={4}>
      <Panel>
        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2}>
            <Stack spacing={0.5}>
              <Typography variant="h6" component="h2">
                Group
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Everything in Flexis belongs to a group: sheets, AI keys, Google and Microsoft clients, mailboxes,
                automations and logs. The group time zone is used for schedules and daily AI limits; each person
                still picks their own display time zone in Account.
              </Typography>
            </Stack>
            {formError ? <Alert severity="error">{formError}</Alert> : null}
            {saved ? <Alert severity="success">Group saved.</Alert> : null}
            {!canEdit ? (
              <Alert severity="info">Only people with Edit access to Integrations can change the group.</Alert>
            ) : null}
            <TextField
              label="Group name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              disabled={!canEdit}
              fullWidth
            />
            <TimeZoneField
              value={timeZoneId}
              onChange={setTimeZoneId}
              disabled={!canEdit}
              helperText={timeZoneId ? undefined : "Not set yet: pick the time zone the group works in."}
            />
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <Button
                type="submit"
                disabled={!canEdit || saveMutation.isPending || !settings}
                loading={saveMutation.isPending}
              >
                Save
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Panel>
      <GoogleClientSettings />
      <MicrosoftClientSettings />
    </Stack>
  );
}
