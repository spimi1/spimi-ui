"use client";

import {
  motion,
  isMotionValue,
  useMotionValue,
  useTransform,
  useReducedMotion,
  type MotionValue,
  type TargetAndTransition,
} from "motion/react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/**
 * SmashCounter: a 000→100 style counter whose digits get hit when something
 * lands on it. The outer digits are thrown sideways in an arc and the middle
 * one is flattened, then they pop back when the hit is over.
 */
export type SmashCounterProps = {
  /** The number to show, or a MotionValue (updates without re-rendering). */
  value: number | MotionValue<number>;
  /** Number of digits, zero-padded. */
  digits?: number;
  /**
   * The hit. A boolean holds the smashed state while true; a number smashes
   * every time it goes up, and the digits come back after `recoverAfter`.
   */
  smash?: boolean | number;
  /** ms before the digits come back after a numeric smash. */
  recoverAfter?: number;
  /** Small caption above the digits (hidden during a hit). */
  label?: ReactNode;
  /** Font size of the digits (any CSS length). */
  size?: number | string;
  /** Digit colour. */
  color?: string;
  /** Caption colour. */
  labelColor?: string;
  /** Digit font family. */
  fontFamily?: string;
  /** Digit font weight. */
  fontWeight?: number;
  /** Throw distance multiplier for the flying digits. */
  force?: number;
  className?: string;
  style?: CSSProperties;
};

const fly = (dir: -1 | 1, k: number, force: number): TargetAndTransition => {
  const d = (1.05 + k * 0.05) * (dir > 0 ? 1.05 : 1);
  return {
    x: `${dir * (2.56 + k * 0.5) * force}em`,
    y: ["0em", `${-(0.76 + k * 0.12) * force}em`, `${(2.1 + k * 0.2) * force}em`],
    rotate: dir * (78 + k * 14),
    opacity: [1, 1, 0],
    scaleX: 1,
    scaleY: 1,
    transition: {
      x: { duration: d, ease: [0.12, 0.8, 0.3, 1] },
      y: { duration: d, times: [0, 0.31, 1], ease: ["easeOut", "easeIn"] },
      rotate: { duration: d, ease: "easeOut" },
      opacity: { duration: d, times: [0, 0.7, 1] },
    },
  };
};

const SQUASH: TargetAndTransition = {
  x: 0,
  y: 0,
  rotate: 0,
  scaleY: 0.05,
  scaleX: 1.7,
  opacity: [1, 1, 0],
  transition: {
    scaleY: { duration: 0.16, ease: [0.2, 0.9, 0.3, 1] },
    scaleX: { duration: 0.22, ease: "easeOut" },
    opacity: { duration: 0.5, times: [0, 0.5, 1] },
  },
};

// back in place: jump home unseen, then pop up from the baseline
const WHOLE = (i: number): TargetAndTransition => ({
  x: 0,
  y: 0,
  rotate: 0,
  scaleX: [0.6, 1],
  scaleY: [0.2, 1],
  opacity: [0, 1],
  transition: {
    x: { duration: 0 },
    y: { duration: 0 },
    rotate: { duration: 0 },
    scaleX: { type: "spring", stiffness: 420, damping: 16, delay: i * 0.05 },
    scaleY: { type: "spring", stiffness: 420, damping: 13, delay: i * 0.05 },
    opacity: { duration: 0.15, delay: i * 0.05 },
  },
});

/** What digit i of n does on impact: left half flies left, right half right, the middle squashes. */
const burst = (i: number, n: number, force: number): TargetAndTransition => {
  const mid = (n - 1) / 2;
  if (Math.abs(i - mid) < 0.01) return SQUASH;
  const k = Math.abs(i - mid) - (n % 2 ? 1 : 0.5); // 0 for the digits next to the middle
  return fly(i < mid ? -1 : 1, k, force);
};

function Digit({ text, i, hit, n, force }: { text: MotionValue<string>; i: number; hit: boolean; n: number; force: number }) {
  const ch = useTransform(text, (s) => s[i] ?? "");
  const [ever, setEver] = useState(hit);
  if (hit && !ever) setEver(true);
  return (
    <motion.span
      style={{ display: "inline-block", originY: 1, willChange: "transform" }}
      initial={false}
      // before the first hit there is nothing to restore, so stay put
      animate={hit ? burst(i, n, force) : ever ? WHOLE(i) : { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1, opacity: 1 }}
    >
      {ch}
    </motion.span>
  );
}

export function SmashCounter({
  value,
  digits = 3,
  smash = false,
  recoverAfter = 1400,
  label,
  size = "clamp(72px, 16vw, 220px)",
  color = "currentColor",
  labelColor,
  fontFamily = "inherit",
  fontWeight = 800,
  force = 1,
  className,
  style,
}: SmashCounterProps) {
  const reduce = useReducedMotion();
  const own = useMotionValue(typeof value === "number" ? value : 0);
  const source = isMotionValue(value) ? value : own;
  useEffect(() => {
    if (typeof value === "number") own.set(value);
  }, [value, own]);
  const top = 10 ** digits - 1;
  const text = useTransform(source, (v) =>
    String(Math.min(top, Math.max(0, Math.round(v)))).padStart(digits, "0"),
  );

  // numeric trigger: count hits as they arrive, recover after a while
  const [seen, setSeen] = useState(smash);
  const [hits, setHits] = useState(0);
  const [healed, setHealed] = useState(0);
  if (smash !== seen) {
    setSeen(smash);
    if (typeof smash === "number" && typeof seen === "number" && smash > seen) setHits((h) => h + 1);
  }
  useEffect(() => {
    if (!hits) return;
    const t = setTimeout(() => setHealed(hits), recoverAfter);
    return () => clearTimeout(t);
  }, [hits, recoverAfter]);
  const hit = !reduce && (typeof smash === "boolean" ? smash : hits > healed);

  return (
    <div
      className={className}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={top}
      aria-valuenow={typeof value === "number" ? Math.round(value) : undefined}
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        fontSize: size,
        userSelect: "none",
        ...style,
      }}
    >
      {label != null && (
        <motion.span
          animate={{ opacity: hit ? 0 : 0.7, y: hit ? -20 : 0 }}
          transition={{ duration: 0.25 }}
          style={{
            fontFamily: "ui-monospace, monospace",
            fontWeight: 500,
            fontSize: "0.09em",
            letterSpacing: "0.4em",
            paddingLeft: "0.4em",
            marginBottom: "0.3em",
            textTransform: "uppercase",
            color: labelColor ?? color,
          }}
        >
          {label}
        </motion.span>
      )}
      <span
        aria-hidden="true"
        style={{
          display: "flex",
          lineHeight: 0.8,
          color,
          fontFamily,
          fontWeight,
          fontVariationSettings: '"wdth" 75, "opsz" 96',
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {Array.from({ length: digits }, (_, i) => (
          <Digit key={i} text={text} i={i} hit={hit} n={digits} force={force} />
        ))}
      </span>
    </div>
  );
}
