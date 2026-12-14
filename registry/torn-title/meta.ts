import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "torn-title",
  title: "Torn Title",
  description: "A heading rips into place: a torn-paper filter settles from a violent tear while letters flicker on in random order.",
  category: "Text",
  tags: ["svg filter", "intro", "glitch", "zero deps"],
  dependencies: [],
  props: [
    { name: "text", type: "string", description: "The title text." },
    { name: "as", type: "ElementType", default: '"h1"', description: "Element to render." },
    { name: "duration", type: "number", default: "1900", description: "How long the tear takes to settle, in ms." },
    { name: "trigger", type: '"mount" | "in-view" | "manual"', default: '"mount"', description: "Play on mount, when scrolled into view, or only via ref.play() / playKey." },
    { name: "playKey", type: "string | number", description: "Change it to replay the tear-in." },
    { name: "tear", type: "number", default: "16", description: "Starting displacement as a multiple of the resting one." },
    { name: "roughness", type: "number", default: "0.026", description: "Resting edge roughness in em of the font size." },
    { name: "grit", type: "number", default: "0.5", description: "Amount of grit holes punched into the letters, 0-1." },
    { name: "shadow", type: "boolean", default: "true", description: "Soft drop shadow under the torn letters." },
    { name: "stagger", type: "number", default: "100", description: "Delay between letters starting to flicker, in ms." },
    { name: "ref", type: "Ref<{ play() }>", description: "Imperative handle to replay the effect." },
  ],
  controls: [
    { prop: "text", label: "Text", type: "text", default: "TORN APART", maxLength: 24 },
    { prop: "tear", label: "Tear", type: "number", default: 16, min: 1, max: 40, step: 1 },
    { prop: "roughness", label: "Roughness", type: "number", default: 0.026, min: 0, max: 0.08, step: 0.002 },
    { prop: "grit", label: "Grit", type: "number", default: 0.5, min: 0, max: 1, step: 0.05 },
    { prop: "duration", label: "Duration (ms)", type: "number", default: 1900, min: 400, max: 4000, step: 100 },
  ],
  usage: `<TornTitle text="TORN APART" trigger="in-view" style={{ font: "800 120px/0.9 sans-serif" }} />`,
  origin: "Made for the name title of a dark single-page profile.",
  preview: { height: 480, theme: "dark" },
};
