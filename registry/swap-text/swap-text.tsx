"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * SwapText: animated text replacement. Short strings roll in character by
 * character (old letters lift out, new ones rise from below on a stagger);
 * long strings, where a per-letter roll would take ages and look busy,
 * crossfade with a slight lift instead. The box can remember the largest size
 * it has shown, so swapping between texts of different length never makes
 * the surrounding layout jump.
 */
export type SwapTextProps = {
  /** the text to show; changing it animates the swap */
  text: string;
  /** "roll" per character, "fade" crossfade, "auto" picks by length */
  mode?: "roll" | "fade" | "auto";
  /** in "auto", texts up to this many characters roll, longer ones fade */
  rollThreshold?: number;
  /** ms between characters in the roll */
  staggerDelay?: number;
  /** duration of the incoming animation in ms */
  duration?: number;
  /** keep the widest size seen so far, so layout around it does not jump */
  reserveSpace?: boolean;
  className?: string;
  style?: CSSProperties;
};

const EASE = [0.16, 1, 0.3, 1] as const;
const noopSubscribe = () => () => {};
const cell: CSSProperties = { gridColumn: 1, gridRow: 1 };

// split by grapheme so emoji and combined accents roll as one character
function graphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  }
  return [...text];
}

function Rolling({ text, duration, staggerDelay }: { text: string; duration: number; staggerDelay: number }) {
  return (
    <motion.span aria-hidden="true" style={{ ...cell, display: "inline-flex", whiteSpace: "nowrap" }}>
      {graphemes(text).map((ch, i) => (
        <motion.span
          key={`${ch}-${i}`}
          style={{ display: "inline-block" }}
          initial={{ opacity: 0, y: "105%" }}
          animate={{ opacity: 1, y: "0%", transition: { duration: duration / 1000, delay: (i * staggerDelay) / 1000, ease: EASE } }}
          exit={{ opacity: 0, y: "-46%", transition: { duration: (duration * 0.68) / 1000, delay: (i * staggerDelay) / 1000, ease: EASE } }}
        >
          {ch === " " ? " " : ch}
        </motion.span>
      ))}
    </motion.span>
  );
}

function Fading({ text, duration }: { text: string; duration: number }) {
  return (
    <motion.span
      aria-hidden="true"
      style={{ ...cell, display: "block" }}
      initial={{ opacity: 0, y: 5, filter: "blur(2px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: duration / 1000, ease: EASE } }}
      exit={{ opacity: 0, y: -3, filter: "blur(1.5px)", transition: { duration: (duration * 0.62) / 1000, ease: EASE } }}
    >
      {text}
    </motion.span>
  );
}

export function SwapText({
  text,
  mode = "auto",
  rollThreshold = 28,
  staggerDelay = 18,
  duration = 320,
  reserveSpace = true,
  className,
  style,
}: SwapTextProps) {
  const reduce = useReducedMotion();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const ref = useRef<HTMLSpanElement>(null);
  const [reserved, setReserved] = useState({ width: 0, height: 0 });
  const resolved = mode === "auto" ? (text.length <= rollThreshold ? "roll" : "fade") : mode;

  // remember the largest box ever shown (it only grows, so swaps never shrink the layout)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const remember = () => {
      const r = el.getBoundingClientRect();
      setReserved((k) => {
        const width = Math.max(k.width, r.width);
        const height = Math.max(k.height, r.height);
        return width > k.width + 0.5 || height > k.height + 0.5 ? { width, height } : k;
      });
    };
    const frame = requestAnimationFrame(remember);
    const ro = new ResizeObserver(remember);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [resolved]);

  if (hydrated && reduce) {
    return (
      <span
        ref={ref}
        className={className}
        style={resolved === "fade" ? { display: "block", width: "100%", ...style } : { display: "inline-block", whiteSpace: "nowrap", ...style }}
      >
        {text}
      </span>
    );
  }

  if (resolved === "fade") {
    return (
      <span
        ref={ref}
        aria-label={text}
        aria-live="polite"
        aria-atomic="true"
        className={className}
        style={{ position: "relative", display: "grid", width: "100%", boxSizing: "border-box", overflow: "hidden", minBlockSize: reserved.height || undefined, ...style }}
      >
        <AnimatePresence initial={false} mode="sync">
          <Fading key={text} text={text} duration={duration} />
        </AnimatePresence>
      </span>
    );
  }

  return (
    <span
      ref={ref}
      aria-label={text}
      aria-live="polite"
      aria-atomic="true"
      className={className}
      style={{
        position: "relative",
        display: "inline-grid",
        overflow: "hidden",
        whiteSpace: "nowrap",
        verticalAlign: "baseline",
        // widen the clip box without moving anything: glyph overhang (italics,
        // negative letter-spacing) is not cut off at the edges
        paddingInline: "0.08em",
        boxSizing: "border-box",
        marginInline: "-0.08em",
        minInlineSize: reserveSpace ? reserved.width || undefined : undefined,
        minBlockSize: reserved.height || undefined,
        ...style,
      }}
    >
      <AnimatePresence initial={false} mode="sync">
        <Rolling key={text} text={text} duration={duration} staggerDelay={staggerDelay} />
      </AnimatePresence>
    </span>
  );
}
