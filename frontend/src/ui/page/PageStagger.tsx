import { motion } from "motion/react";
import { Children, type ReactNode } from "react";
import { revealVariants, useMotionSafe } from "@/ui/motion";

const seen = new Set<string>();

/**
 * First visit of a page in this session: sections stagger in (header → KPI tiles → cards), capped at 8.
 * Later visits render immediately. `id` identifies the page (e.g. "dashboard").
 */
export function PageStagger({ id, children }: { id: string; children: ReactNode }) {
  const { pick } = useMotionSafe();
  const first = !seen.has(id);
  seen.add(id);
  return (
    <>
      {Children.toArray(children).map((child, index) => (
        <motion.div key={index} variants={pick(revealVariants)} initial={first ? "hidden" : false} animate="visible" custom={index}>
          {child}
        </motion.div>
      ))}
    </>
  );
}
