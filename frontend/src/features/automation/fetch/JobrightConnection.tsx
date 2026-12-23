import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, PlugZap, ShieldCheck, Unplug } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import {
  checkJobrightSession,
  clearJobrightSession,
  fetchErrorMessage,
  jobFetchRootQueryKey,
  saveJobrightSession,
} from "@/shared/api/jobFetch";
import { formatDateTime } from "@/shared/time/formatTime";
import type { JobrightAccount } from "@/shared/types/jobFetch";
import { monoFamily } from "@/ui/theme/tokens";

const JOBRIGHT_FEED_URL = "https://jobright.ai/jobs/recommend";

/** jobright session management: connect (paste cookie), check, disconnect. The cookie is never shown. */
export function JobrightConnection({ account, canEdit, timeZone }: { account: JobrightAccount; canEdit: boolean; timeZone: string }) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
  const checkMutation = useMutation({
    mutationFn: checkJobrightSession,
    onSuccess: async () => {
      setError(null);
      await refresh();
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not check the session.")),
  });
  const clearMutation = useMutation({
    mutationFn: clearJobrightSession,
    onSuccess: async () => {
      setConfirmDisconnect(false);
      await refresh();
    },
    onError: (failure) => {
      setConfirmDisconnect(false);
      setError(fetchErrorMessage(failure, "Could not disconnect jobright."));
    },
  });

  const expired = account.sessionState === "expired";

  return (
    <Box sx={{ display: "grid", gap: 1.25 }}>
      {expired ? (
        <Alert severity="warning">Your jobright session expired. Log in to jobright.ai in your browser and paste a fresh session.</Alert>
      ) : null}
      <Typography variant="body2" color="textSecondary">
        {account.hasSession
          ? `${account.sessionCheckedAt ? `Last checked ${formatDateTime(account.sessionCheckedAt, timeZone)}.` : "Session saved."} Stored encrypted; it keeps working until it expires or you log out of jobright in your browser.`
          : "Paste your jobright browser session once. It takes about a minute."}
        {account.filterName ? (
          <>
            {" "}
            Active jobright filter: <strong>{account.filterName}</strong>. It decides the jobright engine&apos;s titles and locations; edit it on{" "}
            <Link href={JOBRIGHT_FEED_URL} target="_blank" rel="noopener noreferrer">
              jobright.ai
            </Link>
            , then click Check session.
          </>
        ) : null}
      </Typography>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        {account.hasSession ? (
          <>
            <Button
              variant="outlined"
              size="small"
              startIcon={<ShieldCheck size={15} />}
              disabled={!canEdit || checkMutation.isPending}
              loading={checkMutation.isPending}
              onClick={() => checkMutation.mutate()}
            >
              Check session
            </Button>
            <Button variant={expired ? "contained" : "outlined"} size="small" startIcon={<KeyRound size={15} />} disabled={!canEdit} onClick={() => setDialogOpen(true)}>
              Paste new session
            </Button>
            <Button variant="text" size="small" color="error" startIcon={<Unplug size={15} />} disabled={!canEdit} onClick={() => setConfirmDisconnect(true)}>
              Disconnect
            </Button>
          </>
        ) : (
          <Button size="small" startIcon={<PlugZap size={15} />} disabled={!canEdit} onClick={() => setDialogOpen(true)}>
            Connect jobright
          </Button>
        )}
      </Box>
      {!canEdit ? <Typography variant="caption" color="textSecondary">Changing the jobright session needs edit access to Integrations.</Typography> : null}
      {error ? (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <SessionDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={async () => {
          setDialogOpen(false);
          await refresh();
        }}
      />
      <ConfirmDialog
        open={confirmDisconnect}
        icon={Unplug}
        title="Disconnect jobright?"
        description="Flexis forgets the saved session; feeds skip the jobright engine until you connect again. Feeds, presets and rows in your sheet stay."
        confirmLabel="Disconnect"
        pending={clearMutation.isPending}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => clearMutation.mutate()}
      />
    </Box>
  );
}

const stepText = { fontSize: 13.5, lineHeight: "20px" } as const;

function SessionDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (account: JobrightAccount) => void }) {
  const theme = useTheme();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: saveJobrightSession,
    onSuccess: (next) => {
      setValue("");
      setError(null);
      onSaved(next);
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not save the session.")),
  });
  const kbd = { fontFamily: monoFamily, fontSize: 12, px: 0.75, py: "1px", borderRadius: "4px", border: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle } as const;
  const steps: ReactNode[] = [
    <>
      Open{" "}
      <Link href={JOBRIGHT_FEED_URL} target="_blank" rel="noopener noreferrer">
        jobright.ai/jobs/recommend
      </Link>{" "}
      in Chrome or Edge while logged in.
    </>,
    <>
      Press <Box component="kbd" sx={kbd}>F12</Box>, open the <strong>Network</strong> tab, then press <Box component="kbd" sx={kbd}>F5</Box> to reload the page.
    </>,
    <>
      In the Network filter box type <Box component="code" sx={kbd}>list/jobs</Box> and click the request that appears.
    </>,
    <>
      Under <strong>Headers → Request Headers</strong>, find <strong>cookie</strong>. Right-click its value and choose <strong>Copy value</strong>.
    </>,
    <>Paste it below and click Connect.</>,
  ];

  function close() {
    setValue("");
    setError(null);
    onClose();
  }

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : close} fullWidth maxWidth="sm">
      <DialogHeading icon={PlugZap} title="Connect jobright" description="Copy your jobright session from the browser once; Flexis checks it before saving." onClose={close} closeDisabled={mutation.isPending} />
      <DialogContent>
        <Box sx={{ display: "grid", gap: 2, pt: 0.5 }}>
          <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 1.25 }}>
            {steps.map((step, index) => (
              <Box component="li" key={index} sx={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr)", gap: 1.25, alignItems: "start" }}>
                <Box aria-hidden sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, color: "primary.main", bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.1), mt: "-1px" }}>
                  {index + 1}
                </Box>
                <Box sx={stepText}>{step}</Box>
              </Box>
            ))}
          </Box>
          <TextField
            label="Cookie value"
            type="password"
            placeholder="name=value; name=value; …"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            fullWidth
            autoFocus
            helperText="Hidden while you paste. Treat it like a password."
            slotProps={{ htmlInput: { spellCheck: false, autoComplete: "off", style: { fontFamily: monoFamily, fontSize: 12.5 } } }}
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Alert severity="info" icon={<ShieldCheck size={18} />}>
            Flexis checks the session with jobright before saving and stores it encrypted. It gives access to your jobright
            account. Logging out of jobright in your browser ends this session, so close the tab instead of logging out.
          </Alert>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={close} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button disabled={value.trim().length === 0 || mutation.isPending} loading={mutation.isPending} onClick={() => mutation.mutate(value)}>
          Connect
        </Button>
      </DialogActions>
    </Dialog>
  );
}
