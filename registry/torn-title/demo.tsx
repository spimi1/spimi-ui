"use client";

import { useEffect, useState } from "react";
import { TornTitle, type TornTitleProps } from "./torn-title";

const DEFAULTS = {
  text: "TORN APART",
  duration: 1900,
  tear: 16,
  roughness: 0.026,
  grit: 0.5,
} satisfies Partial<TornTitleProps>;

export default function Demo(props: Partial<TornTitleProps>) {
  const p = { ...DEFAULTS, ...props };
  const [key, setKey] = useState(0);

  // replay on a loop so the preview keeps tearing
  useEffect(() => {
    const t = window.setTimeout(() => setKey((k) => k + 1), Math.max(2400, p.duration + 2300));
    return () => window.clearTimeout(t);
  }, [key, p.duration]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        containerType: "size",
        display: "grid",
        placeItems: "center",
        background: "#111113",
        color: "#ecebe8",
        overflow: "hidden",
      }}
    >
      <TornTitle
        {...p}
        playKey={key}
        style={{
          margin: 0,
          padding: "0 4cqw",
          textAlign: "center",
          font: "800 min(19cqw, 34cqh)/0.86 var(--font-display)",
          letterSpacing: "-0.045em",
        }}
      />
    </div>
  );
}
