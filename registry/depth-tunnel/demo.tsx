"use client";

import { useRef } from "react";
import { DepthTunnel, type DepthTunnelProps } from "./depth-tunnel";

const SLUGS = [
  "katana-slash",
  "fur-plush",
  "block-drag",
  "grass-field",
  "edge-lens",
  "blob-buddy",
  "wave-flood",
  "unfold-card",
  "agent-face",
  "torn-title",
  "horizon-chart",
  "submerged",
  "smash-counter",
  "metal-flow",
];
const IMAGES = SLUGS.map((s) => `/posters/${s}.webp`);

const DEFAULTS = {
  speed: 0.35,
  surge: 6,
  stretch: 1,
  fog: 0.45,
  spread: 1.9,
  glass: true,
  background: "#111113",
} satisfies Partial<DepthTunnelProps>;

// Its own scroll container: the canvas sticks while a tall spacer scrolls under it.
// Idle, the corridor flies itself (slow glide with an occasional surge).
export default function Demo(props: Partial<DepthTunnelProps>) {
  const root = useRef<HTMLDivElement>(null);
  const bg = props.background ?? DEFAULTS.background;
  return (
    <div
      ref={root}
      style={{ position: "absolute", inset: 0, overflowY: "auto", background: bg, scrollbarWidth: "none", containerType: "size" }}
    >
      <div style={{ height: "900cqh" }}>
        <DepthTunnel
          {...DEFAULTS}
          {...props}
          images={IMAGES}
          root={root}
          style={{ position: "sticky", top: 0, width: "100%", height: "100cqh" }}
        />
      </div>
    </div>
  );
}
