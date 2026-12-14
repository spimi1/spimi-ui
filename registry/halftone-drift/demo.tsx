"use client";

import { HalftoneDrift, type HalftoneDriftProps } from "./halftone-drift";

const DEFAULTS = {
  background: "#d9d9d9",
  ink: "#111113",
  second: null,
  cell: 10,
  angle: 30,
  speed: 1,
} satisfies HalftoneDriftProps;

export default function Demo(props: Partial<HalftoneDriftProps>) {
  // the playground select sends "none" for a single ink
  const second = props.second && /^#[0-9a-f]{3,8}$/i.test(props.second) ? props.second : null;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <HalftoneDrift {...DEFAULTS} {...props} second={second} />
    </div>
  );
}
