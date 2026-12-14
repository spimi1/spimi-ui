import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "glass-type",
  title: "Glass Type",
  description:
    "A word cast in thick liquid glass over a moving backdrop: refraction with dispersion, a crisp rim, a pointer light, caustic shadows, ripples and a left-to-right pour.",
  category: "Text",
  tags: ["webgl2", "glsl", "liquid glass", "refraction", "sdf", "hero", "zero deps"],
  dependencies: [],
  props: [
    { name: "text", type: "string", default: '"Glass"', description: "The word (one line)." },
    { name: "as", type: "ElementType", default: '"h2"', description: "Element that holds the real, selectable text." },
    { name: "fontFamily", type: "string", default: '"inherit"', description: "CSS font-family; CSS variables are resolved before painting." },
    { name: "fontWeight", type: "number", default: "800", description: "Font weight; heavy weights make the thickest glass." },
    { name: "letterSpacing", type: "number", default: "-0.02", description: "Tracking in em." },
    { name: "fit", type: "boolean", default: "true", description: "Scale the word to fill the box." },
    { name: "fontSize", type: "number", default: "160", description: "Font size in CSS px when fit is off." },
    { name: "thickness", type: "number", default: "1", description: "Glass thickness: bevel width and height." },
    { name: "refraction", type: "number", default: "1", description: "Strength of the refraction (0 = flat window)." },
    { name: "dispersion", type: "number", default: "1", description: "Colour split of the refraction (0 = none)." },
    { name: "light", type: "string", default: '"#ffffff"', description: "Colour of the specular, rim and caustic." },
    { name: "backdrop", type: '"flow" | "stripes" | string', default: '"flow"', description: "Shader-drawn flowing bands or stripes, or an image URL (CORS on another origin)." },
    { name: "background", type: "string", default: '"#111113"', description: "Backdrop base colour, also the colour at the edges." },
    { name: "bands", type: "string", default: '"#e6e6e8"', description: "Colour of the bright bands in the backdrop." },
    { name: "accent", type: "string", default: '"#1539ff"', description: "Sparse first accent in the backdrop." },
    { name: "accent2", type: "string", default: '"#fe8500"', description: "Sparse second accent in the backdrop." },
    { name: "speed", type: "number", default: "1", description: "Backdrop flow and idle motion speed (0 = frozen backdrop)." },
    { name: "stagger", type: "number", default: "90", description: "Delay between letters pouring in, in ms." },
    { name: "interactive", type: "boolean", default: "true", description: "Pointer light, bulge, ripples and press droplets." },
    { name: "idle", type: "boolean", default: "true", description: "When untouched, a simulated pointer drifts through the word and droplets fall." },
    { name: "trigger", type: '"mount" | "in-view" | "manual"', default: '"mount"', description: "Pour in on mount, when scrolled into view, or only via ref.play() / playKey." },
    { name: "playKey", type: "string | number", description: "Change it to pour the letters in again." },
    { name: "ref", type: "Ref<{ play() }>", description: "Imperative handle to replay the pour." },
  ],
  controls: [
    { prop: "text", label: "Text", type: "text", default: "Glass", maxLength: 16 },
    { prop: "refraction", label: "Refraction", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "dispersion", label: "Dispersion", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "thickness", label: "Thickness", type: "number", default: 1, min: 0.3, max: 2, step: 0.05 },
    { prop: "speed", label: "Speed", type: "number", default: 1, min: 0, max: 3, step: 0.05 },
    { prop: "backdrop", label: "Backdrop", type: "select", default: "flow", options: ["flow", "stripes"] },
  ],
  usage: `<div style={{ height: 420 }}>
  <GlassType text="Liquid" fontFamily="var(--font-display)" />
</div>`,
  origin: "Made for an oversized liquid-glass wordmark on a product landing.",
  preview: { height: 520, theme: "dark" },
};
