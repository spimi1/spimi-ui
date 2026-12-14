"use client";

import { SphereGallery, type SphereGalleryProps } from "./sphere-gallery";

const DEFAULTS = {
  count: 24,
  speed: 1,
  cardSize: 1,
  stagger: 0.6,
} satisfies Partial<SphereGalleryProps>;

// the library's own component posters
const SLUGS = [
  "submerged", "liquid-orb", "katana-slash", "agent-face", "grass-field", "liquid-tank-slider", "island-dock",
  "fur-plush", "edge-lens", "blob-buddy", "torn-title", "horizon-chart", "block-drag", "ink-path",
  "hairline-word", "metal-flow", "odometer", "smash-counter", "step-wheel", "sticker-statement",
  "swap-text", "unfold-card", "wave-flood", "xray-lens", "depth-field", "emerge", "formation-scroll", "marquee-preloader",
];
const IMAGES = SLUGS.map((s) => `/posters/${s}.webp`);

export default function Demo(props: Partial<SphereGalleryProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <SphereGallery
        {...DEFAULTS}
        {...props}
        images={IMAGES}
        label="Gallery of component posters"
        style={{ position: "absolute", inset: 0 }}
      />
    </div>
  );
}
