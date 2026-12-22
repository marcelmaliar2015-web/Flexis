import Box, { type BoxProps } from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";
import { brandGradient } from "@/ui/theme/tokens";
import { reducedMotionQuery } from "@/ui/motion";

const driftA = keyframes`
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(-6%, 5%, 0) scale(1.08); }
`;
const driftB = keyframes`
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(7%, -6%, 0) scale(1.06); }
`;

type BrandSurfaceProps = BoxProps & {
  /** Slowly drift the two glows (20 s). Disabled under reduced motion. */
  drift?: boolean;
  /** Faint grid texture fading from the top (Desktop card grain). */
  grid?: boolean;
  /** Glow strength multiplier, 0–1.5. */
  glow?: number;
};

/**
 * The brand gradient (indigo → violet) with the sky and violet radial glows of the Desktop card.
 * Used sparingly: sign-in brand panel, landing hero, desktop band, empty-state art.
 */
export function BrandSurface({ drift = false, grid = true, glow = 1, children, sx, ...rest }: BrandSurfaceProps) {
  const animation = (name: string) => (drift ? `${name} 20s ease-in-out infinite` : "none");
  return (
    <Box
      {...rest}
      sx={[
        { position: "relative", overflow: "hidden", color: "#fff", background: brandGradient, isolation: "isolate" },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: "-20%",
          zIndex: -1,
          pointerEvents: "none",
          opacity: glow,
          background: "radial-gradient(45% 40% at 85% 10%, rgba(56, 189, 248, 0.42) 0%, rgba(56, 189, 248, 0) 70%)",
          animation: animation(driftA),
          willChange: drift ? "transform" : undefined,
          [reducedMotionQuery]: { animation: "none" },
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: "-20%",
          zIndex: -1,
          pointerEvents: "none",
          opacity: glow,
          background: "radial-gradient(45% 45% at 12% 92%, rgba(168, 85, 247, 0.5) 0%, rgba(168, 85, 247, 0) 70%)",
          animation: animation(driftB),
          willChange: drift ? "transform" : undefined,
          [reducedMotionQuery]: { animation: "none" },
        }}
      />
      {grid ? (
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: -1,
            pointerEvents: "none",
            opacity: 0.5,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            maskImage: "radial-gradient(120% 80% at 50% 0%, #000 0%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(120% 80% at 50% 0%, #000 0%, transparent 75%)",
          }}
        />
      ) : null}
      {children}
    </Box>
  );
}
