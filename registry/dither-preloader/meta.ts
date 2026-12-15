import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "dither-preloader",
  title: "Dither Preloader",
  description:
    "A 1-bit, Bayer-dithered loading screen in one WebGL shader: a huge counter and a rising gradient band, then a noisy front dissolves the paper while the cells step down from chunky to fine.",
  category: "Loaders",
  tags: ["preloader", "webgl", "shader", "dither", "1-bit", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires when the dissolve starts." },
    { name: "onDone", type: "() => void", description: "Fires once the last pixel is gone and the overlay has unmounted." },
    { name: "minDuration", type: "number", default: "1600", description: "Shortest load in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "label", type: "string", default: '"Loading"', description: "Caption text and screen-reader label." },
    { name: "ink", type: "string", default: '"#121214"', description: "Ink colour (the on pixels)." },
    { name: "paper", type: "string", default: '"#ececed"', description: "Paper colour (the off pixels)." },
    { name: "cell", type: "number", default: "7", description: "Dither cell size in CSS px while loading; steps down to 1 device px during the exit." },
    { name: "direction", type: '"up" | "down" | "radial"', default: '"up"', description: "Where the band grows from and the exit front sweeps to." },
    { name: "background", type: "string", description: "Overlay colour before the first WebGL frame and without WebGL. Defaults to paper." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content revealed underneath." },
  ],
  controls: [
    { prop: "ink", label: "Ink", type: "color", default: "#121214" },
    { prop: "paper", label: "Paper", type: "color", default: "#ececed" },
    { prop: "cell", label: "Cell (px)", type: "number", default: 7, min: 3, max: 16, step: 1 },
    { prop: "direction", label: "Direction", type: "select", default: "up", options: ["up", "down", "radial"] },
    { prop: "minDuration", label: "Min duration (ms)", type: "number", default: 1600, min: 600, max: 6000, step: 100 },
  ],
  usage: `<DitherPreloader fixed tasks={[document.fonts.ready, heroImage]} onReveal={startHero}>
  <App />
</DitherPreloader>`,
  origin: "Made as a print-inspired intro: the page loads like a 1-bit e-ink proof and dissolves pixel by pixel.",
  preview: { height: 560, theme: "light" },
};
