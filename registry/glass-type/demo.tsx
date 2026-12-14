"use client";

import { GlassType, type GlassTypeProps } from "./glass-type";

const DEFAULTS = {
  text: "Glass",
  fontFamily: "var(--font-display)",
  fontWeight: 800,
  refraction: 1,
  dispersion: 1,
  thickness: 1,
  speed: 1,
  backdrop: "flow",
} satisfies Partial<GlassTypeProps>;

export default function Demo(props: Partial<GlassTypeProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <GlassType {...DEFAULTS} {...props} />
    </div>
  );
}
