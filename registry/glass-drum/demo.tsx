"use client";

import { GlassDrum, type GlassDrumProps } from "./glass-drum";

const DEFAULTS = {
  speed: 10,
  autoplay: "step",
  refraction: 1,
  dispersion: 0.45,
  tilt: 19,
  glass: true,
} satisfies Partial<GlassDrumProps>;

// the library's own component posters
const IMAGES = [
  "liquid-orb",
  "katana-slash",
  "agent-face",
  "grass-field",
  "fur-plush",
  "metal-flow",
  "island-dock",
  "blob-buddy",
  "xray-lens",
  "submerged",
  "torn-title",
].map((s) => `/posters/${s}.webp`);

export default function Demo(props: Partial<GlassDrumProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <GlassDrum {...DEFAULTS} {...props} images={IMAGES} background="#111113" style={{ position: "absolute", inset: 0 }} />
    </div>
  );
}
