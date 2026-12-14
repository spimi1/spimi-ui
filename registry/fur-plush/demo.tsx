"use client";

import { useEffect, useRef, useState } from "react";
import { FurPlush, type FurPlushProps, type PlushState } from "./fur-plush";

const SEEDS = ["ada", "bo", "cyra", "aq", "echo", "fig", "gale", "juno"];
const STATES: PlushState[] = ["idle", "done", "waiting", "idle", "thinking", "working", "idle", "paused"];

const DEFAULTS = { furLength: 0.075 } satisfies Partial<FurPlushProps>;

/** `state: "mixed"` lets every plush walk through the states on its own offset; `count` = how many seeds to show. */
type DemoProps = Partial<Omit<FurPlushProps, "state">> & { state?: PlushState | "mixed"; count?: number };

export default function Demo({ state = "mixed", count = 8, ...props }: DemoProps) {
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 400, h: 275 });
  const [tick, setTick] = useState(0);
  const mixed = !STATES.includes(state as PlushState);
  const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Math.round(Number(count) || 8))));

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setDim({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!mixed) return;
    const t = setInterval(() => setTick((n) => n + 1), 3200);
    return () => clearInterval(t);
  }, [mixed]);

  // the most columns that still fit, then the biggest size for that grid
  const n = seeds.length;
  const wide = dim.w / dim.h > 1.1;
  const cols = n <= 2 ? n : n <= 4 ? (wide ? n : 2) : wide ? Math.ceil(n / 2) : 2;
  const rows = Math.ceil(n / cols);
  const size = Math.max(60, Math.min(n === 1 ? 420 : 260, (dim.w * 0.9) / cols, (dim.h * 0.9) / rows));

  return (
    <div ref={box} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#d9d9d9" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${size}px)` }}>
        {seeds.map((seed, i) => (
          <FurPlush
            key={seed}
            {...DEFAULTS}
            {...props}
            seed={seed}
            size={size}
            state={mixed ? STATES[(tick + i * 3) % STATES.length] : (state as PlushState)}
          />
        ))}
      </div>
    </div>
  );
}
