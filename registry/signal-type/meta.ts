import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "signal-type",
  title: "Signal Type",
  description:
    "A headline decoded out of an ordered-dither field: chunky cells refine to the pixel, a scan band sweeps, letters lock one by one with a flash, and the pointer scrambles the signal.",
  category: "Text",
  tags: ["webgl", "dither", "shader", "cursor", "zero deps"],
  dependencies: [],
  props: [
    { name: "text", type: "string | string[]", description: "The headline, or several lines decoded one after another." },
    { name: "as", type: "ElementType", default: '"h2"', description: "Element to render; it holds the real text for screen readers." },
    { name: "fontFamily", type: "string", default: '"inherit"', description: "CSS font-family; CSS variables are resolved before painting." },
    { name: "fontWeight", type: "number", default: "800", description: "Font weight." },
    { name: "tracking", type: "number", default: "-0.02", description: "Letter spacing in em." },
    { name: "fit", type: "boolean", default: "true", description: "Scale each line to fill the box; when false the element's CSS font-size is used." },
    { name: "ink", type: "string", default: '"#ecebe8"', description: "Ink colour (hex)." },
    { name: "background", type: "string", default: '"#111113"', description: "Background colour (hex); the component paints its whole box." },
    { name: "accent", type: "string", default: '"#1539ff"', description: "Colour of the lock flash, used nowhere else (hex)." },
    { name: "duration", type: "number", default: "2400", description: "Length of one decode in ms." },
    { name: "cell", type: "number", default: "16", description: "Largest dither cell in CSS px (snapped to a power of two)." },
    { name: "hold", type: "number", default: "2500", description: "How long a decoded line holds before dissolving when looping, in ms." },
    { name: "loop", type: "boolean", default: "false", description: "Keep cycling: decode, hold, dissolve, next line." },
    { name: "interactive", type: "boolean", default: "true", description: "Pointer scrambles the signal locally; a press sends a de-sync ripple." },
    { name: "trigger", type: '"mount" | "in-view" | "manual"', default: '"mount"', description: "Decode on mount, when scrolled into view, or only via ref.play() / playKey." },
    { name: "playKey", type: "string | number", description: "Change it to decode again." },
    { name: "ref", type: "Ref<{ play() }>", description: "Imperative handle to decode again from the first line." },
  ],
  controls: [
    { prop: "text", label: "Lines (comma-separated)", type: "text", default: "SIGNAL, Decoded, SPIMI", maxLength: 80 },
    { prop: "duration", label: "Decode (ms)", type: "number", default: 2400, min: 600, max: 6000, step: 100 },
    { prop: "cell", label: "Max cell", type: "number", default: 16, min: 2, max: 32, step: 2 },
    { prop: "ink", label: "Ink", type: "color", default: "#ecebe8" },
    { prop: "accent", label: "Flash", type: "color", default: "#1539ff" },
    { prop: "loop", label: "Loop", type: "boolean", default: true },
  ],
  usage: `<div style={{ height: 360 }}>
  <SignalType text={["SIGNAL", "Decoded"]} loop fontFamily="var(--font-display)" />
</div>`,
  origin: "Made as a decoding headline for a dark, type-led landing.",
  preview: { height: 480, theme: "dark" },
};
