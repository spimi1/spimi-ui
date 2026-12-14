import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "horizon-chart",
  title: "Horizon Chart",
  description: "A chart drawn as a landscape: hills on a monotone spline that roll in a wave on new data, with a dot that rides the curve on a spring.",
  category: "Data",
  tags: ["chart", "svg", "spline", "spring", "zero deps"],
  dependencies: [],
  props: [
    { name: "data", type: "number[]", description: "Values, one per point. The baseline is 0 (or the lowest negative value)." },
    { name: "labels", type: "string[]", description: "X labels, same length as data; a few are shown on the ground and the hovered one in the tooltip." },
    { name: "format", type: "(n: number) => string", default: "toLocaleString", description: "Formats the tooltip value." },
    { name: "color", type: "string", default: '"#ffffff"', description: "Fill of the hills." },
    { name: "mistOpacity", type: "number", default: "0.32", description: "Opacity of the softer ridge behind the hills; 0 hides it." },
    { name: "accent", type: "string", default: '"#111111"', description: "Dot ring, point markers and tooltip value colour." },
    { name: "labelColor", type: "string", default: '"rgba(0,0,0,0.42)"', description: "Colour of the x labels (they sit on the hills)." },
    { name: "tooltipColor", type: "string", default: '"#ffffff"', description: "Tooltip and dot background." },
    { name: "headroom", type: "number", default: "78", description: "Space above the highest hill in px; the tooltip lives there." },
    { name: "ticks", type: "number", default: "7", description: "Most x labels to show." },
    { name: "duration", type: "number", default: "1150", description: "Length of the morph wave in ms." },
    { name: "overshoot", type: "number", default: "1.25", description: "Overshoot of the settling points; 0 = none." },
    { name: "hoverIndex", type: "number | null", description: "Controlled hovered point. Leave undefined to follow the pointer." },
    { name: "onHoverChange", type: "(i: number | null) => void", description: "Called when the pointer picks another point." },
    { name: "ariaLabel", type: "string", description: "Accessible description of the chart." },
  ],
  controls: [
    { prop: "color", type: "color", label: "Hills", default: "#ffffff" },
    { prop: "accent", type: "color", label: "Accent", default: "#111111" },
    { prop: "mistOpacity", type: "number", label: "Mist", default: 0.32, min: 0, max: 1, step: 0.01 },
    { prop: "duration", type: "number", label: "Wave (ms)", default: 1150, min: 300, max: 3000, step: 50 },
    { prop: "overshoot", type: "number", label: "Overshoot", default: 1.25, min: 0, max: 3, step: 0.05 },
  ],
  usage: `<div style={{ height: 260 }}>
  <HorizonChart data={values} labels={days} format={(n) => "$" + n} />
</div>`,
  origin: "Made for a shop owner's dashboard where the ground of the page is the sales chart.",
  preview: { height: 520, theme: "dark" },
};
