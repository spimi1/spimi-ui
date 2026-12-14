import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "fur-plush",
  title: "Fur Plush",
  description: "Furry 3D plush creatures generated from a seed: an extruded body shape covered in shell fur, with bead eyes and state-driven motion.",
  category: "Characters",
  tags: ["three.js", "shell fur", "avatar", "procedural"],
  dependencies: ["three"],
  props: [
    { name: "seed", type: "string", description: "Identity. The same seed always gives the same body, colour and eyes (matches Agent Face)." },
    { name: "state", type: '"idle" | "working" | "thinking" | "waiting" | "blocked" | "done" | "paused"', default: '"idle"', description: "What it is doing; each state has its own motion." },
    { name: "size", type: "number", description: "Size in px. Without it the plush fills its parent." },
    { name: "palette", type: "string[]", default: "DEFAULT_PLUSH_PALETTE", description: "Fur colours the seed picks from." },
    { name: "color", type: "string", description: "Pin the fur colour instead of deriving it from the seed." },
    { name: "furLength", type: "number", default: "0.075", description: "Fur length relative to the body (0.075 shaggy, 0.03 velvet)." },
    { name: "followPointer", type: "boolean", default: "true", description: "Turns to look at the pointer in idle and done." },
    { name: "label", type: "string", description: "Accessible label. Defaults to seed and state." },
  ],
  controls: [
    {
      prop: "state",
      type: "select",
      default: "mixed",
      options: ["mixed", "idle", "working", "thinking", "waiting", "blocked", "done", "paused"],
    },
    { prop: "furLength", label: "fur length", type: "number", default: 0.075, min: 0, max: 0.16, step: 0.005 },
    { prop: "count", label: "plushes", type: "number", default: 8, min: 1, max: 8, step: 1 },
  ],
  usage: `<FurPlush seed={user.id} state="done" size={160} />`,
  origin: "Made as the 3D cast of a cosy virtual office, where every agent is a plush toy.",
  preview: { height: 520 },
};
