import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import type { CalendarView } from "@/shared/types/calendar";
import { Bone } from "@/ui/page";

/** Placeholder shaped like the view being loaded. */
export function CalendarSkeleton({ view }: { view: CalendarView }) {
  const theme = useTheme();
  if (view === "agenda") {
    return (
      <Box role="status" aria-label="Loading interviews" aria-busy sx={{ p: 2, display: "grid", gap: 1.5 }}>
        {Array.from({ length: 6 }, (_, index) => (
          <Box key={index} sx={{ display: "grid", gridTemplateColumns: "90px 4px 1fr", gap: 1.5, alignItems: "center" }}>
            <Bone width="70%" height={12} />
            <Bone width={4} height={36} radius={2} />
            <Box sx={{ display: "grid", gap: 0.75 }}>
              <Bone width={`${40 + ((index * 13) % 30)}%`} height={12} />
              <Bone width={`${25 + ((index * 17) % 30)}%`} height={10} />
            </Box>
          </Box>
        ))}
      </Box>
    );
  }
  const columns = view === "month" || view === "week" ? 7 : view === "workweek" ? 5 : 1;
  const rows = view === "month" ? 6 : 1;
  return (
    <Box role="status" aria-label="Loading interviews" aria-busy sx={{ display: "grid", gridTemplateColumns: `${view === "month" ? "" : "60px "}repeat(${columns}, 1fr)` }}>
      {view !== "month" ? <Box /> : null}
      {Array.from({ length: columns }, (_, index) => (
        <Box key={`h${index}`} sx={{ p: 1.25, display: "grid", justifyItems: "center", gap: 0.75, borderBottom: `1px solid ${theme.palette.divider}` }}>
          <Bone width={28} height={9} />
          {view !== "month" ? <Bone width={24} height={20} radius={10} /> : null}
        </Box>
      ))}
      {view !== "month" ? <Box sx={{ height: 460 }} /> : null}
      {Array.from({ length: columns * rows }, (_, index) => (
        <Box key={index} sx={{ height: view === "month" ? 112 : 460, p: 1, display: "grid", alignContent: "start", gap: 0.75, borderLeft: `1px solid ${theme.palette.divider}`, borderBottom: view === "month" ? `1px solid ${theme.palette.divider}` : "none" }}>
          {index % 3 === 0 ? <Bone width="80%" height={view === "month" ? 18 : 64} radius={6} sx={{ mt: view === "month" ? 3 : 6 + (index % 4) * 20 }} /> : null}
          {index % 5 === 1 ? <Bone width="65%" height={18} radius={6} sx={{ mt: view === "month" ? 0 : 12 }} /> : null}
        </Box>
      ))}
    </Box>
  );
}
