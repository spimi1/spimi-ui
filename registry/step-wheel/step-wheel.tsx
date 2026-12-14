"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/**
 * StepWheel: labels on a real CSS 3D cylinder. Each step sits on the drum's
 * circumference (rotateX + translateZ), so the next step peeks out tucked and
 * tilted under the current one, and changing the step turns the whole drum on
 * a spring. You see the DIRECTION of travel, not just "something changed".
 * With prefers-reduced-motion it becomes plain text: rotation around the X
 * axis is exactly the kind of motion that triggers nausea.
 */
export type StepWheelProps = {
  /** labels, one per step */
  steps: ReactNode[];
  /** current step (controlled) */
  index: number;
  /** height of one label row in px */
  itemHeight?: number;
  /** visible rows; 1 shows only the current step, 3 shows a neighbour above and below */
  rows?: number;
  /** degrees between neighbouring steps on the drum */
  angle?: number;
  /** drum radius in px; defaults to ~1.3x the row height so neighbours sit one row apart */
  radius?: number;
  /** CSS perspective in px; defaults to 12x the row height */
  perspective?: number;
  /** opacity of the steps that are not current */
  dim?: number;
  spring?: { bounce?: number; duration?: number };
  /** text for screen readers, e.g. (i, n) => `Step ${i + 1} of ${n}` */
  announce?: (index: number, total: number) => string;
  className?: string;
  style?: CSSProperties;
};

export function StepWheel({
  steps,
  index,
  itemHeight = 20,
  rows = 1,
  angle = 46,
  radius,
  perspective,
  dim = 0.35,
  spring = { bounce: 0.18, duration: 0.55 },
  announce,
  className,
  style,
}: StepWheelProps) {
  const reduce = useReducedMotion();
  const total = steps.length;
  const current = Math.max(0, Math.min(total - 1, index));
  const R = radius ?? itemHeight * 1.3;
  const live = (
    <span
      aria-live="polite"
      style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}
    >
      {announce ? announce(current, total) : null}
      {announce ? " " : null}
      {steps[current]}
    </span>
  );

  if (reduce) {
    return (
      <span className={className} style={{ position: "relative", display: "inline-block", ...style }}>
        <span aria-hidden="true">{steps[current]}</span>
        {live}
      </span>
    );
  }

  // more than one row: fade the edges so neighbours dissolve into the drum's turn
  const mask = rows > 1 ? "linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)" : undefined;

  return (
    <div className={className} style={{ position: "relative", width: "100%", ...style }}>
      {/* the window onto the drum; neighbours beyond it are clipped */}
      <div
        aria-hidden="true"
        style={{
          position: "relative",
          width: "100%",
          height: itemHeight * rows,
          overflow: "hidden",
          perspective: perspective ?? itemHeight * 12,
          WebkitMaskImage: mask,
          maskImage: mask,
        }}
      >
        <motion.div
          style={{ position: "absolute", left: 0, right: 0, top: (itemHeight * (rows - 1)) / 2, height: itemHeight, transformStyle: "preserve-3d" }}
          animate={{ rotateX: current * angle }}
          transition={{ type: "spring", bounce: spring.bounce ?? 0.18, duration: spring.duration ?? 0.55 }}
        >
          {steps.map((label, i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                inset: 0,
                display: "grid",
                placeItems: "center",
                whiteSpace: "nowrap",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                transform: `rotateX(${-i * angle}deg) translateZ(${R}px)`,
                // neighbours dimmed: the current step is the only readable one
                opacity: i === current ? 1 : dim,
                transition: "opacity 300ms ease",
              }}
            >
              {label}
            </span>
          ))}
        </motion.div>
      </div>
      {live}
    </div>
  );
}
