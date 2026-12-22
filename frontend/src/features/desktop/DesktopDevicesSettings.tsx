import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import { Panel, PanelHeader } from "@/shared/ui/charts";
import {
  desktopDevicesQueryKey,
  desktopReleasesQueryKey,
  listDesktopDevices,
  listDesktopReleases,
  revokeDesktopDevice,
} from "@/shared/api/desktop";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Settings → Devices: download Flexis Desktop, see paired computers, sign one out. */
export function DesktopDevicesSettings() {
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const devicesQuery = useQuery({ queryKey: desktopDevicesQueryKey, queryFn: listDesktopDevices, refetchInterval: 60_000 });
  const releasesQuery = useQuery({ queryKey: desktopReleasesQueryKey, queryFn: listDesktopReleases });
  const revoke = useMutation({
    mutationFn: revokeDesktopDevice,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: desktopDevicesQueryKey }),
  });
  const latest = releasesQuery.data?.find((release) => release.channel !== "beta");
  const devices = devicesQuery.data ?? [];

  return (
    <Stack spacing={3}>
      <Panel>
        <PanelHeader
          title="Flexis Desktop for Windows"
          caption="A small app that shows a Windows notification when Mail Check labels a mail Schedule or Availability (you choose the labels in the app). It updates itself."
        />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2, alignItems: { sm: "center" } }}>
          {latest ? (
            <>
              <Button variant="contained" href={latest.downloadUrl}>
                Download {latest.version}
              </Button>
              <Typography variant="body2" color="text.secondary">
                {latest.fileName} · {megabytes(latest.size)} · released {formatDateTime(latest.publishedAt, timeZone)}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {releasesQuery.isPending ? "Checking for a release…" : "No version has been published to this server yet."}
            </Typography>
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          To sign in: open the app, enter this server&apos;s address, and approve the code it shows on the{" "}
          <RouterLink to="/devices/pair">device sign-in page</RouterLink>. The app never asks for your password.
        </Typography>
      </Panel>

      <Panel>
        <PanelHeader title="Signed-in devices" caption="Each can receive your Mail Check notifications and nothing else." />
        {devicesQuery.isError ? <Alert severity="error" sx={{ mt: 2 }}>Could not load devices.</Alert> : null}
        {revoke.isError ? <Alert severity="error" sx={{ mt: 2 }}>Could not sign that device out.</Alert> : null}
        {devicesQuery.isSuccess && devices.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            No devices yet.
          </Typography>
        ) : null}
        {devices.length > 0 ? (
          <Box sx={{ overflowX: "auto", mt: 1 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell align="left">Device</TableCell>
                  <TableCell align="left">App</TableCell>
                  <TableCell align="left">Signed in</TableCell>
                  <TableCell align="left">Last seen</TableCell>
                  <TableCell align="right"> </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {devices.map((device) => (
                  <TableRow key={device.id}>
                    <TableCell align="left">
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography variant="body2">{device.name}</Typography>
                        {device.online ? <Chip size="small" color="success" variant="outlined" label="Online" /> : null}
                      </Stack>
                    </TableCell>
                    <TableCell align="left">
                      {device.appVersion || "—"} · {device.platform || "—"}
                    </TableCell>
                    <TableCell align="left">{formatDateTime(device.createdAt, timeZone)}</TableCell>
                    <TableCell align="left">
                      {device.lastSeenAt ? formatDateTime(device.lastSeenAt, timeZone) : "—"}
                      {device.lastIp ? (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          {device.lastIp}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        disabled={revoke.isPending}
                        onClick={() => {
                          if (window.confirm(`Sign out ${device.name}? It stops receiving notifications at once.`)) {
                            revoke.mutate(device.id);
                          }
                        }}
                      >
                        Sign out
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        ) : null}
      </Panel>
    </Stack>
  );
}
