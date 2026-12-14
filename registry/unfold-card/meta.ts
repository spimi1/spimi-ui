import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "unfold-card",
  title: "Unfold Card",
  description:
    "Cards show a centre crop; opening one scales it out of its slot while the clip opens until the whole image shows, and closing flies it back.",
  category: "Interaction",
  tags: ["gallery", "lightbox", "clip-path", "spring", "motion"],
  dependencies: ["motion"],
  props: [
    { name: "items", type: "{ src, alt?, title?, meta?, ratio? }[]", description: "Images; ratio (width / height) is read from the image when left out." },
    { name: "open", type: "number | null", description: "Controlled open index (null = closed)." },
    { name: "defaultOpen", type: "number | null", default: "null", description: "Starting open index when uncontrolled." },
    { name: "onOpenChange", type: "(index: number | null) => void", description: "Called when a card asks to open or the view asks to close." },
    { name: "cardAspect", type: "number", default: "0.75", description: "Card width / height (the crop)." },
    { name: "cardWidth", type: "string", default: '"clamp(110px, 17%, 230px)"', description: "Card width (any CSS length)." },
    { name: "gap", type: "number", default: "16", description: "Space between cards in px." },
    { name: "radius", type: "number", default: "10", description: "Corner radius in px." },
    { name: "fixed", type: "boolean", default: "false", description: "Open over the whole window instead of the component's box." },
    { name: "backdrop", type: "string", default: '"rgba(20, 20, 22, 0.72)"', description: "Backdrop behind the open picture." },
    { name: "color", type: "string", default: '"#f4f4f5"', description: "Caption bar text colour." },
    { name: "closeLabel", type: "string", default: '"Close"', description: "Label of the close button." },
    { name: "manageFocus", type: "boolean", default: "true", description: "Focus the close button on open and the card on close." },
  ],
  controls: [
    { prop: "cardAspect", label: "Card aspect", type: "number", default: 0.75, min: 0.4, max: 1.4, step: 0.05 },
    { prop: "radius", label: "Radius", type: "number", default: 10, min: 0, max: 40, step: 1 },
    { prop: "gap", label: "Gap", type: "number", default: 16, min: 0, max: 48, step: 1 },
    { prop: "closeLabel", label: "Close label", type: "text", default: "Close", maxLength: 16 },
  ],
  usage: `<UnfoldCard
  fixed
  items={[{ src: "/work/one.jpg", title: "Project one", meta: "Website" }]}
/>`,
  origin: "Made for a portfolio's work section, where each card is a crop of a full-page screenshot.",
  preview: { height: 520 },
};
