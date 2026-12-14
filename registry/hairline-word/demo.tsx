"use client";

import { HairlineWord, type HairlineWordProps } from "./hairline-word";

const DEFAULTS = {
  text: "SPIMI",
  fontFamily: "var(--font-display)",
  fontWeight: 800,
  gap: 9,
  radius: 170,
  lift: 22,
  color: "#a6a6aa",
  glow: "#ffffff",
} satisfies Partial<HairlineWordProps>;

export default function Demo(props: Partial<HairlineWordProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113", overflow: "hidden" }}>
      <HairlineWord
        {...DEFAULTS}
        {...props}
        style={{ position: "absolute", inset: "6% 4%", width: "auto", height: "auto" }}
      />
    </div>
  );
}
