import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "wave-flood",
  title: "Wave Flood",
  description: "A scroll-driven section transition: three layered wave crests flood the next colour in from the bottom, left or right.",
  category: "Backgrounds",
  tags: ["scroll", "svg", "section transition", "waves"],
  dependencies: ["motion"],
  props: [
    { name: "base", type: "string", description: "Colour of the section above, the one being covered." },
    { name: "color", type: "string", description: "Colour of the section below, the one flooding in." },
    { name: "tide", type: "string", default: "color", description: "Colour the paler leading crests are mixed from." },
    { name: "from", type: '"bottom" | "left" | "right"', default: '"bottom"', description: "Side the water comes from." },
    { name: "height", type: "number | string", default: '"54vh"', description: "Block height: px number or any CSS length." },
    { name: "transparentBase", type: "boolean", default: "false", description: "Transparent instead of base, so the waves cover whatever is behind." },
    { name: "drift", type: "boolean", default: "true", description: "Slow sideways drift of the front crests." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container. Defaults to the window." },
    { name: "progress", type: "MotionValue<number>", description: "Drive it yourself: 0 = entering at the bottom, 1 = leaving at the top." },
  ],
  controls: [
    { prop: "base", label: "Base", type: "color", default: "#111113" },
    { prop: "color", label: "Flood colour", type: "color", default: "#fe8500" },
    { prop: "from", label: "From", type: "select", default: "bottom", options: ["bottom", "left", "right"] },
    { prop: "drift", label: "Drift", type: "boolean", default: true },
    { prop: "duration", label: "Flood time (s)", type: "number", default: 3.2, min: 0.8, max: 6, step: 0.1 },
  ],
  usage: `<section style={{ background: "#0d0d0e" }}>…</section>
<WaveFlood base="#0d0d0e" color="#e9e5dd" />
<section style={{ background: "#e9e5dd" }}>…</section>`,
  origin: "Made to join the colour chapters of a studio landing page.",
  preview: { height: 560, theme: "dark" },
};
