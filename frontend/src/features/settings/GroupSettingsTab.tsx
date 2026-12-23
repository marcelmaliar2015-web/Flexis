import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { GoogleClientSettings } from "@/features/settings/GoogleClientSettings";
import { MicrosoftClientSettings } from "@/features/settings/MicrosoftClientSettings";
import { userFacingError } from "@/shared/api/errors";
import { getGroupSettings, groupSettingsQueryKey, updateGroupSettings } from "@/shared/api/groups";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import { formatTimeZoneLabel, listTimeZoneOptions, type TimeZoneOption } from "@/shared/time/timeZones";
import { CardSkeleton, ErrorState, Field, FormGrid, LabeledControl, SaveBar, SectionCard } from "@/ui/page";

type TimeZoneFieldProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  helperText?: string;
  /** Label above the field (ADR 062 forms). */
  label?: string;
};

export function TimeZoneField({ value, onChange, disabled, helperText, label = "Group time zone" }: TimeZoneFieldProps) {
  const options = useMemo(() => listTimeZoneOptions(), []);
  const inputId = useId();
  const selected: TimeZoneOption | null = value
    ? (options.find((option) => option.id === value) ?? { id: value, label: formatTimeZoneLabel(value), group: "All" })
    : null;

  return (
    <LabeledControl label={label} htmlFor={inputId} helper={helperText}>
      <Autocomplete
        id={inputId}
        options={options}
        groupBy={(option) => option.group}
        value={selected}
        onChange={(_event, next) => onChange(next?.id ?? "")}
        getOptionLabel={(option) => option.label}
        isOptionEqualToValue={(option, other) => option.id === other.id}
        disabled={disabled}
        fullWidth
        renderInput={(params) => <TextField {...params} placeholder="Pick a time zone" />}
      />
    </LabeledControl>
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

  const settings = settingsQuery.data;
  const dirty = Boolean(settings) && (name !== settings?.name || (timeZoneId ?? "") !== (settings?.timeZoneId ?? ""));

  function save() {
    if (!canEdit || saveMutation.isPending || !settings) {
      return;
    }
    saveMutation.mutate();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save();
  }

  function discard() {
    if (settings) {
      setName(settings.name);
      setTimeZoneId(settings.timeZoneId);
    }
    setFormError(null);
  }

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <SectionCard
        title="Group details"
        icon={<Building2 size={18} />}
        description="Everything in Flexis belongs to a group: sheets, AI keys, Google and Microsoft clients, mailboxes, automations and logs. The group time zone is used for schedules and daily AI limits; each person still picks their own display time zone in Account."
      >
        {settingsQuery.isPending ? (
          <CardSkeleton lines={2} />
        ) : settingsQuery.isError ? (
          <ErrorState compact message={userFacingError(settingsQuery.error) ?? "Could not load the group."} onRetry={() => void settingsQuery.refetch()} retrying={settingsQuery.isFetching} />
        ) : (
          <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2.5 }}>
            {formError ? <Alert severity="error">{formError}</Alert> : null}
            {saved && !dirty ? <Alert severity="success">Group saved.</Alert> : null}
            {!canEdit ? (
              <Alert severity="info" variant="outlined">
                Only people with Edit access to Integrations can change the group.
              </Alert>
            ) : null}
            <FormGrid>
              <Field
                label="Group name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                disabled={!canEdit}
                error={canEdit && name.trim().length === 0 ? "Enter a group name." : undefined}
              />
              <TimeZoneField
                value={timeZoneId}
                onChange={setTimeZoneId}
                disabled={!canEdit}
                helperText={timeZoneId ? "Default for members who have not picked their own time zone (top bar clock or Settings → Account)." : "Not set: members without their own time zone use their device's."}
              />
            </FormGrid>
          </Box>
        )}
      </SectionCard>
      <GoogleClientSettings />
      <MicrosoftClientSettings />
      <SaveBar
        open={dirty && canEdit}
        saving={saveMutation.isPending}
        onSave={save}
        onDiscard={discard}
        saveDisabled={name.trim().length === 0}
        message="Unsaved group changes"
      />
    </Box>
  );
}
