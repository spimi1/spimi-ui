"use client";

import { GrassField, type GrassFieldProps } from "./grass-field";

const DEFAULTS = {
  tipColor: "#b4da64",
  baseColor: "#2d5a1c",
  // the haze matches the stage, so the far field melts into it
  hazeColor: "#d9d9d9",
  wind: 1,
  windSpeed: 1,
  density: 1,
  flowers: 520,
} satisfies GrassFieldProps;

export default function Demo(props: Partial<GrassFieldProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <GrassField {...DEFAULTS} {...props} />
    </div>
  );
}
