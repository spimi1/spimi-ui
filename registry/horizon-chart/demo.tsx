"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HorizonChart, type HorizonChartProps } from "./horizon-chart";

const RANGES = [7, 30, 90] as const;

// a seeded random walk with a weekly rhythm, so every load looks the same
function series(days: number) {
  let a = 7;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: { v: number; label: string }[] = [];
  const start = Date.UTC(2026, 8, 1);
  const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  let level = 900;
  for (let i = 0; i < days; i++) {
    level = Math.max(250, level + (rnd() - 0.46) * 180);
    const week = 1 + 0.35 * Math.sin((i / 7) * Math.PI * 2);
    out.push({ v: Math.round(level * week * (0.75 + rnd() * 0.5)), label: fmt.format(start + i * 86400000) });
  }
  return out;
}
const ALL = series(90);

const DEFAULTS = {
  color: "#ffffff",
  accent: "#111111",
  mistOpacity: 0.32,
  duration: 1150,
  overshoot: 1.25,
  ticks: 6,
} satisfies Partial<HorizonChartProps>;

// The chart alone: it cycles 7 / 30 / 90 points to show the morph wave, and a simulated pointer rides the hills.
export default function Demo(props: Partial<HorizonChartProps>) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [hovering, setHovering] = useState(false);
  const [sim, setSim] = useState<number | null>(null);
  const rows = useMemo(() => ALL.slice(-range), [range]);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce.current) return;
    const t = window.setInterval(() => {
      setRange((r) => RANGES[(RANGES.indexOf(r) + 1) % RANGES.length]);
    }, 3800);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const t0 = performance.now();
    const t = window.setInterval(() => {
      const f = reduce.current ? 0.7 : 0.5 + 0.42 * Math.sin((performance.now() - t0) / 1500);
      setSim(Math.round(f * (range - 1)));
    }, 180);
    return () => window.clearInterval(t);
  }, [range]);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#111113" }}>
      <div
        style={{ position: "absolute", left: 0, right: 0, top: "16%", bottom: 0 }}
        onPointerEnter={() => setHovering(true)}
        onPointerLeave={() => setHovering(false)}
      >
        <HorizonChart
          data={rows.map((r) => r.v)}
          labels={rows.map((r) => r.label)}
          ariaLabel={`Chart of the last ${range} values`}
          {...DEFAULTS}
          {...props}
          hoverIndex={hovering ? undefined : sim}
        />
      </div>
    </div>
  );
}
