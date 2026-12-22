import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Panel } from "@/shared/ui/charts";
import {
  decideDesktopPairing,
  desktopDevicesQueryKey,
  desktopPairingQueryKey,
  getDesktopPairing,
} from "@/shared/api/desktop";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

function errorText(error: unknown): string | null {
  return error instanceof Error ? error.message : error ? "Something went wrong." : null;
}

/** Approve or deny a Flexis Desktop sign-in (the app shows the code and opens this page). */
export function DesktopPairPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const code = (searchParams.get("code") ?? "").trim().toUpperCase();
  const [draft, setDraft] = useState(code);
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const pairingQuery = useQuery({
    queryKey: desktopPairingQueryKey(code),
    queryFn: () => getDesktopPairing(code),
    enabled: code.length > 0,
    retry: false,
  });
  const decision = useMutation({
    mutationFn: (approve: boolean) => decideDesktopPairing(code, approve),
    onSuccess: (next) => {
      queryClient.setQueryData(desktopPairingQueryKey(code), next);
      void queryClient.invalidateQueries({ queryKey: desktopDevicesQueryKey });
    },
  });
  const pairing = pairingQuery.data;
  const expired = pairing ? pairing.status === "expired" || Date.parse(pairing.expiresAt) <= Date.now() : false;

  return (
    <Box sx={{ py: { xs: 4, md: 8 } }}>
      <Container maxWidth="sm">
        <Stack spacing={3}>
          <Stack spacing={1}>
            <Typography variant="overline" color="secondary">
              Flexis Desktop
            </Typography>
            <Typography variant="h4" component="h1">
              Sign in a device
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Approve only if this request comes from a computer you are setting up right now. The device will be able to
              receive your Mail Check notifications, and nothing else. You can sign it out at any time in Settings → Devices.
            </Typography>
          </Stack>

          {!code ? (
            <Panel>
              <Stack
                component="form"
                spacing={2}
                onSubmit={(event) => {
                  event.preventDefault();
                  setSearchParams({ code: draft.trim().toUpperCase() });
                }}
              >
                <Typography variant="body2">Enter the code shown in Flexis Desktop.</Typography>
                <TextField
                  label="Code"
                  placeholder="XXXX-XXXX"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  slotProps={{ htmlInput: { style: { letterSpacing: 4, fontFamily: "monospace", fontSize: 20 } } }}
                  autoFocus
                />
                <Box>
                  <Button type="submit" variant="contained" disabled={draft.trim().length < 8}>
                    Continue
                  </Button>
                </Box>
              </Stack>
            </Panel>
          ) : null}

          {code && pairingQuery.isPending ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress />
            </Box>
          ) : null}
          {code && pairingQuery.isError ? (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => setSearchParams({})}>
                  Enter another code
                </Button>
              }
            >
              {errorText(pairingQuery.error)}
            </Alert>
          ) : null}

          {pairing ? (
            <Panel>
              <Stack spacing={2.5}>
                <Box sx={{ textAlign: "center", py: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Code
                  </Typography>
                  <Typography sx={{ fontFamily: "monospace", fontSize: 32, letterSpacing: 6, fontWeight: 600 }}>
                    {pairing.userCode}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Check that it matches the code in the app.
                  </Typography>
                </Box>
                <Box
                  component="dl"
                  sx={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: 1, columnGap: 2, m: 0 }}
                >
                  <Typography component="dt" variant="body2" color="text.secondary">Device</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0 }}>{pairing.deviceName}</Typography>
                  <Typography component="dt" variant="body2" color="text.secondary">App</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                    Flexis Desktop {pairing.appVersion || "—"} · {pairing.platform || "unknown OS"}
                  </Typography>
                  <Typography component="dt" variant="body2" color="text.secondary">From IP</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0 }}>{pairing.requestIp || "—"}</Typography>
                  <Typography component="dt" variant="body2" color="text.secondary">Requested</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                    {formatDateTime(pairing.requestedAt, timeZone)}
                  </Typography>
                </Box>

                {pairing.status === "approved" ? (
                  <Alert severity="success">
                    Approved. Flexis Desktop signs in within a few seconds; you can close this page.{" "}
                    <RouterLink to="/settings?tab=devices">Manage devices</RouterLink>
                  </Alert>
                ) : pairing.status === "denied" ? (
                  <Alert severity="info">Denied. The app was not signed in.</Alert>
                ) : expired ? (
                  <Alert severity="warning">This code has expired. Start again in Flexis Desktop to get a new one.</Alert>
                ) : (
                  <Stack direction="row" spacing={1.5} sx={{ justifyContent: "flex-end" }}>
                    <Button variant="outlined" color="inherit" disabled={decision.isPending} onClick={() => decision.mutate(false)}>
                      Deny
                    </Button>
                    <Button variant="contained" disabled={decision.isPending} onClick={() => decision.mutate(true)}>
                      Approve
                    </Button>
                  </Stack>
                )}
                {decision.isError ? <Alert severity="error">{errorText(decision.error)}</Alert> : null}
              </Stack>
            </Panel>
          ) : null}
        </Stack>
      </Container>
    </Box>
  );
}
