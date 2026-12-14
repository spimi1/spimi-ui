import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "seamless-loop",
  title: "Seamless Loop",
  description: "Loops any video without a visible jump: two players half a loop apart, the top one fading out around its seam.",
  category: "Backgrounds",
  tags: ["video", "loop", "hero", "zero deps"],
  dependencies: [],
  props: [
    { name: "src", type: "string", description: "Video URL (played muted, autoplay)." },
    { name: "poster", type: "string", description: "First frame as an image, shown until the video plays." },
    { name: "fade", type: "number", default: "0.55", description: "Seconds the top layer fades around its seam; shorter shows the cut again; 0 is a plain loop." },
    { name: "rate", type: "number", default: "1", description: "Playback rate; below 1 the footage flows lazier." },
    { name: "fit", type: "CSSProperties['objectFit']", default: '"cover"', description: "object-fit of both players." },
    { name: "children", type: "ReactNode", description: "Content layered over the video." },
  ],
  controls: [
    { prop: "fade", label: "seam fade (s)", type: "number", default: 0.7, min: 0, max: 2, step: 0.05 },
    { prop: "rate", type: "number", default: 0.85, min: 0.25, max: 2, step: 0.05 },
    { prop: "fit", type: "select", default: "cover", options: ["cover", "contain"] },
  ],
  usage: `<div style={{ height: 480 }}>
  <SeamlessLoop src="/liquid.mp4" poster="/liquid.jpg" />
</div>`,
  origin: "Made for a full-bleed liquid video band on a store landing page.",
  credit: "Demo clip: CC0 flower.mp4 from MDN's interactive examples.",
  preview: { height: 480, theme: "dark" },
};
