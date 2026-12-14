import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "emerge",
  title: "Emerge",
  description: "Headings condense out of liquid: turbulent and blurred low in the viewport, crisp at reading height.",
  category: "Text",
  tags: ["scroll", "svg filter", "zero deps"],
  dependencies: [],
  props: [
    { name: "as", type: "ElementType", default: '"h2"', description: "Element to render." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container. Defaults to the window." },
    { name: "strength", type: "number", default: "80", description: "Max displacement in px at the bottom edge." },
    { name: "blur", type: "number", default: "5", description: "Max blur in px." },
    { name: "distance", type: "number", default: "0.55", description: "Share of the viewport height the text travels before it is sharp." },
  ],
  controls: [
    { prop: "lines", label: "Lines (comma-separated)", type: "text", default: "Below the surface, Out of the haze, Into focus, Clear.", maxLength: 160 },
    { prop: "strength", label: "Displacement", type: "number", default: 80, min: 0, max: 220, step: 5 },
    { prop: "blur", label: "Blur", type: "number", default: 5, min: 0, max: 16, step: 0.5 },
    { prop: "distance", label: "Distance", type: "number", default: 0.55, min: 0.2, max: 1, step: 0.05 },
  ],
  usage: `<Emerge as="h2">Built to last.</Emerge>`,
  origin: "Made for a lab-themed product landing where scrolling is diving into a flask.",
  preview: { height: 560 },
};
