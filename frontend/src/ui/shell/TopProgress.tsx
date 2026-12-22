import Box from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";
import { AnimatePresence, motion } from "motion/react";
import { reducedMotionQuery, transition } from "@/ui/motion";

const slide = keyframes`
  0% { transform: translateX(-100%) scaleX(.4); }
  50% { transform: translateX(30%) scaleX(.6); }
  100% { transform: translateX(110%) scaleX(.4); }
`;

/** Thin top progress bar while data loads (e.g. after a group switch). Progress may loop. */
export function TopProgress({ active }: { active: boolean }) {
  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="progress"
          role="progressbar"
          aria-label="Loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: transition.fast }}
          exit={{ opacity: 0, transition: transition.exitBase }}
          style={{ position: "absolute", left: 0, right: 0, bottom: -1, height: 2, overflow: "hidden", zIndex: 2 }}
        >
          <Box
            sx={{
              width: "100%",
              height: "100%",
              transformOrigin: "left",
              background: "linear-gradient(90deg, transparent, #4f46e5 30%, #7c3aed 70%, transparent)",
              animation: `${slide} 1.1s cubic-bezier(.4,0,.2,1) infinite`,
              [reducedMotionQuery]: { animation: "none", transform: "none", opacity: 0.6 },
            }}
          />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
