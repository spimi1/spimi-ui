"use client";

import { CausticPool, type CausticPoolProps } from "./caustic-pool";

const DEFAULTS = {
  floor: "#111113",
  light: "#f4f4f5",
  intensity: 1,
  scale: 1,
  speed: 1,
  tiles: 72,
  tileColor: "#28282d",
  dispersion: 0.35,
  ripples: true,
} satisfies CausticPoolProps;

export default function Demo(props: Partial<CausticPoolProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <CausticPool {...DEFAULTS} {...props} />
    </div>
  );
}
