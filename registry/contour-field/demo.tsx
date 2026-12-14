"use client";

import { ContourField, type ContourFieldProps } from "./contour-field";

const DEFAULTS = {
  background: "#d9d9d9",
  line: "#111113",
  density: 20,
  lineWidth: 1,
  indexEvery: 5,
  speed: 1,
  fill: 0.15,
  hill: 1,
} satisfies ContourFieldProps;

export default function Demo(props: Partial<ContourFieldProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <ContourField {...DEFAULTS} {...props} />
    </div>
  );
}
