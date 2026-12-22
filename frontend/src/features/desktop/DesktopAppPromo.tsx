import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { keyframes, styled } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  desktopDevicesQueryKey,
  desktopReleasesQueryKey,
  listDesktopDevices,
  listDesktopReleases,
} from "@/shared/api/desktop";

const collapsedKey = "flexis.desktopPromo.collapsed";
const devicesPath = "/settings?tab=devices";

const float = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
`;
const toastIn = keyframes`
  0%, 12% { opacity: 0; transform: translate(10px, 0) scale(0.96); }
  22%, 82% { opacity: 1; transform: translate(0, 0) scale(1); }
  92%, 100% { opacity: 0; transform: translate(10px, 0) scale(0.96); }
`;
const shimmer = keyframes`
  0% { transform: translateX(-120%) skewX(-18deg); }
  60%, 100% { transform: translateX(260%) skewX(-18deg); }
`;
const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.55); }
  70% { box-shadow: 0 0 0 6px rgba(74, 222, 128, 0); }
  100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0); }
`;

const Card = styled("aside")({
  position: "relative",
  overflow: "hidden",
  borderRadius: 14,
  padding: "14px 14px 12px",
  color: "#fff",
  background:
    "radial-gradient(120% 90% at 100% 0%, rgba(56, 189, 248, 0.45) 0%, rgba(56, 189, 248, 0) 55%)," +
    "radial-gradient(90% 80% at 0% 100%, rgba(168, 85, 247, 0.55) 0%, rgba(168, 85, 247, 0) 60%)," +
    "linear-gradient(150deg, #1e1b4b 0%, #312e81 45%, #4c1d95 100%)",
  boxShadow: "0 10px 28px -12px rgba(49, 46, 129, 0.7), inset 0 1px 0 rgba(255,255,255,0.12)",
  border: "1px solid rgba(255,255,255,0.08)",
});

const Grain = styled("div")({
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  opacity: 0.35,
  backgroundImage:
    "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
  backgroundSize: "14px 14px",
  maskImage: "linear-gradient(180deg, rgba(0,0,0,0.9), transparent 70%)",
});

const DownloadButton = styled("a")({
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  textDecoration: "none",
  cursor: "pointer",
  outline: "none",
  "&:focus-visible": { boxShadow: "0 0 0 3px rgba(199, 210, 254, 0.8)" },
  overflow: "hidden",
  width: "100%",
  height: 36,
  borderRadius: 9,
  gap: 8,
  fontWeight: 650,
  fontSize: 13.5,
  whiteSpace: "nowrap",
  letterSpacing: 0.1,
  color: "#1e1b4b",
  background: "linear-gradient(180deg, #ffffff 0%, #e9e7ff 100%)",
  boxShadow: "0 6px 16px -6px rgba(0,0,0,0.45), inset 0 -1px 0 rgba(49,46,129,0.15)",
  transition: "transform 140ms ease, box-shadow 140ms ease",
  "&:hover": {
    transform: "translateY(-1px)",
    boxShadow: "0 10px 22px -8px rgba(0,0,0,0.55), inset 0 -1px 0 rgba(49,46,129,0.15)",
  },
  "&:active": { transform: "translateY(0)" },
  "&::after": {
    content: '""',
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "40%",
    background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.85), transparent)",
    animation: `${shimmer} 3.8s ease-in-out infinite`,
  },
  '&[aria-disabled="true"]': {
    cursor: "default",
    transform: "none",
    color: "rgba(255,255,255,0.75)",
    background: "rgba(255,255,255,0.12)",
    boxShadow: "none",
    "&::after": { display: "none" },
  },
  "@media (prefers-reduced-motion: reduce)": { "&::after": { animation: "none", display: "none" } },
});

