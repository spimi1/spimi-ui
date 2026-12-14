import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "contour-field",
  title: "Contour Field",
  description: "An animated topographic map background: crisp anti-aliased contour lines over a slowly evolving terrain, with a hill that follows the pointer.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "topographic", "contour lines", "map", "noise", "zero deps"],
  dependencies: [],
  props: [
    { name: "background", type: "string", default: '"#d9d9d9"', description: "Paper colour (hex)." },
    { name: "line", type: "string", default: '"#111113"', description: "Contour line colour (hex)." },
    { name: "accent", type: "string", description: "Colour of the index contours (hex). Defaults to line." },
    { name: "density", type: "number", default: "20", description: "Contour levels across the terrain's height range; more means tighter lines." },
    { name: "lineWidth", type: "number", default: "1", description: "Line width in CSS px. Index contours are 2.2x wider." },
    { name: "indexEvery", type: "number", default: "5", description: "Every Nth contour is an index contour; 0 turns them off." },
    { name: "speed", type: "number", default: "1", description: "Terrain evolution speed multiplier; 0 freezes it." },
    { name: "fill", type: "number", default: "0.15", description: "Faint stepped elevation tint between lines, 0 to 1." },
    { name: "mouse", type: "boolean", default: "true", description: "The pointer pushes the hill. When off or idle, the hill drifts on its own." },
    { name: "hill", type: "number", default: "1", description: "Height of the pointer hill (1 is about eight rings at the default density). Negative digs a crater, 0 turns it off." },
    { name: "radius", type: "number", default: "0.22", description: "Hill radius as a share of the box height." },
    { name: "quality", type: '"auto" | "high" | "low"', default: '"auto"', description: "auto detects weak devices; low caps at 1x pixel ratio and 30 fps, high at 2x and 60 fps." },
    { name: "children", type: "ReactNode", description: "Content layered over the map." },
  ],
  controls: [
    { prop: "line", type: "color", default: "#111113" },
    { prop: "background", type: "color", default: "#d9d9d9" },
    { prop: "density", type: "number", default: 20, min: 4, max: 48, step: 1 },
    { prop: "hill", type: "number", default: 1, min: -2, max: 2, step: 0.1 },
    { prop: "speed", type: "number", default: 1, min: 0, max: 5, step: 0.1 },
    { prop: "fill", type: "number", default: 0.15, min: 0, max: 1, step: 0.05 },
  ],
  usage: `<section style={{ height: "100vh" }}>
  <ContourField density={20} hill={1}>
    <h1>Hello</h1>
  </ContourField>
</section>`,
  origin: "Made as a hero background for a studio landing page.",
  preview: { height: 520, theme: "light" },
};
