"use client";

import { useEffect, useRef, useState } from "react";
import { RoutePreloader, type RoutePreloaderProps } from "./route-preloader";

const DEFAULTS = {
  label: "Voyage",
  background: "#efede6",
  ink: "#0c0e12",
  accent: "#e6ff5c",
  minDuration: 1500,
  exitAt: { x: 0.5, y: 0.62 },
} satisfies RoutePreloaderProps;

// What the preloader folds into: a dark scene whose ring bursts out of the fold point.
function Scene({ open }: { open: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#0c0e12", overflow: "hidden", containerType: "size" }}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "62%",
          width: "70cqmin",
          height: "70cqmin",
          borderRadius: "50%",
          border: "1px solid rgba(239,237,230,.25)",
          background: "radial-gradient(circle at 40% 35%, #23262d, #0c0e12 70%)",
          transform: `translate(-50%,-50%) scale(${open ? 1 : 0})`,
          transition: "transform 1.1s cubic-bezier(.34,1.4,.64,1) .45s",
        }}
      />
      <p
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "14%",
          margin: 0,
          textAlign: "center",
          color: "#efede6",
          fontSize: "9cqmin",
          fontWeight: 600,
          letterSpacing: "-0.05em",
          opacity: open ? 1 : 0,
          transform: open ? "none" : "translateY(30%)",
          transition: "opacity .8s .6s, transform 1s cubic-bezier(.22,1,.36,1) .6s",
        }}
      >
        Welcome aboard.
      </p>
    </div>
  );
}

// Simulated loading in uneven bursts; folds into the scene, holds, then replays.
export default function Demo(props: Partial<RoutePreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const [open, setOpen] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(1, v + Math.random() * 0.16 + 0.03);
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 120 + Math.random() * 260));
    };
    list.push(window.setTimeout(step, 500));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setOpen(false);
        setRun((r) => r + 1);
      }, 2200),
    );
  };

  return (
    <RoutePreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onReveal={() => setOpen(true)}
      onDone={replay}
      style={{ position: "absolute", inset: 0, overflow: "hidden" }}
    >
      <Scene open={open} />
    </RoutePreloader>
  );
}
