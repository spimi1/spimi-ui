import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "hairline-word",
  title: "Hairline Word",
  description: "A giant word redrawn as horizontal hairlines that bend away from the cursor and light up around it.",
  category: "Text",
  tags: ["canvas", "cursor", "footer", "zero deps"],
  dependencies: [],
  props: [
    { name: "text", type: "string", default: '"SPIMI"', description: "The word to draw." },
    { name: "fontFamily", type: "string", default: '"inherit"', description: "CSS font-family; CSS variables are resolved before drawing." },
    { name: "fontWeight", type: "number", default: "700", description: "Font weight." },
    { name: "align", type: '"center" | "bottom"', default: '"center"', description: "Vertical placement of the word." },
    { name: "gap", type: "number", default: "9", description: "Gap between hairlines in px." },
    { name: "radius", type: "number", default: "170", description: "Cursor reach in px." },
    { name: "lift", type: "number", default: "22", description: "Max vertical bend in px." },
    { name: "color", type: "string", default: '"#a5acb4"', description: "Resting line colour (hex)." },
    { name: "glow", type: "string", default: '"#ffffff"', description: "Line colour near the cursor (hex)." },
    { name: "lineWidth", type: "number", default: "1", description: "Line width in px." },
    { name: "autoplay", type: "boolean", default: "true", description: "Drift a simulated cursor while the real one is away." },
  ],
  controls: [
    { prop: "text", label: "Text", type: "text", default: "SPIMI", maxLength: 16 },
    { prop: "gap", label: "Line gap", type: "number", default: 9, min: 3, max: 24, step: 1 },
    { prop: "radius", label: "Reach", type: "number", default: 170, min: 40, max: 420, step: 10 },
    { prop: "lift", label: "Bend", type: "number", default: 22, min: 0, max: 70, step: 1 },
    { prop: "color", label: "Lines", type: "color", default: "#a6a6aa" },
    { prop: "glow", label: "Glow", type: "color", default: "#ffffff" },
  ],
  usage: `<div style={{ height: 320 }}>
  <HairlineWord text="STUDIO" align="bottom" />
</div>`,
  origin: "Made as the oversized sign-off in a studio website footer.",
  credit: "Inspired by the hairline wordmark footer on trionn.com.",
  preview: { height: 460, theme: "dark" },
};
