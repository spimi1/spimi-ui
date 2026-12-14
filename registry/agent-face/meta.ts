import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "agent-face",
  title: "Agent Face",
  description: "Deterministic avatars from a seed (body × colour × eyes) whose motion shows their state, with eyes that follow the pointer.",
  category: "Characters",
  tags: ["avatar", "svg", "identicon", "status"],
  dependencies: ["motion"],
  props: [
    { name: "seed", type: "string", description: "Identity. The same seed always gives the same face." },
    { name: "state", type: '"idle" | "working" | "thinking" | "waiting" | "blocked" | "done" | "paused"', default: '"idle"', description: "What the face is doing; each state has its own motion and eyes." },
    { name: "size", type: "number", default: "64", description: "Rendered size in px." },
    { name: "palette", type: "[light, base, shade][]", default: "DEFAULT_FACE_PALETTE", description: "Gradient stops the seed picks the colour from." },
    { name: "color", type: "[light, base, shade]", description: "Pin the colour instead of deriving it from the seed." },
    { name: "eyes", type: '"cut" | "solid"', default: '"cut"', description: "Cut the eyes out of the body (background shows through) or paint them on top." },
    { name: "eyeColor", type: "string", default: '"#0b0b0c"', description: 'Eye colour when eyes="solid".' },
    { name: "followPointer", type: "boolean", default: "true", description: "Eyes track the pointer in idle and done." },
    { name: "wander", type: "boolean", default: "true", description: "When the pointer rests, the idle gaze glances around on its own." },
    { name: "knit", type: "boolean", default: "false", description: "Knitted texture with a fuzzy edge." },
    { name: "label", type: "string", description: "Accessible label. Defaults to seed and state." },
  ],
  controls: [
    {
      prop: "state",
      type: "select",
      default: "mixed",
      options: ["mixed", "idle", "working", "thinking", "waiting", "blocked", "done", "paused"],
    },
    { prop: "eyes", type: "select", default: "cut", options: ["cut", "solid"] },
    { prop: "eyeColor", label: "eye colour (solid)", type: "color", default: "#0b0b0c" },
    { prop: "knit", type: "boolean", default: false },
  ],
  usage: `<AgentFace seed={user.id} state="thinking" size={48} />`,
  origin: "Made as the avatar engine for a product where every AI agent needed a face and a visible status.",
  preview: { height: 520 },
};
