import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "scribble-mark",
  title: "Scribble Mark",
  description:
    "A hand-drawn underline that draws itself under a word when it scrolls into view, at the same stroke weight whatever the word's width.",
  category: "Text",
  tags: ["underline", "highlight", "svg", "scroll", "zero deps"],
  dependencies: [],
  props: [
    { name: "children", type: "ReactNode", description: "The word or phrase to underline; it stays on one line." },
    { name: "variant", type: '"zigzag" | "swoosh" | "double"', default: '"zigzag"', description: "Line shape." },
    { name: "color", type: "string", default: '"#e6ff5c"', description: "Line colour." },
    { name: "edge", type: "string", description: "Outline under the line, so a pale colour still reads on a pale background." },
    { name: "thickness", type: "number", default: "0.06", description: "Stroke width in em of the text." },
    { name: "duration", type: "number", default: "1200", description: "Draw time in ms." },
    { name: "delay", type: "number", default: "400", description: "Wait before drawing, in ms." },
    { name: "trigger", type: '"view" | "mount" | boolean', default: '"view"', description: "Draw on scroll into view, on mount, or control it with a boolean." },
  ],
  controls: [
    { prop: "variant", label: "Shape", type: "select", default: "zigzag", options: ["zigzag", "swoosh", "double"] },
    { prop: "color", label: "Line", type: "color", default: "#e6ff5c" },
    { prop: "edge", label: "Edge", type: "color", default: "#141414" },
    { prop: "thickness", label: "Thickness (em)", type: "number", default: 0.06, min: 0.02, max: 0.14, step: 0.01 },
    { prop: "duration", label: "Draw (ms)", type: "number", default: 1200, min: 300, max: 3000, step: 50 },
    { prop: "word", label: "Word", type: "text", default: "out loud.", maxLength: 24 },
  ],
  usage: `<h2>
  The things founders <ScribbleMark edge="#141414">ask us most.</ScribbleMark>
</h2>`,
  origin: "Traced from a marker scribble for a landing page that wanted one hand-made gesture among clean type.",
  preview: { height: 420 },
};
