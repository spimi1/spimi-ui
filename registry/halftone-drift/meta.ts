import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "halftone-drift",
  title: "Halftone Drift",
  description: "A living print halftone in raw WebGL: a rotated dot screen over drifting light, dots that merge into ink, a pointer lens and optional off-register second ink.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "halftone", "print", "riso", "zero deps"],
  dependencies: [],
  props: [
    { name: "background", type: "string", default: '"#d9d9d9"', description: "Paper colour (hex)." },
    { name: "ink", type: "string", default: '"#111113"', description: "Main ink colour (hex)." },
    { name: "second", type: "string | null", default: "null", description: "Second ink printed off-register at another screen angle and multiplied over the first (hex), or null for one colour." },
    { name: "cell", type: "number", default: "10", description: "Dot pitch in CSS px." },
    { name: "angle", type: "number", default: "30", description: "Screen angle in degrees." },
    { name: "speed", type: "number", default: "1", description: "Drift speed multiplier; 0 freezes the tone field." },
    { name: "contrast", type: "number", default: "1", description: "Spread of the tone field: higher means more solid ink and more bare paper." },
    { name: "mouse", type: "boolean", default: "true", description: "Let the pointer act as a lens; otherwise a simulated one keeps drifting." },
    { name: "lens", type: "number", default: "0.4", description: "Lens strength: positive swells the dots under the pointer, negative shrinks them." },
    { name: "grain", type: "number", default: "0.4", description: "Paper speckle and ragged dot edges, 0 to 1." },
    { name: "quality", type: '"auto" | "high" | "low"', default: '"auto"', description: "auto detects weak devices; low renders at 1x and 24 fps, high at up to 2x and 30 fps." },
    { name: "children", type: "ReactNode", description: "Content layered over the background." },
  ],
  controls: [
    { prop: "ink", type: "color", default: "#111113" },
    { prop: "background", label: "paper", type: "color", default: "#d9d9d9" },
    { prop: "cell", label: "cell size", type: "number", default: 10, min: 4, max: 28, step: 1 },
    { prop: "angle", type: "number", default: 30, min: 0, max: 90, step: 1 },
    { prop: "speed", type: "number", default: 1, min: 0, max: 4, step: 0.1 },
    { prop: "second", label: "second ink", type: "select", default: "none", options: ["none", "#ff3b2f", "#1539ff", "#f2c200"] },
  ],
  usage: `<section style={{ height: "100vh" }}>
  <HalftoneDrift second="#1539ff">
    <h1>Hello</h1>
  </HalftoneDrift>
</section>`,
  origin: "Made as a background for an editorial print-inspired landing page.",
  preview: { height: 520, theme: "light" },
};
