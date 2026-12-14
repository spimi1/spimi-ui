import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "block-drag",
  title: "Block Drag",
  description:
    "The pointer drags an image's pixels along in coarse blocks, a press throws them outward, and the grid relaxes back.",
  category: "Interaction",
  tags: ["webgl", "image", "video", "pointer", "zero deps"],
  dependencies: [],
  props: [
    { name: "src", type: "string", description: "Image or video URL (needs CORS headers on another origin)." },
    { name: "video", type: "boolean", description: "Treat src as a video. Defaults to true for .mp4/.webm/.mov." },
    { name: "alt", type: "string", default: '""', description: "Accessible description of the picture." },
    { name: "cell", type: "number", default: "24", description: "Grid cell size in CSS px." },
    { name: "maxShift", type: "number", default: "100", description: "Largest shift of a cell in CSS px." },
    { name: "reach", type: "number", default: "5", description: "Radius around the pointer, in cells, that a stroke drags." },
    { name: "dragGain", type: "number", default: "2.6", description: "How much of the pointer's movement a cell picks up." },
    { name: "pokeStrength", type: "number", default: "55", description: "How hard a press throws the cells outward." },
    { name: "relax", type: "number", default: "0.93", description: "Share of the offset kept each 60 fps frame." },
    { name: "split", type: "number", default: "0.1", description: "Colour split between channels at full shift." },
    { name: "idle", type: "boolean", default: "false", description: "A simulated pointer strokes and pokes the picture while no one interacts." },
  ],
  controls: [
    { prop: "cell", label: "Cell size", type: "number", default: 24, min: 8, max: 72, step: 1 },
    { prop: "maxShift", label: "Max shift", type: "number", default: 100, min: 20, max: 260, step: 5 },
    { prop: "split", label: "Colour split", type: "number", default: 0.1, min: 0, max: 0.5, step: 0.01 },
    { prop: "relax", label: "Relax", type: "number", default: 0.93, min: 0.8, max: 0.99, step: 0.005 },
    { prop: "pokeStrength", label: "Press force", type: "number", default: 55, min: 0, max: 160, step: 5 },
  ],
  usage: `<BlockDrag src="/hero.jpg" alt="Studio at night" style={{ width: "100%", height: 600 }} />`,
  origin: "Made for a hero where a filmed character could be pushed around in blocks with the mouse.",
  preview: { height: 520, theme: "dark" },
};