function WindowsLogo({ size = 14, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path fill={color} d="M0 2.2 6.5 1.3v6.3H0zM7.3 1.2 16 0v7.6H7.3zM0 8.4h6.5v6.3L0 13.8zM7.3 8.4H16V16l-8.7-1.2z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  );
}

function ChevronIcon({ up }: { up: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

/** A tiny desktop mock: an app window with a Windows toast sliding in. Pure decoration. */
function Illustration() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: "relative",
        height: 78,
        mt: 1.25,
        mb: 1.5,
        animation: `${float} 5s ease-in-out infinite`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      {/* app window */}
      <Box
        sx={{
          position: "absolute",
          left: 0,
          top: 6,
          width: "74%",
          height: 66,
          borderRadius: "8px",
          background: "linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0.08))",
          border: "1px solid rgba(255,255,255,0.22)",
          backdropFilter: "blur(6px)",
          overflow: "hidden",
        }}
      >
        <Box sx={{ display: "flex", gap: "4px", px: "7px", py: "5px", borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
          {[0, 1, 2].map((dot) => (
            <Box key={dot} sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: "rgba(255,255,255,0.45)" }} />
          ))}
        </Box>
        <Box sx={{ display: "flex", height: "100%" }}>
          <Box sx={{ width: 18, borderRight: "1px solid rgba(255,255,255,0.1)", py: "6px", display: "grid", gap: "5px", justifyItems: "center", alignContent: "start" }}>
            {[0, 1, 2].map((item) => (
              <Box key={item} sx={{ width: 8, height: 3, borderRadius: 2, bgcolor: item === 0 ? "#a5b4fc" : "rgba(255,255,255,0.3)" }} />
            ))}
          </Box>
          <Box sx={{ flex: 1, p: "6px", display: "grid", gap: "5px", alignContent: "start" }}>
            {[78, 56, 66].map((width, row) => (
              <Box key={row} sx={{ display: "flex", gap: "4px", alignItems: "center" }}>
                <Box sx={{ width: 6, height: 6, borderRadius: "2px", bgcolor: row === 0 ? "#38bdf8" : row === 1 ? "#c084fc" : "rgba(255,255,255,0.35)" }} />
                <Box sx={{ width: `${width}%`, height: 3, borderRadius: 2, bgcolor: "rgba(255,255,255,0.32)" }} />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      {/* toast */}
      <Box
        sx={{
          position: "absolute",
          right: 0,
          top: 0,
          width: "62%",
          borderRadius: "8px",
          p: "6px 7px",
          display: "flex",
          gap: "6px",
          alignItems: "flex-start",
          color: "#1e1b4b",
          background: "rgba(255,255,255,0.96)",
          boxShadow: "0 10px 24px -8px rgba(0,0,0,0.5)",
          animation: `${toastIn} 6s ease-in-out infinite`,
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      >
        <Box
          sx={{
            flexShrink: 0,
            width: 16,
            height: 16,
            borderRadius: "5px",
            display: "grid",
            placeItems: "center",
            fontSize: 9,
            fontWeight: 800,
            color: "#fff",
            background: "linear-gradient(135deg, #6366f1, #a855f7)",
          }}
        >
          F
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontSize: 9, fontWeight: 700, lineHeight: 1.2 }}>Interview schedule</Box>
          <Box sx={{ fontSize: 8, lineHeight: 1.25, color: "#4b5563", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            Can you do Tue 2:00 PM?
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(collapsedKey) === "1";
  } catch {
    return false;
  }
}

/**
 * Bottom of the left navigation: advertises Flexis Desktop with a one-click download of the newest stable
 * installer. Once a computer is signed in it shrinks to a "connected" status row; it can also be minimized.
 */
export function DesktopAppPromo() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const releasesQuery = useQuery({ queryKey: desktopReleasesQueryKey, queryFn: listDesktopReleases, staleTime: 5 * 60_000 });
  const devicesQuery = useQuery({ queryKey: desktopDevicesQueryKey, queryFn: listDesktopDevices, staleTime: 60_000 });

  const latest = releasesQuery.data?.find((release) => release.channel !== "beta");
  const devices = devicesQuery.data ?? [];
  const installed = devices.length > 0;
  const online = devices.some((device) => device.online);

  const toggle = (next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(collapsedKey, next ? "1" : "0");
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  };

  if (installed || collapsed) {
    return (
      <ButtonBase
        component={RouterLink}
        to={devicesPath}
        onClick={installed ? undefined : (event: React.MouseEvent) => { event.preventDefault(); toggle(false); }}
        sx={{
          width: "100%",
          justifyContent: "flex-start",
          gap: 1.25,
          px: 1.25,
          py: 1,
          borderRadius: "12px",
          color: "#fff",
          background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4c1d95 100%)",
          boxShadow: "0 8px 20px -12px rgba(49, 46, 129, 0.8)",
          transition: "transform 140ms ease",
          "&:hover": { transform: "translateY(-1px)" },
        }}
      >
        <Box
          sx={{
            width: 28,
            height: 28,
            flexShrink: 0,
            borderRadius: "8px",
            display: "grid",
            placeItems: "center",
            background: "rgba(255,255,255,0.14)",
            border: "1px solid rgba(255,255,255,0.18)",
          }}
        >
          <WindowsLogo size={13} color="#c7d2fe" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1, textAlign: "left" }}>
          <Typography sx={{ fontSize: 13, fontWeight: 650, lineHeight: 1.2 }}>Flexis Desktop</Typography>
          <Typography sx={{ fontSize: 11.5, opacity: 0.75, lineHeight: 1.3, display: "flex", alignItems: "center", gap: 0.75 }}>
            {installed ? (
              <>
                <Box
                  component="span"
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    bgcolor: online ? "#4ade80" : "rgba(255,255,255,0.45)",
                    animation: online ? `${pulse} 2s infinite` : "none",
                  }}
                />
                {online ? "Connected" : `${devices.length} device${devices.length === 1 ? "" : "s"} · offline`}
              </>
            ) : (
              "Get the Windows app"
            )}
          </Typography>
        </Box>
        {!installed ? (
          <Box sx={{ opacity: 0.7, display: "grid" }}>
            <ChevronIcon up />
          </Box>
        ) : null}
      </ButtonBase>
    );
  }

  return (
    <Card aria-label="Flexis Desktop for Windows">
      <Grain />
      <Box sx={{ position: "relative" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              px: 0.75,
              py: 0.25,
              borderRadius: 99,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: "#e0e7ff",
              background: "rgba(255,255,255,0.12)",
              border: "1px solid rgba(255,255,255,0.16)",
            }}
          >
            <WindowsLogo size={9} color="#a5b4fc" />
            Desktop app
          </Box>
          <Box sx={{ flex: 1 }} />
          <Tooltip title="Minimize">
            <IconButton
              size="small"
              onClick={() => toggle(true)}
              aria-label="Minimize Flexis Desktop card"
              sx={{ color: "rgba(255,255,255,0.65)", p: 0.25, "&:hover": { color: "#fff", bgcolor: "rgba(255,255,255,0.1)" } }}
            >
              <ChevronIcon up={false} />
            </IconButton>
          </Tooltip>
        </Box>

        <Illustration />

        <Typography sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.25, letterSpacing: -0.1 }}>
          Never miss an interview
        </Typography>
        <Typography sx={{ fontSize: 12, lineHeight: 1.45, mt: 0.5, color: "rgba(224, 231, 255, 0.82)" }}>
          Instant Windows alerts the moment a recruiter asks for your schedule or availability.
        </Typography>

        <Box sx={{ mt: 1.5 }}>
          {latest ? (
            <DownloadButton href={latest.downloadUrl}>
              <DownloadIcon />
              Download free
            </DownloadButton>
          ) : (
            <DownloadButton aria-disabled="true" role="button">{releasesQuery.isPending ? "Checking…" : "Coming soon"}</DownloadButton>
          )}
        </Box>

        <Box sx={{ mt: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <Typography sx={{ fontSize: 11, color: "rgba(224, 231, 255, 0.6)" }}>
            {latest ? `v${latest.version} · ${(latest.size / 1024 / 1024).toFixed(0)} MB · auto-updates` : "Windows 10 & 11"}
          </Typography>
          <Typography
            component={RouterLink}
            to={devicesPath}
            sx={{ fontSize: 11, fontWeight: 600, color: "#c7d2fe", textDecoration: "none", "&:hover": { color: "#fff", textDecoration: "underline" } }}
          >
            Details
          </Typography>
        </Box>
      </Box>
    </Card>
  );
}
