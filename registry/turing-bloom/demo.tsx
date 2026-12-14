"use client";

import { TuringBloom, type TuringBloomProps } from "./turing-bloom";

const DEFAULTS = {
  background: "#111113",
  ink: "#ececed",
  pattern: "coral",
  scale: 1,
  speed: 1,
  relief: 0.6,
} satisfies TuringBloomProps;

export default function Demo(props: Partial<TuringBloomProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <TuringBloom {...DEFAULTS} {...props} />
    </div>
  );
}
