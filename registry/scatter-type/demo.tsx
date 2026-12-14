"use client";

import { useRef } from "react";
import { ScatterType, type ScatterTypeProps } from "./scatter-type";

const DEFAULTS = {
  text: "Out of order",
  fontFamily: "var(--font-display)",
  fontWeight: 800,
  mode: "through",
  spread: 1,
  rotation: 150,
  stagger: 0.6,
  shade: 0.7,
  color: "#111113",
  idle: 1500,
} satisfies Partial<ScatterTypeProps>;

// Its own scroll container: a tall track with the headline pinned. Scrolling scrubs it,
// and whenever nobody scrolls for a moment it plays its loop by itself.
export default function Demo(props: Partial<ScatterTypeProps>) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={root}
      tabIndex={0}
      style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden", background: "#d9d9d9", outline: "none", scrollbarWidth: "none", containerType: "size" }}
    >
      <div ref={track} style={{ height: "400cqh" }}>
        <div style={{ position: "sticky", top: 0, height: "100cqh" }}>
          <ScatterType
            {...DEFAULTS}
            {...props}
            fit
            root={root}
            target={track}
            style={{
              position: "absolute",
              inset: "7% 7%",
              width: "auto",
              height: "auto",
              lineHeight: 0.92,
              letterSpacing: "-0.02em",
              fontVariationSettings: '"wdth" 88, "opsz" 96',
            }}
          />
        </div>
      </div>
    </div>
  );
}
