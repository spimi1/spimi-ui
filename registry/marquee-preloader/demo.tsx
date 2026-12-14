"use client";

import { useEffect, useRef, useState } from "react";
import { MarqueePreloader, type MarqueePreloaderProps } from "./marquee-preloader";

const DEFAULTS = {
  label: "Loading",
  accent: "#1539ff",
  background: "#f4f4f0",
  minDuration: 1300,
} satisfies MarqueePreloaderProps;

// Simulated loading in uneven bursts; the curtain lifts onto the bare stage, then it replays.
export default function Demo(props: Partial<MarqueePreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(1, v + Math.random() * 0.16 + (Math.random() < 0.2 ? 0.2 : 0.02));
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 120 + Math.random() * 260));
    };
    list.push(window.setTimeout(step, 700));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setRun((r) => r + 1);
      }, 1400),
    );
  };

  return (
    <MarqueePreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onDone={replay}
      style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#d9d9d9" }}
    />
  );
}
