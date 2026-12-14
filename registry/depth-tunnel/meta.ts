import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "depth-tunnel",
  title: "Depth Tunnel",
  description:
    "A gallery hung along a corridor in space: scrolling flies the camera past glass-plated frames, and speed stretches them into streaks toward the vanishing point.",
  category: "Interaction",
  tags: ["webgl", "scroll", "gallery", "carousel", "glass", "3d"],
  dependencies: ["three"],
  props: [
    { name: "images", type: "string[]", description: "Image URLs (need CORS headers on another origin); each is cover-fitted into a frame." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container to read progress from. Defaults to the window." },
    { name: "progress", type: "number", description: "0-1 override for the scroll progress." },
    { name: "spacing", type: "number", default: "1.7", description: "Distance between consecutive frames, in frame heights." },
    { name: "spread", type: "number", default: "1.9", description: "Half width of the corridor, in frame heights." },
    { name: "fog", type: "number", default: "0.45", description: "Fog density, 0 (clear to the far end) to 1 (only the nearest frames)." },
    { name: "speed", type: "number", default: "0.35", description: "Idle autoplay in frames per second, starting 1.5 s after the last input; 0 turns it off." },
    { name: "surge", type: "number", default: "0", description: "Seconds between short forward surges during idle autoplay; 0 turns them off." },
    { name: "stretch", type: "number", default: "1", description: "Strength of the speed effects (stretch, radial streak, colour split)." },
    { name: "loop", type: "boolean", default: "true", description: "Repeat the images forever; false stops at the first and last frame." },
    { name: "background", type: "string", default: '"#111113"', description: "Background and fog colour." },
    { name: "glass", type: "boolean", default: "true", description: "Glass plates (bevel, refraction, glints) instead of flat prints." },
    { name: "aspect", type: "number", default: "16 / 11", description: "Frame width / height." },
    { name: "interactive", type: "boolean", default: "true", description: "Drag, wheel and arrow keys move through the corridor." },
    { name: "onActiveChange", type: "(index: number) => void", description: "Called with the image index of the frame at the focus point." },
    { name: "label", type: "string", description: "Accessible description." },
  ],
  controls: [
    { prop: "speed", label: "Autoplay", type: "number", default: 0.35, min: 0, max: 2, step: 0.05 },
    { prop: "stretch", label: "Speed effects", type: "number", default: 1, min: 0, max: 2, step: 0.05 },
    { prop: "fog", type: "number", default: 0.45, min: 0, max: 1, step: 0.05 },
    { prop: "spread", label: "Corridor width", type: "number", default: 1.9, min: 1.2, max: 3.2, step: 0.05 },
    { prop: "glass", type: "boolean", default: true },
    { prop: "background", type: "color", default: "#111113" },
  ],
  usage: `const scroller = useRef<HTMLDivElement>(null);

<div ref={scroller} style={{ height: "100vh", overflowY: "auto" }}>
  <div style={{ height: "800vh" }}>
    <DepthTunnel images={shots} root={scroller} style={{ position: "sticky", top: 0, height: "100vh" }} />
  </div>
</div>`,
  origin: "Made as a scroll gallery where a portfolio is an exhibition you fly through.",
  preview: { height: 560, theme: "dark" },
};
