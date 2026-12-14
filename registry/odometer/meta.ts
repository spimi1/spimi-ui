import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "odometer",
  title: "Odometer",
  description: "Per-digit 0-9 strips that roll into place from the right, compact numbers like 12.4k, plus a like button burst.",
  category: "Data",
  tags: ["counter", "number", "like", "micro-interaction", "zero deps"],
  dependencies: [],
  props: [
    { name: "value", type: "number", description: "Odometer: the number to show." },
    { name: "format", type: "(n: number) => string", default: "compact", description: "Odometer: number to text (9,870 / 12.4k by default). Digits roll, other characters are static." },
    { name: "duration", type: "number", default: "1100", description: "Odometer: roll duration of one digit in ms." },
    { name: "stagger", type: "number", default: "70", description: "Odometer: delay between neighbouring digits, right to left, in ms." },
    { name: "easing", type: "string", default: '"cubic-bezier(0.22, 1.3, 0.36, 1)"', description: "Odometer: CSS easing of the roll." },
    { name: "children", type: "ReactNode", description: "LikeBurst: the icon." },
    { name: "active", type: "boolean", description: "LikeBurst: on = elastic pop + sparks, off = a smaller pop. The first value does not animate." },
    { name: "sparks", type: "number", default: "12", description: "LikeBurst: number of sparks." },
    { name: "distance", type: "number", default: "30", description: "LikeBurst: how far sparks fly in px (plus up to 70% random)." },
    { name: "size", type: "number", default: "5", description: "LikeBurst: spark size in px." },
    { name: "color", type: "string", default: '"#ffffff"', description: "LikeBurst: spark colour." },
    { name: "blend", type: "mixBlendMode", default: '"difference"', description: "LikeBurst: blend mode of the sparks, so they read on any background." },
    { name: "ref", type: "Ref<{ burst() }>", description: "LikeBurst: imperative handle to fire a burst." },
  ],
  controls: [
    { prop: "duration", type: "number", label: "Roll (ms)", default: 1100, min: 200, max: 3000, step: 50 },
    { prop: "stagger", type: "number", label: "Stagger (ms)", default: 70, min: 0, max: 300, step: 5 },
    {
      prop: "easing",
      type: "select",
      label: "Easing",
      default: "cubic-bezier(0.22, 1.3, 0.36, 1)",
      options: [
        "cubic-bezier(0.22, 1.3, 0.36, 1)",
        "cubic-bezier(0.34, 1.8, 0.64, 1)",
        "cubic-bezier(0.16, 1, 0.3, 1)",
        "ease-in-out",
        "linear",
      ],
    },
    { prop: "sparks", type: "number", label: "Like sparks", default: 12, min: 0, max: 32, step: 1 },
  ],
  usage: `<Odometer value={likes} style={{ font: "700 32px/1 sans-serif" }} />

<button onClick={toggle}>
  <LikeBurst active={liked}><HeartIcon /></LikeBurst>
  <Odometer value={likes} />
</button>`,
  origin: "Made for the view and like counters of a dark single-page profile.",
  preview: { height: 460, theme: "dark" },
};
