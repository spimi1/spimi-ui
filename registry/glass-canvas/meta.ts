import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "glass-canvas",
  title: "Glass Canvas",
  description:
    "An endless, staggered canvas of image cards you throw around in any direction, seen through a thick liquid-glass lens that follows the pointer with refraction, dispersion and a liquid drop on press.",
  category: "Interaction",
  tags: ["webgl2", "glsl", "gallery", "infinite canvas", "liquid glass", "refraction", "drag", "zero deps"],
  dependencies: [],
  props: [
    { name: "images", type: "string[]", description: "Image URLs (need CORS headers on another origin); they repeat across the endless grid, up to 64 are used." },
    { name: "columns", type: "number", default: "3.6", description: "Roughly how many cards fit across the box." },
    { name: "gap", type: "number", default: "16", description: "Space between cards in px (kept below 8% of a card in small boxes)." },
    { name: "cardRadius", type: "number", default: "14", description: "Card corner radius in px (kept below 8% of a card in small boxes)." },
    { name: "cardAspect", type: "number", default: "16 / 11", description: "Card width / height; images are cover-fitted whatever their aspect." },
    { name: "lens", type: "boolean", default: "true", description: "Show the glass lens (it shrinks away and grows back with a spring)." },
    { name: "lensSize", type: "number", default: "0.4", description: "Lens diameter as a share of the box's shorter side." },
    { name: "magnify", type: "number", default: "1.32", description: "Magnification in the middle of the lens." },
    { name: "refraction", type: "number", default: "1", description: "How strongly the bevel pulls in what lies beyond the rim, 0–1.5." },
    { name: "dispersion", type: "number", default: "0.18", description: "Colour split between the red, green and blue refraction, 0–0.5." },
    { name: "tint", type: "string", default: '"#ffffff"', description: "Glass tint (any CSS colour); white is clear glass." },
    { name: "bulge", type: "number", default: "1", description: "Velocity distortion: how much the canvas bulges and the cards shrink while it moves fast, 0–2." },
    { name: "background", type: "string", default: '"#d9d9d9"', description: "Background between the cards." },
    { name: "cardColor", type: "string", default: '"#cacacc"', description: "Card surface shown until its image has loaded." },
    { name: "drift", type: "boolean", default: "true", description: "Slow autonomous pan when nobody interacts; off for reduced motion." },
    { name: "onSelect", type: "(index: number) => void", description: "Called with the image index when a card is clicked without dragging, or with the centre card on Enter." },
    { name: "label", type: "string", description: "Accessible label of the region." },
  ],
  controls: [
    { prop: "lensSize", label: "Lens size", type: "number", default: 0.4, min: 0.15, max: 0.8, step: 0.01 },
    { prop: "magnify", type: "number", default: 1.32, min: 1, max: 2, step: 0.02 },
    { prop: "dispersion", type: "number", default: 0.18, min: 0, max: 0.5, step: 0.01 },
    { prop: "bulge", label: "Velocity bulge", type: "number", default: 1, min: 0, max: 2, step: 0.05 },
    { prop: "lens", type: "boolean", default: true },
    { prop: "columns", type: "number", default: 3.6, min: 1.5, max: 8, step: 0.1 },
  ],
  usage: `<GlassCanvas
  images={covers}
  onSelect={(i) => open(covers[i])}
  style={{ height: "100vh" }}
/>`,
  origin: "Made as a portfolio index: an endless wall of project covers you can throw around and inspect under glass.",
  preview: { height: 560, theme: "light" },
};
