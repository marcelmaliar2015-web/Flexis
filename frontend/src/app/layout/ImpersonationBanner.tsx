import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { keyframes, styled } from "@mui/material/styles";
import { useEffect, useState } from "react";
import { useAuth } from "@/shared/auth/AuthProvider";

const stripes = keyframes`
  from { background-position: 0 0; }
  to { background-position: 40px 0; }
`;

const Banner = styled(Box)({
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexWrap: "wrap",
  gap: 12,
  padding: "6px 16px",
  color: "#1A140C",
  backgroundColor: "#E9C46A",
  backgroundImage:
    "repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0 10px, rgba(255,255,255,0) 10px 20px)",
  animation: `${stripes} 2.4s linear infinite`,
  borderBottom: "1px solid rgba(26, 20, 12, 0.2)",
  zIndex: 1300,
});

function minutesLeft(expiresAt: string): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 60_000));
}

/** Always-visible strip while a Super Admin views the app as another user (ADR 061). */
export function ImpersonationBanner() {
  const { session, exitImpersonation } = useAuth();
  const [busy, setBusy] = useState(false);
  const expiresAt = session?.impersonation?.expiresAt ?? null;
  const [left, setLeft] = useState(() => (expiresAt ? minutesLeft(expiresAt) : 0));

  useEffect(() => {
    if (!expiresAt) {
      return undefined;
    }
    setLeft(minutesLeft(expiresAt));
    const timer = window.setInterval(() => setLeft(minutesLeft(expiresAt)), 30_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (!session?.impersonation) {
    return null;
  }

  return (
    <Banner role="status" data-testid="impersonation-banner">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        Viewing as {session.user.displayName}
        {session.activeGroup ? ` (${session.activeGroup.name})` : ""}
      </Typography>
      <Typography variant="caption" sx={{ opacity: 0.8 }}>
        Started by {session.impersonation.impersonatorName} · ends in {left} min · changes are recorded
      </Typography>
      <Button
        size="small"
        variant="contained"
        color="primary"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void exitImpersonation();
        }}
        sx={{ py: 0.25 }}
      >
        Exit impersonation
      </Button>
    </Banner>
  );
}
