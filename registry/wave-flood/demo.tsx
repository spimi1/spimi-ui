"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { WaveFlood, type WaveFloodProps } from "./wave-flood";

type DemoProps = Partial<WaveFloodProps> & {
  /** seconds one flood takes */
  duration?: number;
};

const DEFAULTS = { base: "#111113", color: "#fe8500", from: "bottom", drift: true } satisfies Partial<WaveFloodProps>;

// The block fills the stage and its progress is driven in a loop: the colour floods in,
// then the two colours swap roles and the old one floods back over it.
export default function Demo({ duration = 3.2, ...props }: DemoProps) {
  const box = useRef<HTMLDivElement>(null);
  const progress = useMotionValue(0);
  const [cycle, setCycle] = useState(0);
  const visible = useRef(true);
  const base = props.base || DEFAULTS.base;
  const color = props.color || DEFAULTS.color;
  const flip = cycle % 2 === 1;

  // pause the loop off screen
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([en]) => {
      const was = visible.current;
      visible.current = en.isIntersecting;
      if (visible.current && !was) setCycle((c) => c + 1);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // one flood per cycle; the reset to 0 happens before paint, together with the colour swap,
  // so the block shows the colour that just flooded in (no flash)
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    progress.set(0);
    let hold = 0;
    let live = true;
    const a = animate(progress, 0.85, { duration: Math.max(0.4, duration), ease: [0.25, 0.1, 0.6, 1] });
    void a.then(() => {
      if (!live) return; // stop() may resolve it too
      hold = window.setTimeout(() => {
        if (visible.current) setCycle((c) => c + 1);
      }, 450);
    });
    return () => {
      live = false;
      a.stop();
      clearTimeout(hold);
    };
  }, [cycle, duration, progress]);

  return (
    <div ref={box} style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <WaveFlood
        {...DEFAULTS}
        {...props}
        base={flip ? color : base}
        color={flip ? base : color}
        progress={progress}
        height="100%"
        style={{ position: "absolute", inset: 0 }}
      />
    </div>
  );
}
