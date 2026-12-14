"use client";

import { FlexType, type FlexTypeProps } from "./flex-type";

type DemoProps = Partial<FlexTypeProps> & {
  /** heaviest weight the letters reach */
  maxWeight?: number;
};

const DEFAULTS = {
  text: "Variable",
  fontFamily: "var(--font-display)",
  radius: 0.55,
  stiffness: 170,
  damping: 19,
  idle: true,
  color: "#111113",
  fit: "box",
} satisfies Partial<FlexTypeProps>;

export default function Demo({ maxWeight = 800, ...props }: DemoProps) {
  const top = Math.min(800, Math.max(260, Number(maxWeight) || 800));
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: "12% 6%" }}>
        <FlexType {...DEFAULTS} axes={{ wght: [200, top] }} {...props} />
      </div>
    </div>
  );
}
