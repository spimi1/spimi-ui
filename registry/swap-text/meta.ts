import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "swap-text",
  title: "Swap Text",
  description: "Animated text replacement: short strings roll in letter by letter, long ones crossfade, and the box can hold its size so nothing jumps.",
  category: "Text",
  tags: ["text", "i18n", "roll", "stagger"],
  dependencies: ["motion"],
  props: [
    { name: "text", type: "string", description: "The text to show; changing it animates the swap." },
    { name: "mode", type: '"roll" | "fade" | "auto"', default: '"auto"', description: "Per-character roll, crossfade, or pick by length." },
    { name: "rollThreshold", type: "number", default: "28", description: "In auto mode, texts up to this many characters roll." },
    { name: "staggerDelay", type: "number", default: "18", description: "Milliseconds between characters in the roll." },
    { name: "duration", type: "number", default: "320", description: "Duration of the incoming animation in ms." },
    { name: "reserveSpace", type: "boolean", default: "true", description: "Keep the widest size seen so far, so the layout around it never jumps." },
  ],
  controls: [
    { prop: "words", label: "Words (comma-separated)", type: "text", default: "Hello, Hola, Bonjour, Hallo, Ciao, Hej, Olá, Cześć", maxLength: 160 },
    { prop: "mode", label: "Mode", type: "select", default: "auto", options: ["auto", "roll", "fade"] },
    { prop: "staggerDelay", label: "Stagger (ms)", type: "number", default: 18, min: 0, max: 90, step: 1 },
    { prop: "duration", label: "Duration (ms)", type: "number", default: 320, min: 100, max: 1200, step: 10 },
  ],
  usage: `<button>
  <SwapText text={lang === "en" ? "Sign in" : "Anmelden"} />
</button>`,
  origin: "Made for a language switch that should feel like the page translating itself in place.",
  preview: { height: 440 },
};
