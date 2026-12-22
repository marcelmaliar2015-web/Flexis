import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { ArrowLeft, Compass } from "lucide-react";
import { isRouteErrorResponse, Link as RouterLink, useNavigate, useRouteError } from "react-router-dom";
import { CrashScreen } from "@/app/providers/ErrorBoundary";
import { useAuth } from "@/shared/auth/AuthProvider";
import { appPaths } from "@/shared/config/paths";
import { EmptyState } from "@/ui/page/EmptyState";

/** Unknown path inside the app (shown in the shell) or for visitors (full page). */
export function NotFoundPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const home = auth.user ? appPaths.dashboard : appPaths.home;
  return (
    <Box sx={{ minHeight: auth.user ? "calc(100dvh - 56px)" : "100dvh", display: "grid", placeItems: "center", px: 2, bgcolor: auth.user ? "transparent" : "background.default" }}>
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The link may be old or mistyped. Everything you had is still here."
        action={
          <>
            <Button component={RouterLink} to={home}>
              {auth.user ? "Go to Dashboard" : "Go to home"}
            </Button>
            <Button variant="outlined" startIcon={<ArrowLeft size={15} />} onClick={() => navigate(-1)}>
              Go back
            </Button>
          </>
        }
      />
    </Box>
  );
}

/** Router errorElement: a crash while loading or rendering a route. */
export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }
  return <CrashScreen error={error} onRetry={() => window.location.reload()} showReload={false} />;
}
