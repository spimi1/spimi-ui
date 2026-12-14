export const CATEGORIES = [
  "Text",
  "Backgrounds",
  "Interaction",
  "Cursor",
  "Characters",
  "3D",
  "Data",
  "Navigation",
  "Inputs",
  "Loaders",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type PropDoc = {
  name: string;
  type: string;
  default?: string;
  description: string;
};

/**
 * One knob in the component page playground. `prop` is passed to the demo, which forwards it
 * to the component. `default` must be what the demo shows when nothing was changed.
 * `remount: true` when the component only reads that prop on mount (e.g. builds a WebGL scene from it).
 */
type ControlBase = { prop: string; label?: string; remount?: boolean };
export type Control =
  | (ControlBase & { type: "number"; default: number; min: number; max: number; step?: number })
  | (ControlBase & { type: "color"; default: string })
  | (ControlBase & { type: "text"; default: string; maxLength?: number })
  | (ControlBase & { type: "boolean"; default: boolean })
  | (ControlBase & { type: "select"; default: string; options: string[] });

export type Meta = {
  /** kebab-case, equals the folder name and the main file name */
  slug: string;
  title: string;
  /** one sentence, what it does */
  description: string;
  category: Category;
  tags?: string[];
  /** npm packages the component needs besides react (e.g. "motion", "three") */
  dependencies: string[];
  props: PropDoc[];
  /** playground knobs, 2–6 of the props that visibly change the result */
  controls?: Control[];
  /** a short, copy-pasteable usage example */
  usage: string;
  /** neutral note on where it came from, never a client name */
  origin?: string;
  /** credit for an idea or technique it builds on */
  credit?: string;
  preview?: {
    /** preview stage height in px on the component page (default 520) */
    height?: number;
    /** stage colour scheme (default "light") */
    theme?: "light" | "dark";
  };
};
