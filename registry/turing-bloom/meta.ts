import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "turing-bloom",
  title: "Turing Bloom",
  description: "A living Gray-Scott reaction-diffusion background in raw WebGL2: coral, spots or worms that keep growing and bloom wherever the pointer paints.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "reaction diffusion", "gray-scott", "generative", "interactive", "zero deps"],
  dependencies: [],
  props: [
    { name: "background", type: "string", default: '"#111113"', description: "Colour behind the pattern (hex)." },
    { name: "ink", type: "string", default: '"#ececed"', description: "Colour of the pattern (hex)." },
    { name: "pattern", type: '"coral" | "spots" | "worms" | "waves"', default: '"coral"', description: "Feed/kill preset; switching morphs the live pattern." },
    { name: "scale", type: "number", default: "1", description: "Size of the features; 1 is about 2.6 CSS px per simulation cell." },
    { name: "speed", type: "number", default: "1", description: "Simulation speed multiplier (0 freezes it)." },
    { name: "relief", type: "number", default: "0.6", description: "Embossed relief strength; 0 is a flat two-tone pattern." },
    { name: "mouse", type: "boolean", default: "true", description: "Paint new growth with the pointer." },
    { name: "quality", type: '"auto" | "high" | "low"', default: '"auto"', description: "auto detects weak devices; low uses fewer cells and steps at 1x pixels, high up to 2x pixels." },
    { name: "children", type: "ReactNode", description: "Content layered over the background." },
  ],
  controls: [
    { prop: "pattern", type: "select", default: "coral", options: ["coral", "spots", "worms", "waves"] },
    { prop: "scale", type: "number", default: 1, min: 0.5, max: 2.5, step: 0.1 },
    { prop: "speed", type: "number", default: 1, min: 0, max: 3, step: 0.1 },
    { prop: "relief", type: "number", default: 0.6, min: 0, max: 1, step: 0.05 },
    { prop: "ink", type: "color", default: "#ececed" },
    { prop: "background", type: "color", default: "#111113" },
  ],
  usage: `<section style={{ height: "100vh" }}>
  <TuringBloom pattern="coral">
    <h1>Hello</h1>
  </TuringBloom>
</section>`,
  origin: "Made as a generative background for a biotech landing page.",
  preview: { height: 520, theme: "dark" },
};
