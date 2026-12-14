import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "liquid-tank-slider",
  title: "Liquid Tank Slider",
  description:
    "A vertical slider shaped as a glass tank: the liquid follows a spring, sloshes and tilts with drag speed, and splashes off the top and bottom.",
  category: "Inputs",
  tags: ["slider", "spring", "svg", "a11y", "zero deps"],
  dependencies: [],
  props: [
    { name: "value", type: "number", description: "Controlled value." },
    { name: "defaultValue", type: "number", description: "Starting value when uncontrolled (defaults to min)." },
    { name: "onChange", type: "(value: number) => void", description: "Called while dragging and on keyboard input." },
    { name: "min", type: "number", default: "0", description: "Smallest value." },
    { name: "max", type: "number", default: "100", description: "Largest value." },
    { name: "step", type: "number", default: "1", description: "Keyboard step; Shift and PageUp/PageDown move 10 steps." },
    { name: "curve", type: "number", default: "1", description: "Level curve: 1 linear, 2 finer control at the low end." },
    { name: "unit", type: "string", default: '""', description: "Unit appended to the accessible value text." },
    { name: "label", type: "string", default: '"Amount"', description: "Accessible name." },
    { name: "width", type: "number", default: "132", description: "Tank width in px." },
    { name: "height", type: "number", default: "420", description: "Tank height in px." },
    { name: "disabled", type: "boolean", default: "false", description: "Disable input." },
    { name: "viscosity", type: "number", default: "0.18", description: "0 watery and bouncy, 1 thick and calm." },
    { name: "tilt", type: "number", default: "0.55", description: "How much drag speed tilts the surface." },
    { name: "splash", type: "number", default: "0.42", description: "Bounce off the top and bottom, 0–1." },
    { name: "ticks", type: "number[]", default: "[]", description: "Values to mark on the scale." },
    { name: "color", type: "string", default: '"#ff6a1f"', description: "Liquid colour." },
  ],
  controls: [
    { prop: "color", type: "color", label: "Liquid", default: "#ff6a1f" },
    { prop: "viscosity", type: "number", label: "Viscosity", default: 0.18, min: 0, max: 1, step: 0.01 },
    { prop: "tilt", type: "number", label: "Tilt", default: 0.55, min: 0, max: 1.5, step: 0.05 },
    { prop: "splash", type: "number", label: "Splash", default: 0.42, min: 0, max: 0.9, step: 0.01 },
  ],
  usage: `const [amount, setAmount] = useState(250);

<LiquidTankSlider value={amount} onChange={setAmount} min={50} max={5000} curve={2} step={50} unit="ml" ticks={[50, 1000, 2500, 5000]} />`,
  origin: "Made as the amount picker of an online shop, where choosing a quantity meant filling a tank.",
  preview: { height: 540 },
};
