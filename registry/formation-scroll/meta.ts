import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "formation-scroll",
  title: "Formation Scroll",
  description:
    "A pinned scroll section where a set of tiles travels with you and morphs between formations (row, spinning ring, grid, collapse or your own) with a hold at every station.",
  category: "Interaction",
  tags: ["scroll", "sticky", "storytelling", "morph", "zero deps"],
  dependencies: [],
  props: [
    { name: "items", type: "ReactNode[]", description: "The tiles." },
    { name: "formations", type: "(FormationName | Formation)[] | string", default: '["row", "ring", "collapse"]', description: 'One per station. Presets: "row", "column", "ring", "grid", "wave", "scatter", "collapse", or (i, n, size, p, local) => { x, y, s?, o?, r? }. Preset names also work as one comma-separated string, e.g. "row,ring,grid".' },
    { name: "stations", type: "ReactNode[]", description: "Optional panel per station, scrolled past behind the tiles." },
    { name: "root", type: "RefObject<HTMLElement>", description: "Scroll container. Defaults to the window." },
    { name: "progress", type: "number", description: "0-1 override for the scroll progress." },
    { name: "length", type: "number", default: "4.2", description: "Scroll length in viewport heights." },
    { name: "origin", type: "[number, number]", default: "[50, 46]", description: "Formation centre inside the stage, in %." },
    { name: "itemSize", type: "number", description: "Tile size in px. By default it scales with the stage (max 120)." },
    { name: "color", type: "string", default: '"#f2f2f2"', description: "Tile colour: text, glass tint and border are mixed from it; the indicator uses it too." },
    { name: "itemStyle", type: "CSSProperties", description: "Style for every tile (default: frosted glass square)." },
    { name: "indicator", type: "boolean", default: "true", description: "Segmented progress bar at the bottom." },
    { name: "onStationChange", type: "(station: number) => void", description: "Called when the active station changes." },
    { name: "children", type: "ReactNode", description: "Extra content laid over the stage." },
  ],
  controls: [
    {
      prop: "formations",
      type: "select",
      default: "row,ring,grid,wave",
      options: ["row,ring,grid,wave", "row,ring,grid,collapse", "column,wave,scatter,ring", "scatter,grid,ring,row"],
    },
    { prop: "color", label: "Tiles", type: "color", default: "#f2f2f2" },
    { prop: "indicator", type: "boolean", default: true },
  ],
  usage: `<FormationScroll
  items={[..."A7K2QX"]}
  formations={["row", "ring", (i, n, s) => ({ x: 0, y: (i - n / 2) * s, s: 0.5 })]}
  stations={[<Step1 />, <Step2 />, <Step3 />]}
/>`,
  origin: "Made for a how-it-works section on a lab-themed landing: a code travels through three stations.",
  preview: { height: 560, theme: "dark" },
};
