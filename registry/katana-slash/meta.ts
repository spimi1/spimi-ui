import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "katana-slash",
  title: "Katana Slash",
  description: "Click or drag to cut the stage: a blade of light draws across, the content splits along it and springs back while motes scatter.",
  category: "Interaction",
  tags: ["click", "drag", "clip-path", "canvas", "web audio", "zero deps"],
  dependencies: [],
  props: [
    { name: "children", type: "ReactNode", description: "What gets cut. It is rendered twice (the second copy is inert), so keep it presentational." },
    { name: "sound", type: "boolean", default: "false", description: "Play a synthesized metallic shing on every cut (after the first user gesture)." },
    { name: "volume", type: "number", default: "0.22", description: "Sound volume, 0-1." },
    { name: "shift", type: "number", default: "64", description: "How far in px the cut half slides along the blade." },
    { name: "particles", type: "number", default: "70", description: "Ambient motes thrown away from the blade. 0 disables them." },
    { name: "particleColor", type: "string", default: '"#ffffff"', description: "Colour of the motes and sparks." },
    { name: "lineColor", type: "string", default: '"#ffffff"', description: "Colour of the blade and its glow." },
    { name: "autoSlash", type: "number", default: "0", description: "Cut automatically after this many ms without interaction. 0 = off." },
    { name: "disabled", type: "boolean", default: "false", description: "Ignore pointer input; auto and imperative cuts still work." },
    { name: "ref", type: "Ref<{ slash(x?, y?, angle?) }>", description: "Imperative handle to cut through a point from code." },
  ],
  controls: [
    { prop: "autoSlash", label: "Auto cut (ms)", type: "number", default: 1500, min: 0, max: 6000, step: 100 },
    { prop: "shift", label: "Shift", type: "number", default: 64, min: 0, max: 220, step: 2 },
    { prop: "particles", label: "Motes", type: "number", default: 70, min: 0, max: 240, step: 10 },
    { prop: "lineColor", label: "Blade", type: "color", default: "#ffffff" },
    { prop: "particleColor", label: "Motes colour", type: "color", default: "#ffffff" },
  ],
  usage: `<KatanaSlash sound style={{ height: 480, background: "#111" }}>
  <YourArtwork />
</KatanaSlash>`,
  origin: "Made for a dark single-page profile where clicking the background slices the scene.",
  preview: { height: 560, theme: "dark" },
};
