import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "submerged",
  title: "Submerged",
  description:
    "A headline split by a live liquid surface: refracted, tinted and mirrored below, with meniscus, pointer tilt, cursor glare, click droplets and a scroll-driven level.",
  category: "Text",
  tags: ["webgl", "shader", "scroll", "liquid", "hero", "zero deps"],
  dependencies: [],
  props: [
    { name: "lines", type: "string[]", default: '["Below", "the surface."]', description: "Headline lines, one row each." },
    { name: "as", type: "ElementType", default: '"h1"', description: "Element used for the headline." },
    { name: "mode", type: '"drain" | "fill"', default: '"drain"', description: "drain: scrolling away floods the headline. fill: the liquid sinks out until the box scrolls in." },
    { name: "level", type: 'number | "auto"', default: '"auto"', description: "Resting surface: across the last line, or a 0-1 share of the height." },
    { name: "progress", type: "number", description: "0-1 override for the scroll-driven level (0 = resting)." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container that drives the level. Defaults to the window." },
    { name: "fit", type: "boolean", default: "true", description: "Fit each line to the width (one shared size on narrow boxes)." },
    { name: "fontFamily", type: "string", default: '"inherit"', description: "Headline font (must be loaded; it is painted to a texture)." },
    { name: "fontWeight", type: "number | string", default: "800", description: "Headline weight." },
    { name: "letterSpacing", type: "string", default: '"-0.035em"', description: "Headline tracking." },
    { name: "lineHeight", type: "number", default: "0.86", description: "Headline line-height." },
    { name: "background", type: "string", default: '"#070707"', description: "Colour above the surface." },
    { name: "ink", type: "string", default: '"#f1f1f1"', description: "Headline colour above the surface." },
    { name: "liquid", type: "string", default: '"#8d8d92"', description: "Liquid colour under the surface; text, bubbles and highlights are tinted from it." },
    { name: "deep", type: "string", default: '"#0b0b0c"', description: "Liquid colour at the bottom." },
    { name: "interactive", type: "boolean", default: "true", description: "Pointer tilt, glare, ripples and click droplets." },
    { name: "idle", type: "boolean", default: "true", description: "When untouched, the glare drifts and droplets fall on their own." },
    { name: "headlineStyle", type: "CSSProperties", description: "Extra style for the headline (padding, alignment)." },
    { name: "children", type: "ReactNode", description: "Content laid over the liquid, pushed to the bottom." },
  ],
  controls: [
    { prop: "lines", label: "Lines (split with /)", type: "text", default: "Below / the surface.", maxLength: 48 },
    { prop: "progress", label: "Flood", type: "number", default: 0, min: 0, max: 1, step: 0.01 },
    { prop: "liquid", label: "Liquid", type: "color", default: "#8d8d92" },
    { prop: "deep", label: "Deep", type: "color", default: "#0b0b0c" },
    { prop: "ink", label: "Ink", type: "color", default: "#f1f1f1" },
    { prop: "idle", label: "Idle droplets", type: "boolean", default: true },
  ],
  usage: `<Submerged lines={["Below", "the surface."]} liquid="#c8323a" deep="#1f0306" style={{ height: "100svh" }}>
  <a href="#start">Dive in</a>
</Submerged>`,
  origin: "Made as the hero of a lab-themed landing where the page is the inside of a flask.",
  preview: { height: 560, theme: "dark" },
};
