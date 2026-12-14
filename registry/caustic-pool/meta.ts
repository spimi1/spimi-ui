import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "caustic-pool",
  title: "Caustic Pool",
  description:
    "The floor of a sunlit pool seen from above: real refracted caustics, a wobbling tile grid and ripples where you touch the water, in raw WebGL.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "caustics", "water", "ripple", "hero", "zero deps"],
  dependencies: [],
  props: [
    { name: "floor", type: "string", default: '"#111113"', description: "Colour of the pool floor (hex)." },
    { name: "light", type: "string", default: '"#f4f4f5"', description: "Colour of the caustic light (hex)." },
    { name: "intensity", type: "number", default: "1", description: "Brightness of the light lines." },
    { name: "scale", type: "number", default: "1", description: "Size of the caustic pattern (2 = twice as large)." },
    { name: "speed", type: "number", default: "1", description: "Wave speed multiplier; 0 freezes the water." },
    { name: "tiles", type: "number", default: "0", description: "Floor tile size in px; 0 hides the tile grid." },
    { name: "tileColor", type: "string", default: '"#28282d"', description: "Colour of the tile grout lines (hex)." },
    { name: "dispersion", type: "number", default: "0.35", description: "Chromatic split of the light lines (0 = none, 2 = strong)." },
    { name: "ripples", type: "boolean", default: "true", description: "Touching the water drops ripples; idle, it drops its own." },
    { name: "quality", type: '"auto" | "high" | "low"', default: '"auto"', description: "auto detects weak devices; low uses a coarser ray mesh, lower resolution and 24 fps." },
    { name: "children", type: "ReactNode", description: "Content layered over the background." },
  ],
  controls: [
    { prop: "light", type: "color", default: "#f4f4f5" },
    { prop: "floor", type: "color", default: "#111113" },
    { prop: "intensity", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "scale", type: "number", default: 1, min: 0.4, max: 3, step: 0.05 },
    { prop: "tiles", label: "tile size", type: "number", default: 72, min: 0, max: 200, step: 4 },
    { prop: "dispersion", type: "number", default: 0.35, min: 0, max: 2, step: 0.05 },
  ],
  usage: `<section style={{ height: "100vh" }}>
  <CausticPool tiles={72}>
    <h1>Hello</h1>
  </CausticPool>
</section>`,
  origin: "Made as a calm hero background for a wellness landing page.",
  preview: { height: 520, theme: "dark" },
};
