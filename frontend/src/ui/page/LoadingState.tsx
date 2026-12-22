import Box from "@mui/material/Box";
import { keyframes, useTheme } from "@mui/material/styles";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { crossFadeVariants, reducedMotionQuery, useMotionSafe } from "@/ui/motion";
import { layout } from "@/ui/theme/tokens";

const shimmer = keyframes`
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
`;

/** One skeleton block: slow (1.4 s), low-contrast shimmer. */
export function Bone({ width = "100%", height = 12, radius = 6, sx }: { width?: number | string; height?: number | string; radius?: number; sx?: object }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const base = dark ? "rgba(255,255,255,0.055)" : "rgba(15,18,34,0.055)";
  const hi = dark ? "rgba(255,255,255,0.10)" : "rgba(15,18,34,0.025)";
  return (
    <Box
      aria-hidden
      sx={{
        width,
        height,
        borderRadius: `${radius}px`,
        background: `linear-gradient(90deg, ${base} 0%, ${base} 35%, ${hi} 50%, ${base} 65%, ${base} 100%)`,
        backgroundSize: "200% 100%",
        animation: `${shimmer} 1.4s linear infinite`,
        [reducedMotionQuery]: { animation: "none" },
        ...sx,
      }}
    />
  );
}

/** Table skeleton matching DataTable rows (44 px). */
export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  const theme = useTheme();
  const widths = ["68%", "52%", "40%", "60%", "36%", "48%"];
  return (
    <Box role="status" aria-label="Loading table" aria-busy>
      <Box sx={{ height: 40, display: "flex", alignItems: "center", gap: 3, px: 2, bgcolor: theme.palette.surface.subtle, borderBottom: `1px solid ${theme.palette.divider}` }}>
        {Array.from({ length: columns }, (_, column) => (
          <Box key={column} sx={{ flex: column === 0 ? 2 : 1 }}>
            <Bone width="40%" height={9} />
          </Box>
        ))}
      </Box>
      {Array.from({ length: rows }, (_, row) => (
        <Box key={row} sx={{ height: layout.tableRowHeight, display: "flex", alignItems: "center", gap: 3, px: 2, borderBottom: row === rows - 1 ? 0 : `1px solid ${theme.palette.divider}` }}>
          {Array.from({ length: columns }, (_, column) => (
            <Box key={column} sx={{ flex: column === 0 ? 2 : 1 }}>
              <Bone width={widths[(row + column) % widths.length]} height={10} />
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
}

/** KPI tile skeleton. */
export function StatTileSkeleton() {
  const theme = useTheme();
  return (
    <Box role="status" aria-label="Loading" sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", p: "16px 18px", bgcolor: "background.paper", display: "grid", gap: "14px" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
        <Bone width="45%" height={10} />
        <Bone width={28} height={28} radius={8} />
      </Box>
      <Bone width="55%" height={24} radius={6} />
    </Box>
  );
}

/** Card skeleton with a title and text lines. */
export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  const theme = useTheme();
  return (
    <Box role="status" aria-label="Loading" sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", p: "20px", bgcolor: "background.paper", display: "grid", gap: "12px" }}>
      <Bone width="35%" height={14} />
      {Array.from({ length: lines }, (_, line) => (
        <Bone key={line} width={["92%", "78%", "64%", "85%"][line % 4]} height={10} />
      ))}
    </Box>
  );
}

/** Swaps a skeleton for content with a fast fade, never a flash. */
export function ContentFade({ loading, skeleton, children }: { loading: boolean; skeleton: ReactNode; children: ReactNode }) {
  const { pick } = useMotionSafe();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={loading ? "skeleton" : "content"} variants={pick(crossFadeVariants)} initial="initial" animate="enter" exit="exit">
        {loading ? skeleton : children}
      </motion.div>
    </AnimatePresence>
  );
}
