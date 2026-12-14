"use client";

import { useEffect, useRef, useState } from "react";
import { AgentFace, type AgentFaceProps, type FaceState } from "./agent-face";

// seeds picked so the grid shows all 12 bodies and 12 colours
const SEEDS = ["ada", "bo", "cyra", "aq", "echo", "fig", "gale", "iris", "a14", "juno", "bex", "yarrow"];
const STATES: FaceState[] = ["idle", "working", "thinking", "waiting", "done", "idle", "blocked", "paused"];

const DEFAULTS = { eyes: "cut", eyeColor: "#0b0b0c", knit: false } satisfies Partial<AgentFaceProps>;

/** `state: "mixed"` lets every face walk through the states on its own offset. */
type DemoProps = Partial<Omit<AgentFaceProps, "state">> & { state?: FaceState | "mixed" };

export default function Demo({ state = "mixed", ...props }: DemoProps) {
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 400, h: 275 });
  const [tick, setTick] = useState(0);
  const mixed = !STATES.includes(state as FaceState);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setDim({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!mixed) return;
    const t = setInterval(() => setTick((n) => n + 1), 2600);
    return () => clearInterval(t);
  }, [mixed]);

  const cols = dim.w / dim.h > 1.25 ? 6 : 4;
  const rows = Math.ceil(SEEDS.length / cols);
  // gaps are 0.3 × size, so the grid spans size × (n + 0.3 (n − 1)) on each axis
  const size = Math.max(36, Math.min(150, (dim.w * 0.86) / (cols + 0.3 * (cols - 1)), (dim.h * 0.74) / (rows + 0.3 * (rows - 1))));

  return (
    <div ref={box} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#d9d9d9", color: "#111113" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, auto)`, gap: `${size * 0.3}px ${size * 0.3}px` }}>
        {SEEDS.map((seed, i) => (
          <AgentFace
            key={seed}
            {...DEFAULTS}
            {...props}
            seed={seed}
            size={size}
            // mixed: each face on its own offset, so the grid never moves in lockstep
            state={mixed ? STATES[(tick + i * 3) % STATES.length] : (state as FaceState)}
          />
        ))}
      </div>
    </div>
  );
}
