import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useTheme } from "@mui/material/styles";
import { CircleCheck, IdCard } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { userFacingError } from "@/shared/api/errors";
import {
  getProfileInfo,
  listJobCatalogItems,
  jobCatalogQueryKey,
  profileInfoQueryKey,
  updateProfileInfo,
} from "@/shared/api/jobCatalog";
import { isQueryLoading } from "@/shared/api/queryState";
import { emptyProfileInfo, type ProfileInfo } from "@/shared/types/jobCatalog";
import { ProfileInfoFields } from "@/features/jobApplication/ProfileInfoFields";
import { Bone, SectionCard } from "@/ui/page";
import { pickProfile, rememberProfile } from "@/features/jobApplication/rememberedProfile";

type ProfileInfoPanelProps = {
  actionsEnabled: boolean;
  profileId?: string;
};

export function ProfileInfoPanel({ actionsEnabled, profileId: fixedProfileId }: ProfileInfoPanelProps) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const profilesQuery = useQuery({
    queryKey: jobCatalogQueryKey("profiles"),
    queryFn: () => listJobCatalogItems("profiles"),
  });
  const profiles = profilesQuery.data ?? [];
  const [profileId, setProfileId] = useState(fixedProfileId ?? "");
  const [form, setForm] = useState<ProfileInfo>(emptyProfileInfo());
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (fixedProfileId) {
      setProfileId(fixedProfileId);
      return;
    }

    if (profiles.length === 0) {
      setProfileId("");
      return;
    }

    if (!profiles.some((item) => item.id === profileId)) {
      setProfileId(pickProfile(profiles.map((item) => item.id)));
    }
  }, [fixedProfileId, profileId, profiles]);

  const infoQuery = useQuery({
    queryKey: profileInfoQueryKey(profileId),
    queryFn: () => getProfileInfo(profileId),
    enabled: actionsEnabled && profileId.length > 0,
  });

  useEffect(() => {
    if (infoQuery.data) {
      setForm(infoQuery.data);
      setSaved(false);
      setFormError(null);
    }
  }, [infoQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => updateProfileInfo(profileId, form),
    onSuccess: async (result) => {
      setForm(result);
      setSaved(true);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: profileInfoQueryKey(profileId) });
    },
    onError: (error) => {
      setSaved(false);
      setFormError(userFacingError(error));
    },
  });

  const selected = profiles.find((item) => item.id === profileId) ?? null;
  const loading =
    isQueryLoading(profilesQuery.data, profilesQuery.isPending)
    || (profileId.length > 0 && isQueryLoading(infoQuery.data, infoQuery.isPending));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileId || !actionsEnabled) {
      return;
    }

    saveMutation.mutate();
  }

  function handleFormChange(next: ProfileInfo) {
    setSaved(false);
    setForm(next);
  }

  const fieldsDisabled = !actionsEnabled || !profileId || loading || saveMutation.isPending;

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <SectionCard
        icon={<IdCard size={17} />}
        title="Profile info"
        description="Optional personal details. Flexis writes them to a locked Profile tab in the profile's Google Sheet; invited editors can view the tab but not edit it."
        actions={
          !fixedProfileId ? (
            <TextField
              select
              size="small"
              value={profileId}
              onChange={(event) => {
                setProfileId(event.target.value);
                rememberProfile(event.target.value);
                setSaved(false);
                setFormError(null);
              }}
              disabled={!actionsEnabled || profiles.length === 0 || saveMutation.isPending}
              slotProps={{ htmlInput: { "aria-label": "Profile" } }}
              sx={{ width: { xs: 160, sm: 220 } }}
            >
              {profiles.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.title}
                </MenuItem>
              ))}
            </TextField>
          ) : undefined
        }
        footer={
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Box sx={{ flex: "1 1 200px", minWidth: 0, fontSize: 13, color: "text.secondary", display: "flex", alignItems: "center", gap: 0.75 }}>
              {saved && !formError ? (
                <>
                  <CircleCheck size={15} color={theme.palette.success.main} aria-hidden />
                  <Box component="span" role="status" sx={{ color: "success.main", fontWeight: 550 }}>
                    Saved to the Profile tab.
                  </Box>
                </>
              ) : selected?.url ? (
                "Updates the Profile tab in the selected sheet."
              ) : null}
            </Box>
            <Button
              type="submit"
              disabled={!actionsEnabled || !profileId || loading || saveMutation.isPending}
              loading={saveMutation.isPending}
            >
              Save profile info
            </Button>
          </Box>
        }
      >
        <Stack spacing={2.5}>
          {!actionsEnabled ? (
            <Alert severity="info">Connect Gmail to edit profile info.</Alert>
          ) : null}
          {formError ? <Alert severity="error">{formError}</Alert> : null}
          {!fixedProfileId && profiles.length === 0 && actionsEnabled ? (
            <Alert severity="info">Create a profile first, then fill in profile info here.</Alert>
          ) : null}
          {loading && actionsEnabled ? (
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }} role="status" aria-label="Loading profile info">
              {Array.from({ length: 6 }, (_, index) => (
                <Box key={index} sx={{ display: "grid", gap: 1 }}>
                  <Bone width="30%" height={10} />
                  <Bone height={38} radius={8} />
                </Box>
              ))}
            </Box>
          ) : (
            <ProfileInfoFields value={form} onChange={handleFormChange} disabled={fieldsDisabled} />
          )}
        </Stack>
      </SectionCard>
    </Box>
  );
}
