"use client";

import { MetalFlow, type MetalFlowProps } from "./metal-flow";

const DEFAULTS = {
  background: "#111113",
  ink: "#f2f2f4",
  tint: "#d8dce2",
  contrast: 3,
  speed: 1,
} satisfies MetalFlowProps;

export default function Demo(props: Partial<MetalFlowProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <MetalFlow {...DEFAULTS} {...props} />
    </div>
  );
}
