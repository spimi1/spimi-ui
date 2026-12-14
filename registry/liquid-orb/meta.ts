import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "liquid-orb",
  title: "Liquid Orb",
  description: "A shaded drop of liquid metal that flies between docking spots as you scroll, stretching along its velocity, with a sun mode and walls it can't cross.",
  category: "Interaction",
  tags: ["webgl", "shader", "scroll", "data attributes", "zero deps"],
  dependencies: [],
  props: [
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container holding the anchors. Defaults to the window (the orb is then position:fixed). With a root, render the orb in a relative box covering the container." },
    { name: "maxSize", type: "number", default: "180", description: "Largest docked diameter in px." },
    { name: "tint", type: "string", default: '"#faf9f6"', description: "Tint multiplied into the mirror-like metal." },
    { name: "warmColor", type: "string", default: '"#ff9f43"', description: 'Colour of the sun mode (data-orb-warm="1").' },
    { name: "stiffness", type: "number", default: "170", description: "Spring stiffness of the flight." },
    { name: "damping", type: "number", default: "21", description: "Spring damping of the flight. Lower = more overshoot." },
    { name: "stretch", type: "number", default: "1", description: "How much the drop stretches along its velocity. 0 keeps it round." },
    { name: "zIndex", type: "number", default: "30", description: "Stacking order of the overlay." },
    { name: "data-orb (anchor)", type: "attribute", description: "Docking spot; the drop's diameter is the element's width. Extras: data-orb-on=\"0\", data-orb-warm=\"1\", data-orb-priority=\"1\", data-orb-horizon=\"<id>\", data-orb-wall=\"<id>\" + data-orb-wall-axis=\"x|y\"." },
    { name: "<OrbKnock />", type: "component", description: "A line the drop knocks on when it scrolls into view. Props: axis, knocks, every, distance, size, color, root." },
  ],
  controls: [
    { prop: "tint", label: "Metal tint", type: "color", default: "#faf9f6" },
    { prop: "warmColor", label: "Sun colour", type: "color", default: "#ff9f43" },
    { prop: "stretch", type: "number", default: 1, min: 0, max: 3, step: 0.1 },
    { prop: "stiffness", type: "number", default: 170, min: 40, max: 500, step: 10 },
    { prop: "damping", type: "number", default: 21, min: 6, max: 50, step: 1 },
    { prop: "maxSize", label: "Max size", type: "number", default: 180, min: 60, max: 260, step: 10 },
  ],
  usage: `<LiquidOrb />

<section>
  <h2>Hello</h2>
  <span data-orb style={{ width: 120, aspectRatio: 1 }} />
</section>`,
  origin: "Made as the signature object of a dark product landing: one drop of metal travelling through the whole page.",
  preview: { height: 560, theme: "dark" },
};
