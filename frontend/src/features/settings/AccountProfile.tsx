import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, UserRound } from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { updateCurrentUser } from "@/shared/api/auth";
import { userFacingError } from "@/shared/api/errors";
import { useAuth } from "@/shared/auth/AuthProvider";
import { userInitials } from "@/shared/auth/userInitials";
import {
  browserTimeZoneId,
  formatTimeZoneLabel,
  listTimeZoneOptions,
  resolveTimeZoneId,
  type TimeZoneOption,
} from "@/shared/time/timeZones";
import { Field, FormGrid, LabeledControl, SaveBar, SectionCard, StatusChip } from "@/ui/page";
import { brandGradient } from "@/ui/theme/tokens";

function errorMessage(error: unknown): string | null {
  return userFacingError(error);
}

export function AccountProfile() {
  const auth = useAuth();
  const user = auth.user;
  const queryClient = useQueryClient();
  const options = useMemo(() => listTimeZoneOptions(), []);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [timeZoneId, setTimeZoneId] = useState(resolveTimeZoneId(user?.timeZoneId));
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const timeZoneInputId = useId();

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setTimeZoneId(resolveTimeZoneId(user.timeZoneId));
    }
  }, [user]);

  const saveMutation = useMutation({
    mutationFn: () =>
      updateCurrentUser({
        displayName,
        password: password.length > 0 ? password : null,
        timeZoneId,
      }),
    onSuccess: async (nextUser) => {
      auth.replaceUser(nextUser);
      setPassword("");
      setFormError(null);
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ["group", "members"] });
    },
    onError: (error) => {
      setSaved(false);
      setFormError(errorMessage(error));
    },
  });

  if (!user) {
    return null;
  }

  const selectedOption =
    options.find((option) => option.id === timeZoneId) ??
    ({
      id: timeZoneId,
      label: formatTimeZoneLabel(timeZoneId),
      group: "All",
    } satisfies TimeZoneOption);

  const dirty =
    displayName !== user.displayName || timeZoneId !== resolveTimeZoneId(user.timeZoneId) || password.length > 0;

  function save() {
    setSaved(false);
    saveMutation.mutate();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save();
  }

  function discard() {
    if (!user) {
      return;
    }
    setDisplayName(user.displayName);
    setTimeZoneId(resolveTimeZoneId(user.timeZoneId));
    setPassword("");
    setFormError(null);
  }

  const impersonating = Boolean(auth.session?.impersonation);

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2 }}>
      {formError ? <Alert severity="error">{formError}</Alert> : null}
      {saved && !dirty ? <Alert severity="success">Account saved.</Alert> : null}

      <SectionCard title="Profile" description="How you appear to other members and which time zone Flexis shows you." icon={<UserRound size={18} />}>
        <Box sx={{ display: "grid", gap: 3 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Avatar sx={{ width: { xs: 48, sm: 56 }, height: { xs: 48, sm: 56 }, flexShrink: 0, fontSize: 20, fontWeight: 650, color: "#fff", background: brandGradient }}>{userInitials(user)}</Avatar>
            <Box sx={{ minWidth: 0, display: "grid", gap: 0.75 }}>
              <Typography sx={{ fontSize: 16, fontWeight: 650, lineHeight: "22px", overflow: "hidden", textOverflow: "ellipsis" }}>{user.displayName}</Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                {auth.session?.isSuperAdmin ? <StatusChip status="Super Admin" tone="violet" /> : null}
                {auth.session?.activeGroup?.role ? (
                  <StatusChip status={`${auth.session.activeGroup.role} · ${auth.session.activeGroup.name}`} tone="indigo" />
                ) : null}
                <Typography variant="body2" component="span" sx={{ color: "text.secondary" }}>
                  Email and roles stay as assigned.
                </Typography>
              </Box>
            </Box>
          </Box>

          <FormGrid>
            <Field label="Email" value={user.email} disabled helper="Your sign-in email. Ask an Admin to change it." />
            <Field
              label="Display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              error={displayName.trim().length === 0 ? "Enter a display name." : undefined}
            />
          </FormGrid>

          <LabeledControl
            label="Time zone"
            htmlFor={timeZoneInputId}
            helper={`Used for the app bar clock and every timestamp in Flexis. This device is ${formatTimeZoneLabel(browserTimeZoneId())}.`}
          >
            <Autocomplete
              id={timeZoneInputId}
              options={options}
              groupBy={(option) => option.group}
              value={selectedOption}
              onChange={(_event, value) => {
                if (value) {
                  setTimeZoneId(value.id);
                }
              }}
              getOptionLabel={(option) => option.label}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              disableClearable
              fullWidth
              renderInput={(params) => <TextField {...params} />}
            />
          </LabeledControl>
        </Box>
      </SectionCard>

      <SectionCard title="Password" description="Change the password you sign in with." icon={<KeyRound size={18} />}>
        <Box sx={{ maxWidth: { md: "calc(50% - 10px)" } }}>
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={impersonating}
            placeholder={impersonating ? undefined : "Leave blank to keep the current one"}
            helper={
              impersonating
                ? "Passwords cannot be changed while viewing as someone else."
                : "Leave blank to keep the current password. New passwords need 8 or more characters, a letter, and a digit."
            }
          />
        </Box>
      </SectionCard>

      <SaveBar
        open={dirty}
        saving={saveMutation.isPending}
        onSave={save}
        onDiscard={discard}
        saveDisabled={displayName.trim().length === 0}
        message={password.length > 0 ? "Unsaved changes · new password" : "Unsaved changes"}
      />
    </Box>
  );
}
