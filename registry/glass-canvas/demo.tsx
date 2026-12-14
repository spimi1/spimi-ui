"use client";

import { GlassCanvas, type GlassCanvasProps } from "./glass-canvas";

const SLUGS = [
  "submerged", "liquid-orb", "katana-slash", "agent-face", "grass-field", "liquid-tank-slider", "island-dock", "fur-plush",
  "edge-lens", "blob-buddy", "torn-title", "horizon-chart", "block-drag", "ink-path", "hairline-word",
  "metal-flow", "odometer", "smash-counter", "step-wheel", "sticker-statement", "swap-text", "unfold-card",
  "wave-flood", "xray-lens", "depth-field", "emerge", "formation-scroll", "marquee-preloader",
];
const IMAGES = SLUGS.map((s) => `/posters/${s}.webp`);

const DEFAULTS = {
  columns: 3.6,
  lens: true,
  lensSize: 0.4,
  magnify: 1.32,
  dispersion: 0.18,
  bulge: 1,
} satisfies Partial<GlassCanvasProps>;

export default function Demo(props: Partial<GlassCanvasProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <GlassCanvas
        {...DEFAULTS}
        {...props}
        images={IMAGES}
        label="Endless gallery of component posters under a glass lens"
        style={{ position: "absolute", inset: 0 }}
      />
    </div>
  );
}
