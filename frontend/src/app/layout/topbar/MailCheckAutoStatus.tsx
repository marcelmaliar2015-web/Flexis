import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import { useTheme } from "@mui/material/styles";
import { ArrowRight, MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMailCheckAuto } from "@/app/providers/MailCheckProvider";
import { DetailRow, StatusDotChip, StatusPill, TopBarPopover } from "@/app/layout/topbar/TopBarPopover";
import { formatRelativeUpdatedAgo } from "@/shared/api/googleSync";
import { appPaths } from "@/shared/config/paths";

/** Mail Check auto-check (shown only while it is live): spinner while classifying, details in the popover. */
export function MailCheckAutoStatus() {
  const theme = useTheme();
  const navigate = useNavigate();
  const mailCheck = useMailCheckAuto();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!mailCheck.isLive) {
    return null;
  }

  const running = mailCheck.isRunning;
  const lastRunLabel = mailCheck.lastRunAt ? formatRelativeUpdatedAgo(mailCheck.lastRunAt, now) : "Waiting for first run";
  const live = theme.palette.success.main;

  return (
    <>
      <StatusPill
        tooltip={running ? "Mail Check is classifying new mail" : `Mail Check auto-check is on · ${lastRunLabel.toLowerCase()}`}
        ariaLabel={running ? "Mail Check auto-check is classifying mail." : `Mail Check auto-check is live. Last run ${lastRunLabel}.`}
        expanded={Boolean(anchor)}
        onClick={(event) => {
          setNow(Date.now());
          setAnchor(event.currentTarget);
        }}
        accent={running ? theme.palette.primary.main : null}
        hideLabelBelow="xl"
        icon={
          running ? (
            <CircularProgress size={15} thickness={5} sx={{ color: "inherit" }} aria-hidden />
          ) : (
            <Box component="span" sx={{ position: "relative", display: "grid" }}>
              <MailCheck size={16} />
              <Box component="span" sx={{ position: "absolute", right: -3, bottom: -2, width: 8, height: 8, borderRadius: "50%", bgcolor: live, boxShadow: `0 0 0 2px ${theme.palette.background.paper}` }} />
            </Box>
          )
        }
        label={running ? "Classifying…" : "Auto-check on"}
      />
      <TopBarPopover
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        icon={MailCheck}
        title="Mail Check auto-check"
        subtitle={running ? "Classifying new mail in the background" : "Live and waiting for new mail"}
        headerAside={<StatusDotChip color={running ? theme.palette.primary.main : live} label={running ? "Running" : "Live"} />}
        labelledBy="mail-check-auto-title"
        footer={
          <Button
            size="small"
            variant="outlined"
            endIcon={<ArrowRight size={14} />}
            onClick={() => {
              setAnchor(null);
              navigate(appPaths.mailCheck);
            }}
          >
            Open Mail Check
          </Button>
        }
      >
        <Box sx={{ fontSize: 12.5, lineHeight: "18px", color: "text.secondary", mb: 1 }}>
          {running
            ? "The API is classifying new mail in the background."
            : `The API watches for new mail every ${mailCheck.intervalSeconds} seconds while auto-check stays on, even if this browser is closed.`}
        </Box>
        <DetailRow label="Status">{running ? "Classifying now" : "Live and waiting"}</DetailRow>
        <DetailRow label="Last classified">{mailCheck.lastRunAt ? lastRunLabel.replace(/^Updated /, "") : "Waiting for first run"}</DetailRow>
        <DetailRow label="Checks every">{mailCheck.intervalSeconds} s</DetailRow>
      </TopBarPopover>
    </>
  );
}
