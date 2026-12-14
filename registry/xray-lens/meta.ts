import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "xray-lens",
  title: "X-ray Lens",
  description: "A spring-driven scanner lens that follows the pointer and reveals a hidden layer (by default a generated memory dump) through a soft circular window.",
  category: "Cursor",
  tags: ["pointer", "spring", "mask", "reveal", "zero deps"],
  dependencies: [],
  props: [
    { name: "children", type: "ReactNode", description: "Top layer, always visible." },
    { name: "reveal", type: "ReactNode", default: "<MemoryDump />", description: "Hidden layer shown inside the lens (give it a background to replace the top layer)." },
    { name: "size", type: "number", default: "170", description: "Lens radius in px." },
    { name: "feather", type: "number", default: "0.55", description: "Share of the radius that fades out at the edge (0 = hard edge)." },
    { name: "stiffness", type: "number", default: "140", description: "Spring stiffness; always critically damped, never overshoots." },
    { name: "ringColor", type: "string", default: '"rgba(236,236,240,0.4)"', description: "Ring, crosshair and readout colour." },
    { name: "label", type: "boolean", default: "true", description: "Hex address readout under the ring." },
    { name: "drift", type: "boolean", default: "true", description: "Drift on its own when no pointer is over it (touch, idle)." },
    { name: "MemoryDump.words / hot", type: "string[]", description: "Words between the bytes, and the ones that glow." },
    { name: "MemoryDump.color / glow / background", type: "string", default: '"#d8d8dc" / "#fff" / "#060606"', description: "Dump colours." },
    { name: "MemoryDump.rows / seed", type: "number", default: "70 / 7", description: "Size and deterministic seed of the generated dump." },
  ],
  controls: [
    { prop: "size", label: "Radius", type: "number", default: 150, min: 60, max: 260, step: 5 },
    { prop: "feather", label: "Edge softness", type: "number", default: 0.35, min: 0, max: 1, step: 0.05 },
    { prop: "stiffness", type: "number", default: 140, min: 20, max: 400, step: 10 },
    { prop: "label", label: "Address readout", type: "boolean", default: true },
    { prop: "drift", label: "Idle drift", type: "boolean", default: true },
  ],
  usage: `<XrayLens reveal={<MemoryDump hot={["launch", "soon"]} />} style={{ height: 600 }}>
  <Hero />
</XrayLens>`,
  origin: "Made for the hero of a dark, forensic-looking product landing.",
  preview: { height: 520 },
};
