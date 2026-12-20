"use client";

import { useEffect, useState } from "react";
import { ScribbleMark, type ScribbleMarkProps } from "./scribble-mark";

const DEFAULTS = {
  variant: "zigzag",
  color: "#e6ff5c",
  edge: "#141414",
  thickness: 0.06,
  duration: 1200,
} satisfies Partial<ScribbleMarkProps>;

type Props = Partial<ScribbleMarkProps> & { word?: string };

// redraws every few seconds so the stroke can be watched again
export default function Demo({ word = "out loud.", ...props }: Props) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    let id = 0;
    const loop = (v: boolean) => {
      if (!alive) return;
      setOn(v);
      id = window.setTimeout(() => loop(!v), v ? 3400 : 700);
    };
    id = window.setTimeout(() => loop(true), 300);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#efede6",
        color: "#141414",
        containerType: "size",
        fontWeight: 600,
        letterSpacing: "-0.045em",
        lineHeight: 1.05,
        textAlign: "center",
      }}
    >
      <p style={{ margin: 0, maxWidth: "min(760px, 88%)", textWrap: "balance", fontSize: "clamp(24px, calc(5.4cqw + 8px), 76px)" }}>
        Say the important part <ScribbleMark {...DEFAULTS} {...props} trigger={on}>{word}</ScribbleMark>
      </p>
    </div>
  );
}
