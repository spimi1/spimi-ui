"use client";

import { SignalType, type SignalTypeProps } from "./signal-type";

const DEFAULTS = {
  text: ["SIGNAL", "Decoded", "SPIMI"],
  fontFamily: "var(--font-display)",
  fontWeight: 800,
  tracking: -0.035,
  duration: 2400,
  cell: 16,
  hold: 2500,
  loop: true,
  ink: "#ecebe8",
  background: "#111113",
  accent: "#1539ff",
} satisfies Partial<SignalTypeProps>;

export default function Demo(props: Partial<SignalTypeProps>) {
  // the playground sends one comma-separated string; each item becomes a line in the cycle
  const text =
    typeof props.text === "string"
      ? props.text.split(",").map((s) => s.trim()).filter(Boolean)
      : props.text;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113", overflow: "hidden" }}>
      <SignalType {...DEFAULTS} {...props} text={text && text.length ? text : DEFAULTS.text} />
    </div>
  );
}
