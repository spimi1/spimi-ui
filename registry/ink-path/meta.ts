import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "ink-path",
  title: "Ink Path",
  description:
    "One hand-drawn line writes itself through your content on scroll, with cursive loops between stops, a dot on the tip and stops that light up as the ink arrives.",
  category: "Navigation",
  tags: ["scroll", "svg", "bezier", "timeline", "zero deps"],
  dependencies: [],
  props: [
    { name: "children", type: "ReactNode", description: "Content with [data-ink-stop] elements; the line passes the centre of a [data-ink-anchor] inside each (or the stop)." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container. Defaults to the window." },
    { name: "color", type: "string", default: '"#141414"', description: "Ink colour." },
    { name: "ghost", type: "string", default: '"rgba(20,20,20,0.12)"', description: 'Colour of the undrawn path ("none" hides it).' },
    { name: "width", type: "number", default: "14", description: "Stroke width in px." },
    { name: "head", type: "number", default: "13", description: "Radius of the dot on the tip (0 hides it)." },
    { name: "loops", type: "boolean", default: "true", description: "Cursive loop on every other segment." },
    { name: "startX", type: "number", default: "0.86", description: "Entry point at the top, as a share of the width." },
    { name: "endX", type: "number", default: "0.5", description: "Exit point at the bottom, as a share of the width." },
    { name: "at", type: "number", default: "0.62", description: "Reading line the tip follows, as a share of the viewport height." },
    { name: "dim", type: "boolean", default: "true", description: 'Built-in dim/pop style for stops; turn off to style [data-on="true"] yourself.' },
    { name: "onStopChange", type: "(lit: number) => void", description: "Called with the number of lit stops when it changes." },
  ],
  controls: [
    { prop: "color", label: "Ink", type: "color", default: "#141414" },
    { prop: "width", label: "Stroke", type: "number", default: 14, min: 2, max: 32, step: 1 },
    { prop: "head", label: "Tip dot", type: "number", default: 13, min: 0, max: 30, step: 1 },
    { prop: "loops", type: "boolean", default: true },
    { prop: "startX", label: "Entry x", type: "number", default: 0.86, min: 0, max: 1, step: 0.01 },
  ],
  usage: `<InkPath color="#e5484d">
  {steps.map((s) => (
    <div key={s.id} data-ink-stop>
      <h3>{s.title} <span data-ink-anchor>●</span></h3>
    </div>
  ))}
</InkPath>`,
  origin: "Made for a learning-path section on a light, poster-style landing page.",
  preview: { height: 560 },
};
