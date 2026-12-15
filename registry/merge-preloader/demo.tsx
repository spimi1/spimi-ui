"use client";

import { useEffect, useRef, useState } from "react";
import { MergePreloader, type MergePreloaderProps } from "./merge-preloader";

const DEFAULTS = {
  label: "Loading",
  droplets: 6,
  tint: "#d6d6d6",
  viscosity: 0.5,
  background: "#0b0b0c",
  minDuration: 1600,
} satisfies MergePreloaderProps;

// Abstract stage under the metal: a soft silver bloom, ripple rings and grain, settling in on reveal.
function Stage({ on }: { on: boolean }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#111113",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "-10%",
          background:
            "radial-gradient(circle at 50% 50%, rgba(236,236,238,.9) 0, rgba(170,170,174,.55) 9%, rgba(60,60,64,.35) 26%, rgba(17,17,19,0) 52%)," +
            "repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,.07) 0 1px, transparent 1px 34px)",
          // always painted (it sits under the overlay), so the reveal never waits on a first raster
          transform: on ? "scale(1)" : "scale(1.22)",
          transition: on ? "transform 1.8s cubic-bezier(.16,1,.3,1)" : "none",
          willChange: "transform",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.18,
          mixBlendMode: "overlay",
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")",
        }}
      />
    </div>
  );
}

// Simulated loading in uneven bursts; the ring opens onto the stage, it holds, then replays.
export default function Demo(props: Partial<MergePreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const [on, setOn] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(1, v + Math.random() * 0.12 + (Math.random() < 0.2 ? 0.18 : 0.02));
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 160 + Math.random() * 320));
    };
    list.push(window.setTimeout(step, 600));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setOn(false);
        setRun((r) => r + 1);
      }, 1600),
    );
  };

  return (
    <MergePreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onReveal={() => setOn(true)}
      onDone={replay}
      style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#111113" }}
    >
      <Stage on={on} />
    </MergePreloader>
  );
}
