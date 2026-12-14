"use client";

import { KatanaSlash, type KatanaSlashProps } from "./katana-slash";

const DEFAULTS = {
  autoSlash: 1500,
  shift: 64,
  particles: 70,
  lineColor: "#ffffff",
  particleColor: "#ffffff",
} satisfies Partial<KatanaSlashProps>;

/** Something solid to cut through: a fine stripe field and one disc, all drawn with CSS. */
function Target() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        containerType: "size",
        background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.045) 0 1px, transparent 1px 48px), #111113",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "56cqmin",
          aspectRatio: "1",
          borderRadius: "50%",
          transform: "translate(-50%, -50%)",
          background: "radial-gradient(circle at 34% 30%, #ffb056, #fe8500 48%, #9a4300)",
          boxShadow: "0 30px 90px -30px rgba(254,133,0,0.55)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "70cqmin",
          aspectRatio: "1",
          borderRadius: "50%",
          transform: "translate(-50%, -50%)",
          border: "1px solid rgba(255,255,255,0.16)",
        }}
      />
    </div>
  );
}

export default function Demo(props: Partial<KatanaSlashProps>) {
  const { children, ...rest } = props;
  return (
    <KatanaSlash {...DEFAULTS} {...rest} style={{ position: "absolute", inset: 0, background: "#111113" }}>
      {children ?? <Target />}
    </KatanaSlash>
  );
}
