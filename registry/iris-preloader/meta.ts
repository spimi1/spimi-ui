import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "iris-preloader",
  title: "Iris Preloader",
  description:
    "A camera iris of curved metal blades opens from a pinhole with load progress, showing the real page through the aperture, then springs open with a twist and slides out of frame.",
  category: "Loaders",
  tags: ["preloader", "canvas", "aperture", "spring", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires when the iris snaps open." },
    { name: "onDone", type: "() => void", description: "Fires once the blades are gone and the overlay has unmounted." },
    { name: "minDuration", type: "number", default: "1600", description: "Shortest load in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "label", type: "string", default: '"Loading"', description: "Text engraved above the aperture and read to screen readers." },
    { name: "blades", type: "number", default: "9", description: "Number of blades (5–16)." },
    { name: "metal", type: "string", default: '"#55555b"', description: "Blade metal colour; highlights and shadows are derived from it." },
    { name: "rim", type: "string", default: '"#f2f2f4"', description: "Edge highlight, tick ring and readout colour." },
    { name: "rotation", type: "number", default: "50", description: "How far the whole iris twists as it snaps open, in degrees." },
    { name: "background", type: "string", default: '"#0b0b0c"', description: "Tone the blades fall off into towards the frame edges." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content revealed through the aperture." },
  ],
  controls: [
    { prop: "blades", label: "Blades", type: "number", default: 9, min: 5, max: 16, step: 1 },
    { prop: "metal", label: "Metal", type: "color", default: "#55555b" },
    { prop: "rim", label: "Rim", type: "color", default: "#f2f2f4" },
    { prop: "rotation", label: "Twist (deg)", type: "number", default: 50, min: 0, max: 180, step: 5 },
    { prop: "label", label: "Label", type: "text", default: "Loading", maxLength: 24 },
  ],
  usage: `<IrisPreloader fixed tasks={[document.fonts.ready, heroImage]} onReveal={startHero}>
  <App />
</IrisPreloader>`,
  origin: "Made as a site intro: the page loads behind a lens that opens as it gets ready.",
  preview: { height: 560, theme: "dark" },
};
