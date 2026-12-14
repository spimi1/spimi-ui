import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "island-dock",
  title: "Island Dock",
  description: "A frosted-glass pill that springs open into a bar on hover and morphs into whichever panel you pick, Dynamic Island style.",
  category: "Navigation",
  tags: ["dynamic island", "morph", "spring", "layout animation", "glass"],
  dependencies: ["motion"],
  props: [
    { name: "items", type: "IslandDockItem[]", description: "Buttons and their panels: { id, icon, label, panel, side?: \"start\" | \"end\", badge? }." },
    { name: "title", type: "ReactNode", description: "Centre of the expanded bar." },
    { name: "rest", type: "ReactNode", description: "Centre of the resting pill. Defaults to title." },
    { name: "open", type: "string | null", description: "Open panel id (controlled)." },
    { name: "defaultOpen", type: "string | null", default: "null", description: "Initially open panel (uncontrolled)." },
    { name: "onOpenChange", type: "(id: string | null) => void", description: "Called when a panel opens or closes." },
    { name: "expanded", type: "boolean", default: "false", description: "Force the expanded bar; hover, focus and an open panel expand it anyway." },
    { name: "panelWidth", type: "number", default: "340", description: "Panel width in px, capped to the viewport." },
    { name: "dismissible", type: "boolean", default: "true", description: "Close on Escape and on a click outside." },
    { name: "tint", type: "string", default: '"rgba(11,11,14,0.72)"', description: "Island material; translucent values frost what is behind." },
    { name: "accent", type: "string", default: '"#f4f4f7"', description: "Badge, focus ring and pressed-button highlight colour." },
    { name: "radius", type: "number", default: "22", description: "Corner radius in px; 23 makes the resting bar a full pill." },
  ],
  controls: [
    { prop: "title", type: "text", label: "Title", default: "Dock", maxLength: 24 },
    { prop: "tint", type: "color", label: "Tint", default: "#0e0e11" },
    { prop: "accent", type: "color", label: "Accent", default: "#fe8500" },
    { prop: "panelWidth", type: "number", label: "Panel width", default: 340, min: 260, max: 480, step: 10 },
    { prop: "radius", type: "number", label: "Radius", default: 22, min: 6, max: 23, step: 1 },
  ],
  usage: `<IslandDock
  title="Dock"
  items={[
    { id: "music", icon: <NoteIcon />, label: "Now playing", panel: <Player /> },
    { id: "inbox", icon: <BellIcon />, label: "Inbox", panel: <Inbox />, badge: true },
  ]}
/>
// wrap panel rows in <IslandDockPop> for a staggered spring-in`,
  origin: "Extracted from a cross-site navigation island shared by a family of web apps.",
  preview: { height: 560, theme: "light" },
};
