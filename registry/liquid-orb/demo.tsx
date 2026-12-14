"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { LiquidOrb, OrbKnock, type LiquidOrbProps } from "./liquid-orb";

const DEFAULTS = {
  maxSize: 180,
  tint: "#faf9f6",
  warmColor: "#ff9f43",
  stiffness: 170,
  damping: 21,
  stretch: 1,
} satisfies LiquidOrbProps;

// docking spots in % of the stage: x, y, width (the drop's diameter)
const SPOTS = [
  { x: 28, y: 46, w: 21 },
  { x: 76, y: 24, w: 8 },
  { x: 66, y: 70, w: 13 },
];
const KNOCK = SPOTS.length;
const SUN = KNOCK + 1;
// ms each station holds
const HOLD = [2300, 1700, 1900, 3000, 3200];

const spot = (x: number, y: number, w: number): CSSProperties => ({
  position: "absolute",
  left: `${x}%`,
  top: `${y}%`,
  width: `clamp(28px, ${w}%, 200px)`,
  aspectRatio: "1",
  transform: "translate(-50%, -50%)",
});

export default function Demo(props: Partial<LiquidOrbProps>) {
  const stage = useRef<HTMLDivElement>(null);
  const knockBox = useRef<HTMLDivElement>(null);
  const horizon = `lo-hz-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const [at, setAt] = useState(0);
  const [knockRun, setKnockRun] = useState(0);

  // tour the stations on a timer; at the knock station, remount OrbKnock once the drop has arrived
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = setTimeout(() => setAt((i) => (i + 1) % HOLD.length), HOLD[at]);
    const knock = at === KNOCK ? setTimeout(() => setKnockRun((r) => r + 1), 450) : undefined;
    return () => {
      clearTimeout(next);
      clearTimeout(knock);
    };
  }, [at]);

  // OrbKnock owns its docking spot, so switch it on and off from here
  useEffect(() => {
    knockBox.current?.querySelector<HTMLElement>("[data-orb]")?.setAttribute("data-orb-on", at === KNOCK ? "1" : "0");
  }, [at, knockRun]);

  return (
    <div ref={stage} style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#111113", color: "#f2f2f3" }}>
      {SPOTS.map((s, i) => (
        <span key={i} data-orb data-orb-on={at === i ? "1" : "0"} style={spot(s.x, s.y, s.w)} />
      ))}

      <div
        ref={knockBox}
        style={{ position: "absolute", left: "30%", right: "30%", top: "30%", bottom: "30%", opacity: at === KNOCK ? 1 : 0, transition: "opacity .5s" }}
      >
        <OrbKnock key={knockRun} size={72} distance={74} style={{ height: "100%" }} />
      </div>

      <span
        id={horizon}
        style={{ position: "absolute", left: "8%", right: "8%", top: "70%", height: 1, background: "rgba(255,255,255,.28)", opacity: at === SUN ? 1 : 0, transition: "opacity .6s" }}
      />
      <span data-orb data-orb-on={at === SUN ? "1" : "0"} data-orb-warm="1" data-orb-horizon={horizon} style={spot(50, 70, 22)} />

      <LiquidOrb {...DEFAULTS} {...props} root={stage} />
    </div>
  );
}
