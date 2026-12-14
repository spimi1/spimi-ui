"use client";

import { Submerged, type SubmergedProps } from "./submerged";

const DEFAULTS = {
  fontFamily: "var(--font-display)",
  background: "#111113",
  ink: "#f1f1f1",
  liquid: "#8d8d92",
  deep: "#0b0b0c",
  progress: 0,
  idle: true,
} satisfies Partial<SubmergedProps>;

// the playground passes plain strings: "Below / the surface." becomes two lines
type DemoProps = Omit<Partial<SubmergedProps>, "lines"> & { lines?: string[] | string };

export default function Demo({ lines, ...props }: DemoProps) {
  const rows =
    typeof lines === "string"
      ? lines
          .split("/")
          .map((l) => l.trim())
          .filter(Boolean)
      : lines;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <Submerged
        {...DEFAULTS}
        {...props}
        lines={rows?.length ? rows : ["Below", "the surface."]}
        style={{ height: "100%" }}
      />
    </div>
  );
}
