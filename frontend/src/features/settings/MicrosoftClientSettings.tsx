import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { Building, Save } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { userFacingError } from "@/shared/api/errors";
import {
  getMicrosoftClient,
  microsoftClientQueryKey,
  saveMicrosoftClient,
} from "@/shared/api/microsoft";
import { mailCheckMailboxQueryKey } from "@/shared/api/mailCheck";
import { usePermissions } from "@/shared/auth/AuthProvider";
import { Field, FormGrid, SectionCard, StatusChip } from "@/ui/page";

function errorMessage(error: unknown): string | null {
  return userFacingError(error);
}

export function MicrosoftClientSettings() {
  const queryClient = useQueryClient();
  const clientQuery = useQuery({
    queryKey: microsoftClientQueryKey,
    queryFn: getMicrosoftClient,
  });
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const canEdit = usePermissions().canEdit("Integrations");
  const inherited = clientQuery.data?.inherited === true;
  // A group using Flexis's client starts its own from scratch: the secret is never shared.
  const hasOwnSecret = Boolean(clientQuery.data?.hasSecret) && !inherited;

  useEffect(() => {
    if (clientQuery.data) {
      setClientId(clientQuery.data.inherited ? "" : clientQuery.data.clientId);
    }
  }, [clientQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      saveMicrosoftClient({
        clientId,
        clientSecret: clientSecret.length > 0 ? clientSecret : null,
      }),
    onSuccess: async () => {
      setClientSecret("");
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: microsoftClientQueryKey });
      await queryClient.invalidateQueries({ queryKey: mailCheckMailboxQueryKey });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveMutation.mutate();
  }

  const dirty = clientSecret.length > 0 || (clientQuery.data ? clientId !== (inherited ? "" : clientQuery.data.clientId) : clientId.length > 0);

  return (
    <SectionCard
      icon={<Building size={18} />}
      title="Microsoft client"
      description="One Azure app per group for Mail Check Outlook connect. Each person still connects their own mailbox on Settings (Mail Check). Create the app with Help, then paste Application ID and client secret here."
      actions={
        clientQuery.data ? (
          <StatusChip status={inherited ? "Inherited from Flexis" : hasOwnSecret ? "Configured" : "Not configured"} tone={inherited ? "sky" : hasOwnSecret ? "green" : "gray"} />
        ) : undefined
      }
    >
      <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2.5 }}>
        {inherited ? (
          <Alert severity="info">
            This group uses the Flexis group&apos;s Microsoft client. Save one here to give this group its own.
          </Alert>
        ) : null}
        {formError ? <Alert severity="error">{formError}</Alert> : null}
        {saveMutation.isSuccess && !dirty ? <Alert severity="success">Microsoft client saved.</Alert> : null}
        <FormGrid>
          <Field
            label="Application (client) ID"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            required
            disabled={!canEdit}
            placeholder="00000000-0000-0000-0000-000000000000"
            inputProps={{ spellCheck: false }}
          />
          <Field
            label="Client secret"
            type="password"
            autoComplete="new-password"
            value={clientSecret}
            onChange={(event) => setClientSecret(event.target.value)}
            disabled={!canEdit}
            required={!hasOwnSecret}
            placeholder={hasOwnSecret ? "••••••••  (saved)" : undefined}
            helper={hasOwnSecret ? "Leave blank to keep the current secret." : undefined}
          />
        </FormGrid>
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <Button type="submit" startIcon={<Save size={16} />} disabled={!canEdit || saveMutation.isPending} loading={saveMutation.isPending}>
            Save client
          </Button>
        </Box>
      </Box>
    </SectionCard>
  );
}
