import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "depth-field",
  title: "Depth Field",
  description:
    "A WebGL underwater background where scroll is depth: caustics and light shafts near the surface, darkness below, particles that stretch with scroll speed.",
  category: "Backgrounds",
  tags: ["webgl", "shader", "scroll", "water", "particles", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "0-1 depth override. Otherwise read from the scroll position." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container to read depth from. Defaults to the window." },
    { name: "shallow", type: "string", default: '"#2a2a2d"', description: "Water colour at the surface." },
    { name: "mid", type: "string", default: '"#121213"', description: "Water colour halfway down." },
    { name: "deep", type: "string", default: '"#040404"', description: "Water colour at the bottom." },
    { name: "light", type: "string", default: '"#f2f2f2"', description: "Tint of caustics, light shafts and shallow particles." },
    { name: "particles", type: "number", default: "1", description: "Particle density multiplier (0-2, 0 hides them)." },
    { name: "resolution", type: "number", default: "0.6", description: "Render scale; the soft field is rendered small and upscaled." },
    { name: "DepthGauge.stops", type: "{ label: string; target?: string }[]", description: "Companion gauge: sections in order, each found by CSS selector inside root." },
    { name: "DepthGauge.max / unit", type: "number / string", default: '500 / "ml"', description: "Reading at the bottom of the page and its unit." },
    { name: "DepthGauge.color / ink", type: "string", default: '"#fff" / white 90%', description: "Marker colour and scale colour." },
    { name: "DepthGauge.showAfter", type: "number", default: "0.6", description: "Viewport share scrolled before the reading shows." },
  ],
  controls: [
    { prop: "shallow", label: "Surface", type: "color", default: "#3a3a3f" },
    { prop: "mid", label: "Midwater", type: "color", default: "#18181a" },
    { prop: "deep", label: "Bottom", type: "color", default: "#040404" },
    { prop: "light", type: "color", default: "#f2f2f2" },
    { prop: "particles", type: "number", default: 1, min: 0, max: 2, step: 0.1 },
  ],
  usage: `<div style={{ position: "fixed", inset: 0, zIndex: -1 }}>
  <DepthField shallow="#3a0a0e" mid="#160305" deep="#050203" light="#ff8a8f" />
</div>
<DepthGauge style={{ position: "fixed" }} stops={[{ label: "Top" }, { label: "Work", target: "#work" }]} />`,
  origin: "Made as the page-wide background of a lab-themed landing where scrolling is diving into a sample.",
  preview: { height: 560, theme: "dark" },
};
