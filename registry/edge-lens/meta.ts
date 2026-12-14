import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "edge-lens",
  title: "Edge Lens",
  description:
    "A wide-lens flare at the edges of a box: whatever crosses an edge is stretched toward it with colour fringes and a slight pinch. Ships as a GLSL module and an image strip.",
  category: "Backgrounds",
  tags: ["webgl", "glsl", "carousel", "lens", "zero deps"],
  dependencies: [],
  props: [
    { name: "images", type: "string[]", description: "Image URLs (need CORS headers on another origin); they repeat around the strip." },
    { name: "cardHeight", type: "number", default: "0.62", description: "Card height as a share of the box height." },
    { name: "aspect", type: "number", default: "0.78", description: "Card width / height." },
    { name: "gap", type: "number", default: "20", description: "Space between cards in px." },
    { name: "radius", type: "number", default: "14", description: "Corner radius in px." },
    { name: "speed", type: "number", default: "40", description: "Drift in px per second; negative goes right. Paused for reduced motion." },
    { name: "draggable", type: "boolean", default: "true", description: "Drag the strip, with momentum." },
    { name: "zone", type: "number", default: "0.14", description: "Lens band width as a share of the shorter side." },
    { name: "warp", type: "number", default: "1", description: "Lens strength, 0 (off) to 1." },
    { name: "split", type: "[number, number, number]", default: "[-0.1, 0, 0.07]", description: "Colour fringe spread per channel, in units of the band." },
    { name: "label", type: "string", description: "Accessible description of the strip." },
  ],
  controls: [
    { prop: "warp", label: "Strength", type: "number", default: 1, min: 0, max: 1, step: 0.05 },
    { prop: "zone", label: "Band width", type: "number", default: 0.14, min: 0.04, max: 0.35, step: 0.01 },
    { prop: "speed", type: "number", default: 40, min: -200, max: 200, step: 5 },
    { prop: "cardHeight", label: "Card height", type: "number", default: 0.62, min: 0.3, max: 0.95, step: 0.01 },
    { prop: "radius", type: "number", default: 14, min: 0, max: 60, step: 1 },
  ],
  usage: `<EdgeLens images={covers} style={{ height: 480 }} />

// or bend your own pass: include the module and sample through lensMap()
import { EDGE_LENS_GLSL } from "./edge-lens";`,
  origin: "Made so that cards, props and a filmed character all bend the same way as they cross the screen's edges.",
  credit: 'Technique after the "Warp Carousel" edge-stretch effect.',
  preview: { height: 480, theme: "dark" },
};
