import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "helix-gallery",
  title: "Helix Gallery",
  description:
    "Image cards climbing an endless spiral thread in 3D; they fly in on staggered spring paths, drift up the thread, and drag spins the helix sideways or runs the cards along it.",
  category: "3D",
  tags: ["three", "webgl", "gallery", "3d", "helix", "spiral", "instancing", "drag"],
  dependencies: ["three"],
  props: [
    { name: "images", type: "string[]", description: "Image URLs (need CORS headers on another origin); they repeat when there are more cards." },
    { name: "count", type: "number", default: "images.length", description: "Number of cards (up to 200)." },
    { name: "speed", type: "number", default: "1", description: "Idle climb speed (0 = still); paused for reduced motion." },
    { name: "cardSize", type: "number", default: "1", description: "Card size multiplier." },
    { name: "cardAspect", type: "number", default: "16 / 11", description: "Card width / height; images are cover-fitted." },
    { name: "cardRadius", type: "number", default: "0.07", description: "Corner radius as a share of the card height." },
    { name: "stagger", type: "number", default: "0.6", description: "Spread of the intro fly-in start times across the cards, in seconds." },
    { name: "onSelect", type: "(index: number, src: string) => void", description: "Called when a card is clicked." },
    { name: "label", type: "string", description: "Accessible description." },
  ],
  controls: [
    { prop: "count", label: "Cards", type: "number", default: 24, min: 6, max: 60, step: 1 },
    { prop: "speed", label: "Climb", type: "number", default: 1, min: 0, max: 4, step: 0.1 },
    { prop: "cardSize", label: "Card size", type: "number", default: 1, min: 0.6, max: 1.6, step: 0.05 },
    { prop: "cardRadius", label: "Corner radius", type: "number", default: 0.07, min: 0, max: 0.3, step: 0.01 },
    { prop: "stagger", type: "number", default: 0.6, min: 0, max: 1.5, step: 0.05, remount: true },
  ],
  usage: `<HelixGallery
  images={covers}
  speed={0.8}
  onSelect={(i) => open(i)}
  style={{ height: 560 }}
/>`,
  origin: "Split out of Orbit Gallery's helix layout, for a portfolio index that only needs the spiral view.",
  credit: "Inspired by the ring / spiral layout toggles seen on award-winning portfolio sites.",
  preview: { height: 560, theme: "light" },
};
