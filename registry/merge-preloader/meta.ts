import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "merge-preloader",
  title: "Merge Preloader",
  description:
    "Liquid-metal droplets orbit and fuse into one mercury blob as the page loads, then the drop floods the frame and opens into a ring that runs off the edges.",
  category: "Loaders",
  tags: ["preloader", "webgl", "metaballs", "sdf", "liquid metal", "spring", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires when the hole starts to open." },
    { name: "onDone", type: "() => void", description: "Fires once the ring is gone and the overlay has unmounted." },
    { name: "minDuration", type: "number", default: "1600", description: "Shortest load in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "label", type: "string", default: '"Loading"', description: "Text next to the counter and screen-reader label." },
    { name: "droplets", type: "number", default: "6", description: "Number of orbiting droplets, 3–8." },
    { name: "tint", type: "string", default: '"#d6d6d6"', description: "Metal tint multiplied into the reflections." },
    { name: "viscosity", type: "number", default: "0.5", description: "How gooey the merge is, 0–1: longer bridges and slower droplets when higher." },
    { name: "background", type: "string", default: '"#0b0b0c"', description: "Overlay background until the hole opens." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content revealed underneath." },
  ],
  controls: [
    { prop: "droplets", label: "Droplets", type: "number", default: 6, min: 3, max: 8, step: 1 },
    { prop: "viscosity", label: "Viscosity", type: "number", default: 0.5, min: 0, max: 1, step: 0.05 },
    { prop: "tint", label: "Metal tint", type: "color", default: "#d6d6d6" },
    { prop: "background", label: "Background", type: "color", default: "#0b0b0c" },
    { prop: "minDuration", label: "Min duration (ms)", type: "number", default: 1600, min: 600, max: 6000, step: 100 },
  ],
  usage: `<MergePreloader fixed tasks={[document.fonts.ready, heroImage]} onReveal={startHero}>
  <App />
</MergePreloader>`,
  origin: "Made as a site intro: a chrome-metal metaball study where the loader itself becomes the page transition.",
  preview: { height: 560, theme: "dark" },
};
