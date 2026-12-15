"use client";

import { useEffect, useRef, useState } from "react";
import { PortalPreloader, type PortalPreloaderProps } from "./portal-preloader";

const DEFAULTS = {
  label: "Loading",
  ink: "#0e0e10",
  background: "#ececed",
  zoom: true,
  digits: 3,
  minDuration: 1800,
} satisfies PortalPreloaderProps;

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

// What waits behind the hole: a graphite sphere on fine rings, all in code.
function Scene() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "radial-gradient(120% 120% at 50% 50%, #dcdcde 0%, #b4b4b8 34%, #5c5c61 66%, #1c1c1f 100%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "repeating-radial-gradient(circle at 50% 50%, rgba(10,10,12,.22) 0 1px, transparent 1.5px 18px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          height: "66%",
          aspectRatio: "1",
          transform: "translate(-50%,-50%)",
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 36% 28%, #fbfbfb 0%, #c9c9cc 9%, #6d6d72 28%, #222225 56%, #0b0b0c 78%), #0b0b0c",
          boxShadow: "inset -18px -24px 60px rgba(255,255,255,.08), 0 40px 80px -30px rgba(0,0,0,.45)",
        }}
      />
      <div style={{ position: "absolute", inset: 0, backgroundImage: GRAIN, opacity: 0.16, mixBlendMode: "multiply" }} />
    </div>
  );
}

// Simulated loading in uneven bursts; the camera dives through the last zero, holds, then it replays.
export default function Demo(props: Partial<PortalPreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(1, v + Math.random() * 0.14 + (Math.random() < 0.2 ? 0.18 : 0.02));
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 140 + Math.random() * 300));
    };
    list.push(window.setTimeout(step, 600));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setRun((r) => r + 1);
      }, 1600),
    );
  };

  return (
    <PortalPreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onDone={replay}
      style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#d9d9d9" }}
    >
      <Scene />
    </PortalPreloader>
  );
}
