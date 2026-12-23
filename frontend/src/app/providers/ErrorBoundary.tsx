import { Component, type ErrorInfo, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { RotateCw } from "lucide-react";
import { reportIssue } from "@/shared/notifications/issueStore";
import { ErrorState } from "@/ui/page/ErrorState";
import { isChunkLoadError } from "@/shared/lazyPage";

type ErrorBoundaryProps = {
  children: ReactNode;
  /** Smaller layout for a boundary around one page instead of the whole app. */
  compact?: boolean;
  /** Changing this (e.g. the pathname) clears the error, so navigating away recovers. */
  resetKey?: string;
};

type ErrorBoundaryState = {
  error: Error | null;
  resetKey?: string;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportIssue({
      severity: "error",
      source: "ui",
      message: error.message,
      detail: [error.stack, info.componentStack].filter(Boolean).join("\n"),
    });
  }

  render() {
    const { error } = this.state;
    if (error) {
      return <CrashScreen error={error} compact={this.props.compact} onRetry={() => this.setState({ error: null })} />;
    }

    return this.props.children;
  }
}

export function CrashScreen({ error, compact = false, onRetry, showReload = true }: { error: unknown; compact?: boolean; onRetry?: () => void; showReload?: boolean }) {
  const chunkError = isChunkLoadError(error);
  const detail = error instanceof Error ? [error.message, error.stack].filter(Boolean).join("\n\n") : String(error ?? "");
  return (
    <Box
      sx={{
        minHeight: compact ? 360 : "100dvh",
        display: "grid",
        placeItems: "center",
        px: 2,
        bgcolor: compact ? "transparent" : "background.default",
        color: "text.primary",
      }}
    >
      <Box sx={{ maxWidth: 560, width: "100%" }}>
        {chunkError ? (
          <ErrorState
            title="Couldn't load this page"
            message="The connection dropped while this page was loading, or Flexis was just updated. Your data is safe. Reload to load it again."
            onRetry={() => window.location.reload()}
            retryLabel="Reload page"
            detail={detail || undefined}
          />
        ) : (
          <ErrorState
            title="This screen ran into a problem"
            message="Flexis hit an unexpected error while showing this page. Your data is safe. Try again, or reload if it keeps happening."
            onRetry={onRetry}
            detail={detail || undefined}
          />
        )}
        {showReload && !chunkError ? (
        <Box sx={{ display: "flex", justifyContent: "center", mt: -2 }}>
          <Button variant="text" size="small" startIcon={<RotateCw size={14} />} onClick={() => window.location.reload()} sx={{ color: "text.secondary" }}>
            Reload page
          </Button>
        </Box>
        ) : null}
      </Box>
    </Box>
  );
}
