import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "metal-flow",
  title: "Metal Flow",
  description: "A slow liquid-metal background: domain-warped noise in raw WebGL with sheen, glints and a lean toward the pointer.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "liquid metal", "noise", "zero deps"],
  dependencies: [],
  props: [
    { name: "background", type: "string", default: '"#0a0a0b"', description: "Base colour the metal sits in (hex)." },
    { name: "ink", type: "string", default: '"#f2f2f4"', description: "Colour of the molten body (hex)." },
    { name: "tint", type: "string", default: '"#d8dce2"', description: "Colour of the soft specular sheen (hex)." },
    { name: "contrast", type: "number", default: "1", description: "Strength of the body against the background." },
    { name: "speed", type: "number", default: "1", description: "Flow speed multiplier." },
    { name: "mouse", type: "boolean", default: "true", description: "Lean the flow toward the pointer." },
    { name: "quality", type: '"auto" | "high" | "low"', default: '"auto"', description: "auto detects weak devices; low renders at 35% and 24 fps, high at 50% and 30 fps." },
    { name: "children", type: "ReactNode", description: "Content layered over the background." },
  ],
  controls: [
    { prop: "ink", type: "color", default: "#f2f2f4" },
    { prop: "tint", label: "sheen", type: "color", default: "#d8dce2" },
    { prop: "background", type: "color", default: "#111113" },
    { prop: "contrast", type: "number", default: 3, min: 0.2, max: 6, step: 0.1 },
    { prop: "speed", type: "number", default: 1, min: 0, max: 5, step: 0.1 },
  ],
  usage: `<section style={{ height: "100vh" }}>
  <MetalFlow>
    <h1>Hello</h1>
  </MetalFlow>
</section>`,
  origin: "Made as the hero background of an online store landing page.",
  preview: { height: 520, theme: "dark" },
};
