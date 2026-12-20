import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "route-preloader",
  title: "Route Preloader",
  description:
    "A plane flies a dotted route and inks the line behind it as the page loads, then the whole screen folds into one point for the next scene to burst out of.",
  category: "Loaders",
  tags: ["preloader", "svg", "clip-path", "counter", "zero deps"],
  dependencies: [],
  props: [
    { name: "progress", type: "number", description: "Controlled load progress, 0–1. Takes priority over tasks." },
    { name: "tasks", type: "Promise<unknown>[]", description: "Promises to wait for; progress is the share that has settled. Keep the array stable." },
    { name: "onReveal", type: "() => void", description: "Fires as the screen starts folding (start the entrance underneath here)." },
    { name: "onDone", type: "() => void", description: "Fires once the overlay has closed and unmounted." },
    { name: "minDuration", type: "number", default: "1500", description: "Shortest load in ms, even when everything is already loaded." },
    { name: "timeout", type: "number", default: "10000", description: "Stop waiting after this many ms (0 = never)." },
    { name: "exitAt", type: "{ x, y } | () => { x, y }", default: "{ x: 0.5, y: 0.5 }", description: "Point the screen folds into, as fractions of the box; a function is read at exit time, e.g. to aim at a hero element." },
    { name: "label", type: "ReactNode", default: '"Loading"', description: "Wordmark in the bottom-right corner, also read to screen readers." },
    { name: "counter", type: "boolean", default: "true", description: "Show the 000–100 counter." },
    { name: "background", type: "string", default: '"#efede6"', description: "Overlay colour." },
    { name: "ink", type: "string", default: '"#0c0e12"', description: "Line, plane and counter colour." },
    { name: "accent", type: "string", default: '"#e6ff5c"', description: "Fill of the destination dot." },
    { name: "fixed", type: "boolean", default: "false", description: "Cover the whole window instead of the component's own box." },
    { name: "children", type: "ReactNode", description: "Content under the overlay." },
  ],
  controls: [
    { prop: "background", label: "Background", type: "color", default: "#efede6" },
    { prop: "ink", label: "Ink", type: "color", default: "#0c0e12" },
    { prop: "accent", label: "Destination", type: "color", default: "#e6ff5c" },
    { prop: "label", label: "Label", type: "text", default: "Voyage", maxLength: 24 },
    { prop: "minDuration", label: "Min duration (ms)", type: "number", default: 1500, min: 600, max: 5000, step: 100 },
  ],
  usage: `<RoutePreloader
  fixed
  tasks={[document.fonts.ready]}
  exitAt={() => {
    const r = globeRef.current!.getBoundingClientRect();
    return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
  }}
  onReveal={() => setPlay(true)}
>
  <App />
</RoutePreloader>`,
  origin: "Made as the intro of a travel-themed site, folding straight into a globe in the hero.",
  preview: { height: 520 },
};
