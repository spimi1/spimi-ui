import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "portal-preloader",
  title: "Portal Preloader",
  description:
    "A giant heavy counter rolls from 000 to 100, then the camera dives through the hole of the last zero, which is a real window onto the page underneath.",
  category: "Loaders",
  tags: ["preloader", "counter", "svg mask", "zoom", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires when the hole opens onto the content." },
    { name: "onDone", type: "() => void", description: "Fires once the overlay has unmounted and the content has settled." },
    { name: "minDuration", type: "number", default: "1800", description: "Shortest count in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "label", type: "string", default: '"Loading"', description: "Small caption and screen-reader label." },
    { name: "ink", type: "string", default: '"#0e0e10"', description: "Counter colour." },
    { name: "background", type: "string", default: '"#ececed"', description: "Overlay background until the reveal." },
    { name: "zoom", type: "boolean", default: "true", description: "Dive through the last zero; false lifts the overlay with a simple wipe." },
    { name: "digits", type: "number", default: "3", description: "Digit columns, 2–5. Counts to 1 followed by zeros (3 → 100, 4 → 1000)." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content revealed underneath (wrapped in a div that takes the landing settle)." },
  ],
  controls: [
    { prop: "ink", label: "Ink", type: "color", default: "#0e0e10" },
    { prop: "background", label: "Background", type: "color", default: "#ececed" },
    { prop: "zoom", label: "Dive through the zero", type: "boolean", default: true },
    { prop: "digits", label: "Digits", type: "number", default: 3, min: 2, max: 5, step: 1, remount: true },
    { prop: "minDuration", label: "Min duration (ms)", type: "number", default: 1800, min: 600, max: 6000, step: 100 },
  ],
  usage: `<PortalPreloader fixed tasks={[document.fonts.ready, heroImage]} onReveal={startHero}>
  <App />
</PortalPreloader>`,
  origin: "Made as a studio intro: the load counter becomes the doorway into the site.",
  preview: { height: 560, theme: "light" },
};
