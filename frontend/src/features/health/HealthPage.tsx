import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import ButtonBase from "@mui/material/ButtonBase";
import { Activity, ChevronDown, CircleCheck, RotateCw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useHealthStatus } from "@/features/health/useHealthStatus";
import { userFacingError } from "@/shared/api/errors";
import { monoFamily } from "@/ui/theme/tokens";
import { CardSkeleton, ErrorState, PageContainer, PageHeader, SectionCard, StatusChip } from "@/ui/page";

const healthy = (status: string) => status === "Healthy";

export function HealthPage() {
  const healthQuery = useHealthStatus();
  const theme = useTheme();
  const data = healthQuery.data;

  return (
    <PageContainer maxWidth={960}>
      <PageHeader
        title="Health"
        description="Live status of the services Flexis depends on."
        status={data ? <StatusChip status={data.status} tone={healthy(data.status) ? "green" : "amber"} size="medium" /> : undefined}
        actions={
          <Button
            variant="outlined"
            startIcon={<RotateCw size={15} />}
            onClick={() => void healthQuery.refetch()}
            loading={healthQuery.isFetching && !healthQuery.isPending}
            disabled={healthQuery.isPending}
          >
            Refresh
          </Button>
        }
      />

      {healthQuery.isPending ? (
        <CardSkeleton lines={4} />
      ) : data ? (
        <SectionCard title="Checks" description={`${data.checks.filter((check) => healthy(check.status)).length} of ${data.checks.length} healthy`} icon={<Activity size={18} />} flush>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {data.checks.map((check, index) => {
              const ok = healthy(check.status);
              const color = ok ? theme.palette.success.main : theme.palette.warning.main;
              return (
                <Box
                  component="li"
                  key={check.name}
                  sx={{ display: "flex", alignItems: "center", gap: 1.5, px: "20px", py: 1.5, borderTop: index === 0 ? 0 : `1px solid ${theme.palette.divider}` }}
                >
                  <Box sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", color, bgcolor: alpha(color, 0.12), flexShrink: 0 }}>
                    {ok ? <CircleCheck size={17} aria-hidden /> : <TriangleAlert size={17} aria-hidden />}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{check.name}</Typography>
                    {check.description ? <CheckDescription text={check.description} /> : null}
                  </Box>
                  <StatusChip status={check.status} tone={ok ? "green" : "amber"} />
                </Box>
              );
            })}
          </Box>
        </SectionCard>
      ) : healthQuery.isError ? (
        <SectionCard>
          <ErrorState
            message={userFacingError(healthQuery.error) ?? "The health endpoint could not be reached."}
            onRetry={() => void healthQuery.refetch()}
            retrying={healthQuery.isFetching}
          />
        </SectionCard>
      ) : null}
    </PageContainer>
  );
}

/** Short descriptions show in full; long ones (exception text) clamp to two lines with a toggle. */
function CheckDescription({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 160;
  return (
    <Box>
      <Typography
        variant="body2"
        sx={{
          color: "text.secondary",
          overflowWrap: "anywhere",
          ...(long ? { fontFamily: open ? monoFamily : undefined, fontSize: open ? 12 : undefined } : {}),
          ...(long && !open ? { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } : {}),
        }}
      >
        {text}
      </Typography>
      {long ? (
        <ButtonBase
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          sx={{ mt: 0.5, gap: 0.5, fontSize: 12.5, fontWeight: 600, color: "primary.main", borderRadius: "6px", px: 0.5, ml: -0.5 }}
        >
          {open ? "Hide details" : "Show details"}
          <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms cubic-bezier(.2,.8,.2,1)" }} />
        </ButtonBase>
      ) : null}
    </Box>
  );
}
