import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "grass-field",
  title: "Grass Field",
  description: "An instanced meadow of tens of thousands of wind-blown blades and flowers that part around the cursor.",
  category: "Backgrounds",
  tags: ["three.js", "instancing", "shader", "wind", "nature"],
  dependencies: ["three"],
  props: [
    { name: "baseColor", type: "string", default: '"#2d5a1c"', description: "Blade colour at the root." },
    { name: "tipColor", type: "string", default: '"#b4da64"', description: "Blade colour at the tip." },
    { name: "dryColor", type: "string", default: '"#e2c86c"', description: "Straw-like tips mixed into some blades." },
    { name: "groundColor", type: "string", default: '"#24501a"', description: "Soil showing between the blades." },
    { name: "hazeColor", type: "string", default: '"#d6d8a2"', description: "Distance fog. Match it to whatever is behind the field." },
    { name: "flowerColors", type: "string[]", default: '["#fffff8", "#ffdb4d", "#ffbdcc", "#fffff8"]', description: "Petal colours, picked at random." },
    { name: "flowerCenter", type: "string", default: '"#fac733"', description: "Flower centre colour." },
    { name: "density", type: "number", default: "1", description: "Blade count multiplier (1 = 42k blades on wide boxes, 16k on narrow ones)." },
    { name: "flowers", type: "number", default: "520", description: "Number of flowers (scaled down on narrow boxes)." },
    { name: "wind", type: "number", default: "1", description: "Wind strength multiplier." },
    { name: "windSpeed", type: "number", default: "1", description: "Wind speed multiplier." },
    { name: "partRadius", type: "number", default: "1.3", description: "Radius of the parted circle in world units." },
    { name: "cursor", type: '"auto" | "pointer" | "wander" | "off"', default: '"auto"', description: "Who parts the grass. auto: the pointer, and an invisible wanderer while the pointer is away." },
  ],
  controls: [
    { prop: "tipColor", label: "tip colour", type: "color", default: "#b4da64" },
    { prop: "baseColor", label: "root colour", type: "color", default: "#2d5a1c" },
    { prop: "wind", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "windSpeed", label: "wind speed", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "density", type: "number", default: 1, min: 0.2, max: 2, step: 0.05 },
    { prop: "flowers", type: "number", default: 520, min: 0, max: 2000, step: 10 },
  ],
  usage: `<div style={{ height: 420, background: "#d9d9d9" }}>
  <GrassField hazeColor="#d9d9d9" wind={1.2} />
</div>`,
  origin: "Made for the outdoor scene of a cosy virtual office.",
  preview: { height: 520 },
};
