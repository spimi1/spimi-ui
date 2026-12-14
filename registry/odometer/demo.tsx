"use client";

import { useEffect, useRef, useState } from "react";
import { LikeBurst, Odometer, type LikeBurstProps, type OdometerProps } from "./odometer";

const flip = (l: { on: boolean; n: number }) => ({ on: !l.on, n: l.n + (l.on ? -1 : 1) });

const DEFAULTS = {
  duration: 1100,
  stagger: 70,
  easing: "cubic-bezier(0.22, 1.3, 0.36, 1)",
} satisfies Partial<OdometerProps>;

type DemoProps = Partial<OdometerProps> & Pick<LikeBurstProps, "sparks" | "distance">;

// One big odometer that keeps counting (and goes compact past 9,999), and the like burst with its own small odometer.
export default function Demo({ sparks = 12, distance = 28, ...props }: DemoProps) {
  const [count, setCount] = useState(2480);
  const [like, setLike] = useState({ on: false, n: 1204 });
  const touched = useRef(-Infinity);
  const o = { ...DEFAULTS, ...props };

  useEffect(() => {
    const a = window.setInterval(() => setCount((v) => (v > 40000 ? 2480 : v + 150 + Math.floor(Math.random() * 950))), 2200);
    // idle: like / unlike by itself so the card shows the burst
    const c = window.setInterval(() => {
      if (performance.now() - touched.current < 6000) return;
      setLike(flip);
    }, 2600);
    return () => {
      window.clearInterval(a);
      window.clearInterval(c);
    };
  }, []);

  const toggle = () => {
    touched.current = performance.now();
    setLike(flip);
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        containerType: "size",
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
        alignContent: "center",
        gap: "6cqh",
        background: "#111113",
        color: "#f2f2f2",
      }}
    >
      <Odometer {...o} value={count} style={{ font: "800 min(20cqw, 30cqh)/1 var(--font-display)" }} />
      <button
        type="button"
        onClick={toggle}
        aria-pressed={like.on}
        aria-label={like.on ? "Unlike" : "Like"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.55em",
          padding: "0.4em 0.6em",
          border: 0,
          background: "none",
          color: "#f2f2f2",
          cursor: "pointer",
          font: "600 clamp(16px, 3cqw, 26px)/1 var(--font-display)",
        }}
      >
        <LikeBurst active={like.on} sparks={sparks} distance={distance}>
          <svg width="1.15em" height="1.15em" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path
              d="M12 20.5s-7.5-4.6-9.3-9.4C1.6 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.5 3.5 4.4 6.6-1.8 4.8-9.3 9.4-9.3 9.4z"
              fill={like.on ? "currentColor" : "none"}
              style={{ transition: "fill .3s" }}
            />
          </svg>
        </LikeBurst>
        <Odometer {...o} value={like.n} />
      </button>
    </div>
  );
}
