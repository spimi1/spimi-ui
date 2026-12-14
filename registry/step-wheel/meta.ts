import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "step-wheel",
  title: "Step Wheel",
  description: "Step labels on a CSS 3D drum that turns on a spring, so every change shows its direction.",
  category: "Navigation",
  tags: ["3d", "stepper", "wizard", "spring"],
  dependencies: ["motion"],
  props: [
    { name: "steps", type: "ReactNode[]", description: "Labels, one per step." },
    { name: "index", type: "number", description: "Current step (controlled)." },
    { name: "itemHeight", type: "number", default: "20", description: "Height of one label row in px." },
    { name: "rows", type: "number", default: "1", description: "Visible rows; 3 shows a neighbour above and below." },
    { name: "angle", type: "number", default: "46", description: "Degrees between neighbouring steps on the drum." },
    { name: "radius", type: "number", default: "itemHeight * 1.3", description: "Drum radius in px." },
    { name: "perspective", type: "number", default: "itemHeight * 12", description: "CSS perspective in px." },
    { name: "dim", type: "number", default: "0.35", description: "Opacity of the non-current steps." },
    { name: "spring", type: "{ bounce?: number; duration?: number }", default: "{ bounce: 0.18, duration: 0.55 }", description: "Drum spring." },
    { name: "announce", type: "(index, total) => string", description: "Prefix for the screen-reader live region." },
  ],
  controls: [
    { prop: "rows", label: "Visible rows", type: "number", default: 3, min: 1, max: 5, step: 2 },
    { prop: "angle", label: "Step angle", type: "number", default: 46, min: 15, max: 90, step: 1 },
    { prop: "dim", label: "Neighbour opacity", type: "number", default: 0.35, min: 0, max: 1, step: 0.05 },
    { prop: "bounce", label: "Spring bounce", type: "number", default: 0.18, min: 0, max: 0.6, step: 0.02 },
  ],
  usage: `const [step, setStep] = useState(0);

<StepWheel steps={["Plan", "Team", "Domain", "Launch"]} index={step} />`,
  origin: "Made for a setup wizard driven from a floating navigation island.",
  preview: { height: 420, theme: "dark" },
};
