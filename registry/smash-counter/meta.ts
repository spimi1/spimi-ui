import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "smash-counter",
  title: "Smash Counter",
  description:
    "A zero-padded counter whose digits get hit when something lands on it: the outer ones fly off in arcs, the middle one is flattened.",
  category: "Loaders",
  tags: ["counter", "preloader", "physics", "motion"],
  dependencies: ["motion"],
  props: [
    { name: "value", type: "number | MotionValue<number>", description: "The number to show; a MotionValue updates without re-rendering." },
    { name: "digits", type: "number", default: "3", description: "Number of digits, zero-padded." },
    { name: "smash", type: "boolean | number", default: "false", description: "The hit: a boolean holds the smashed state; a number smashes each time it goes up." },
    { name: "recoverAfter", type: "number", default: "1400", description: "ms before the digits come back after a numeric smash." },
    { name: "label", type: "ReactNode", description: "Small caption above the digits, hidden during a hit." },
    { name: "size", type: "number | string", default: '"clamp(72px, 16vw, 220px)"', description: "Font size of the digits." },
    { name: "color", type: "string", default: '"currentColor"', description: "Digit colour." },
    { name: "labelColor", type: "string", description: "Caption colour (defaults to color)." },
    { name: "fontFamily", type: "string", default: '"inherit"', description: "Digit font family." },
    { name: "fontWeight", type: "number", default: "800", description: "Digit font weight." },
    { name: "force", type: "number", default: "1", description: "Throw distance multiplier for the flying digits." },
  ],
  controls: [
    { prop: "digits", type: "number", label: "Digits", default: 3, min: 2, max: 5, step: 1 },
    { prop: "force", type: "number", label: "Force", default: 1, min: 0.3, max: 2.5, step: 0.05 },
    { prop: "color", type: "color", label: "Colour", default: "#111111" },
    { prop: "fontWeight", type: "number", label: "Weight", default: 800, min: 300, max: 800, step: 100 },
  ],
  usage: `const [hits, setHits] = useState(0);

<SmashCounter value={progress * 100} smash={hits} label="Loading" />
// when your object lands: setHits((h) => h + 1)`,
  origin: "Made for an intro where a falling piece of furniture lands on the loading counter and knocks it apart.",
  preview: { height: 520 },
};
