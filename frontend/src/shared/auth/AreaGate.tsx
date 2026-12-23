import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useAuth, usePermissions } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";
import { permissionAreaLabels, type PermissionArea } from "@/shared/types/groups";

type AreaGateProps = {
  area: PermissionArea;
  children: ReactNode;
};

/** Route guard for a permission area (ADR 061): Hidden shows a notice, View adds a "View only" strip. */
export function AreaGate({ area, children }: AreaGateProps) {
  const { session } = useAuth();
  const permissions = usePermissions();
  const label = permissionAreaLabels[area];

  if (!session?.activeGroup) {
    return <NoGroupNotice />;
  }

  if (!permissions.canView(area)) {
    return <AreaUnavailable label={label} />;
  }

  return (
    <>
      {permissions.canEdit(area) ? null : <ViewOnlyStrip area={area} />}
      {children}
    </>
  );
}

/** "<label> isn't available to you": a Hidden area, or a page whose tabs are all hidden (ADR 066). */
export function AreaUnavailable({ label, detail }: { label: string; detail?: string }) {
  const { session } = useAuth();
  const groupName = session?.activeGroup?.name ?? "this group";
  return (
    <Box sx={{ py: { xs: 6, md: 10 } }}>
      <Container maxWidth="sm">
        <Stack spacing={2} sx={{ textAlign: "center", alignItems: "center" }}>
          <Typography variant="overline" color="secondary">
            {groupName}
          </Typography>
          <Typography variant="h4" component="h1">
            {label} isn&apos;t available to you
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {detail ?? `An Admin of ${groupName} has not given you access to ${label}.`} Ask them to change your
            permissions in Settings → Members.
          </Typography>
          <Button component={RouterLink} to={appPaths.dashboard} variant="outlined">
            Back to Dashboard
          </Button>
        </Stack>
      </Container>
    </Box>
  );
}

export function ViewOnlyStrip({ area }: { area: PermissionArea }) {
  const { session } = useAuth();
  return (
    <Alert
      severity="info"
      variant="outlined"
      data-testid="view-only"
      sx={{ borderRadius: 0, borderLeft: 0, borderRight: 0, borderTop: 0, py: 0.25, px: { xs: 2, md: 4 } }}
    >
      <strong>View only.</strong> You can look at {permissionAreaLabels[area]} in {session?.activeGroup?.name ?? "this group"}{" "}
      but not change it; actions that would change something are turned off or refused.
    </Alert>
  );
}

export function NoGroupNotice() {
  return (
    <Box sx={{ py: { xs: 6, md: 10 } }}>
      <Container maxWidth="sm">
        <Stack spacing={2} sx={{ textAlign: "center", alignItems: "center" }}>
          <Typography variant="h4" component="h1">
            You are not in a group yet
          </Typography>
          <Typography variant="body2" color="textSecondary">
            Everything in Flexis (sheets, keys, mailboxes, automations) belongs to a group. Ask a Super Admin or a group
            Admin to add you to one.
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
}
