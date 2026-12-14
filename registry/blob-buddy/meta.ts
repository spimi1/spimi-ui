import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "blob-buddy",
  title: "Blob Buddy",
  description: "A glossy three.js liquid blob that wobbles, reaches toward the cursor, sloshes as it moves, blinks, squints when petted and can be tapped or flung.",
  category: "Characters",
  tags: ["three.js", "mascot", "squash and stretch", "physical material"],
  dependencies: ["three"],
  props: [
    { name: "color", type: "string", default: '"#f4f4f5"', description: "Body colour." },
    { name: "roughness", type: "number", default: "0.22", description: "Surface roughness under the clearcoat." },
    { name: "metalness", type: "number", default: "0", description: "Metalness of the body." },
    { name: "clearcoat", type: "number", default: "1", description: "Clearcoat strength (the wet gloss)." },
    { name: "sheenColor", type: "string | null", default: '"#fff6ec"', description: "Soft sheen on the edges; null for none." },
    { name: "eyes", type: "boolean", default: "true", description: "Draw the eyes." },
    { name: "eyeColor", type: "string", default: '"#070708"', description: "Eye colour." },
    { name: "size", type: "number", default: "0.56", description: "Body diameter as a share of the box's smaller side." },
    { name: "follow", type: "number", default: "0.14", description: "How far it drifts toward the pointer, as a share of the box." },
    { name: "draggable", type: "boolean", default: "true", description: "Can be grabbed and flung." },
    { name: "shadowColor", type: "string | null", default: '"rgba(20,20,24,.32)"', description: "Soft contact shadow; null for none." },
  ],
  controls: [
    { prop: "color", type: "color", default: "#f4f4f5" },
    { prop: "eyeColor", label: "eye colour", type: "color", default: "#070708" },
    { prop: "roughness", type: "number", default: 0.22, min: 0, max: 1, step: 0.01 },
    { prop: "metalness", type: "number", default: 0, min: 0, max: 1, step: 0.01 },
    { prop: "size", type: "number", default: 0.56, min: 0.2, max: 0.9, step: 0.01 },
    { prop: "eyes", type: "boolean", default: true },
  ],
  usage: `<div style={{ width: 360, height: 360 }}>
  <BlobBuddy color="#ff7a6b" />
</div>`,
  origin: "Made as a living mascot for a friendly product landing; here without the brand's face.",
  preview: { height: 520 },
};
