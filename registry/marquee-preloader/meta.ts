import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "marquee-preloader",
  title: "Marquee Preloader",
  description:
    "A design-tool cursor drags a selection box sized by real load progress, then the selection fills, springs to full size and lifts like a curtain.",
  category: "Loaders",
  tags: ["preloader", "cursor", "spring", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires when the curtain starts to lift." },
    { name: "onDone", type: "() => void", description: "Fires once the curtain is gone and the overlay has unmounted." },
    { name: "minDuration", type: "number", default: "1300", description: "Shortest drag in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "label", type: "string", default: '"Loading"', description: "Chip text and screen-reader label." },
    { name: "accent", type: "string", default: '"#1539ff"', description: "Selection, guides and fill colour." },
    { name: "background", type: "string", default: '"#f4f4f0"', description: "Overlay background until the curtain lifts." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content revealed underneath." },
  ],
  controls: [
    { prop: "accent", label: "Accent", type: "color", default: "#1539ff" },
    { prop: "background", label: "Background", type: "color", default: "#f4f4f0" },
    { prop: "label", label: "Label", type: "text", default: "Loading", maxLength: 24 },
    { prop: "minDuration", label: "Min duration (ms)", type: "number", default: 1300, min: 500, max: 6000, step: 100 },
  ],
  usage: `<MarqueePreloader fixed tasks={[document.fonts.ready, heroImage]} onReveal={startHero}>
  <App />
</MarqueePreloader>`,
  origin: "Made as the intro of a designer's portfolio: the page loads as if it were being selected in a design tool.",
  preview: { height: 560 },
};
