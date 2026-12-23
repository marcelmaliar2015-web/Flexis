import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { Bug, Check, Copy, Trash2, TriangleAlert, X, CircleAlert } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { closeIssueLog, isIssueLogAvailable, isIssueLogOpen, openIssueLog, subscribeIssueLog } from "@/shared/notifications/issueLogStore";
import { clearIssueNotices, formatIssueLog, getIssueNotices, subscribeIssues } from "@/shared/notifications/issueStore";
import { formatDateTimeSeconds } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { IssueNotice } from "@/shared/types/issue";
import { EmptyState } from "@/ui/page/EmptyState";
import { monoFamily } from "@/ui/theme/tokens";

function requestLine(notice: IssueNotice): string {
  const parts: string[] = [];
  if (notice.method || notice.path) {
    parts.push([notice.method, notice.path].filter(Boolean).join(" "));
  }
  if (notice.status !== undefined) {
    parts.push(`HTTP ${notice.status}`);
  }
  parts.push(notice.source);
  return parts.join(" · ");
}

export function useIssueNotices(): IssueNotice[] {
  return useSyncExternalStore(subscribeIssues, getIssueNotices, getIssueNotices);
}

/**
 * "Issues": the technical error log of this browser tab (newest first), separate from the notification bell.
 * Opened from the top bar, the account menu, error toasts and the error screen.
 */
export function IssueLogDrawer() {
  const theme = useTheme();
  const timeZone = useTimeZone();
  const open = useSyncExternalStore(subscribeIssueLog, isIssueLogOpen, isIssueLogOpen);
  const available = useSyncExternalStore(subscribeIssueLog, isIssueLogAvailable, isIssueLogAvailable);
  const notices = useIssueNotices();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = window.setTimeout(() => setCopied(false), 1_200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!available) {
    return null;
  }

  return (
    <Drawer anchor="right" open={open} onClose={closeIssueLog} slotProps={{ paper: { sx: { width: 440, maxWidth: "100vw" } } }}>
      <Box sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: "background.paper" }}>
        <Box sx={{ p: "20px 20px 16px", borderBottom: `1px solid ${theme.palette.divider}` }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Box sx={{ width: 32, height: 32, borderRadius: "10px", display: "grid", placeItems: "center", color: "error.main", bgcolor: alpha(theme.palette.error.main, 0.1) }}>
              <Bug size={16} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box component="h2" sx={{ m: 0, fontSize: 16, lineHeight: "22px", fontWeight: 650 }}>
                Issues
              </Box>
              <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
                {notices.length === 0 ? "Errors and warnings of this tab" : `${notices.length} recorded · newest first`}
              </Box>
            </Box>
            <IconButton onClick={closeIssueLog} aria-label="Close issues">
              <X size={18} />
            </IconButton>
          </Box>
          <Box sx={{ mt: 1.5, fontSize: 13, lineHeight: "19px", color: "text.secondary" }}>
            Copy this list when something breaks so it can be fixed from the exact request, status and message. The same lines
            are written to .flexis/issue-log.jsonl when the API is running.
          </Box>
          <Box sx={{ mt: 1.5, display: "flex", gap: 1 }}>
            <Button
              variant="outlined"
              size="small"
              disabled={notices.length === 0}
              startIcon={copied ? <Check size={15} /> : <Copy size={15} />}
              onClick={() => {
                void navigator.clipboard.writeText(formatIssueLog(notices)).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy all"}
            </Button>
            <Button
              variant="text"
              size="small"
              color="inherit"
              disabled={notices.length === 0}
              startIcon={<Trash2 size={15} />}
              onClick={() => {
                setCopied(false);
                clearIssueNotices();
              }}
              sx={{ color: "text.secondary" }}
            >
              Clear
            </Button>
          </Box>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
          {notices.length === 0 ? (
            <EmptyState compact icon={Check} title="No issues" description="Errors and warnings from this tab show up here." />
          ) : (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
              {notices.map((notice) => {
                const error = notice.severity === "error";
                const color = error ? theme.palette.error.main : theme.palette.warning.main;
                const Icon = error ? CircleAlert : TriangleAlert;
                return (
                  <Box
                    component="li"
                    key={notice.id}
                    sx={{ display: "flex", gap: 1.25, p: 1.5, borderRadius: "10px", border: `1px solid ${theme.palette.divider}`, bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.06 : 0.03) }}
                  >
                    <Box sx={{ color, pt: "1px", flexShrink: 0 }}>
                      <Icon size={16} aria-label={error ? "Error" : "Warning"} />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: "19px", overflowWrap: "anywhere" }}>{notice.message}</Box>
                      <Box sx={{ mt: "2px", fontSize: 12, color: "text.secondary", overflowWrap: "anywhere" }}>
                        {formatDateTimeSeconds(notice.occurredAt, timeZone)} · {requestLine(notice)}
                      </Box>
                      {notice.detail ? (
                        <Box
                          component="pre"
                          sx={{ m: 0, mt: 1, p: 1, maxHeight: 160, overflow: "auto", fontFamily: monoFamily, fontSize: 11.5, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word", borderRadius: "6px", bgcolor: theme.palette.surface.subtle, color: "text.secondary" }}
                        >
                          {notice.detail}
                        </Box>
                      ) : null}
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      </Box>
    </Drawer>
  );
}

/** Top-bar entry: a bug icon with a count, shown only while issues are recorded. */
export function IssueLogButton() {
  const theme = useTheme();
  const notices = useIssueNotices();
  if (notices.length === 0) {
    return null;
  }
  const errors = notices.filter((notice) => notice.severity === "error").length;
  const color = errors > 0 ? theme.palette.error.main : theme.palette.warning.main;
  return (
    <Tooltip title={`Issues: ${notices.length} recorded in this tab`}>
      <IconButton onClick={openIssueLog} aria-label={`Open issues (${notices.length})`} sx={{ position: "relative" }}>
        <Bug size={18} />
        <Box
          component="span"
          aria-hidden
          sx={{
            position: "absolute",
            top: 5,
            right: 4,
            minWidth: 15,
            height: 15,
            px: "3px",
            borderRadius: 99,
            fontSize: 9.5,
            fontWeight: 700,
            lineHeight: "15px",
            textAlign: "center",
            color: "#fff",
            bgcolor: color,
            boxShadow: `0 0 0 2px ${theme.palette.background.default}`,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {notices.length > 99 ? "99+" : notices.length}
        </Box>
      </IconButton>
    </Tooltip>
  );
}
