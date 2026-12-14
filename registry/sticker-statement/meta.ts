import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "sticker-statement",
  title: "Sticker Statement",
  description: "A pinned statement that inks itself word by word on scroll, popping a tilted sticker onto marked words with a back-ease overshoot.",
  category: "Text",
  tags: ["scroll", "sticky", "stickers", "typography", "zero deps"],
  dependencies: [],
  props: [
    { name: "text", type: "string", description: "The statement. [word|n] (or [two words|n]) pins sticker n to that word." },
    { name: "stickers", type: "ReactNode[]", default: "[]", description: "Sticker contents by index; sized at 0.34em of the statement." },
    { name: "tilts", type: "number[]", default: "[-7, 5, -4, 7, -5, 6]", description: "Resting tilt of each sticker in degrees." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container. Defaults to the window." },
    { name: "progress", type: "number", description: "0-1 override for the scroll progress." },
    { name: "pin", type: "boolean", default: "true", description: "Pin the statement while it plays." },
    { name: "length", type: "number", default: "2.6", description: "Scroll length when pinned, in viewport heights." },
    { name: "from", type: "string", default: '"rgba(20,20,20,0.16)"', description: "Word colour before it is inked." },
    { name: "to", type: "string", default: '"#141414"', description: "Word colour once inked." },
    { name: "swirl", type: "string", description: "Colour of two hand-drawn swirls at the sides; omit for none." },
    { name: "as", type: "ElementType", default: '"p"', description: "Element used for the statement." },
    { name: "textStyle", type: "CSSProperties", description: "Statement text style (font, size, max width)." },
  ],
  controls: [
    { prop: "text", label: "Text ([word|n] = sticker n)", type: "text", default: "Every word inks in [on cue|0] and some get a [sticker|1] that [pops|2] into [place.|3]", maxLength: 160 },
    { prop: "to", label: "Ink", type: "color", default: "#141414" },
    { prop: "from", label: "Before ink", type: "color", default: "#c4c4c4" },
    { prop: "swirl", label: "Swirls", type: "color", default: "#fe8500" },
  ],
  usage: `<StickerStatement
  text="We build [fast|0] and ship [often.|1]"
  stickers={[<span className="pill">48h</span>, <span className="pill">weekly</span>]}
/>`,
  origin: "Made for a manifesto section on a light, poster-style landing page.",
  preview: { height: 560 },
};
