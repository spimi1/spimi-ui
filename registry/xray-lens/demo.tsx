"use client";

import type { CSSProperties } from "react";
import { MemoryDump, XrayLens, type XrayLensProps } from "./xray-lens";

const DEFAULTS = {
  size: 150,
  feather: 0.35,
  stiffness: 140,
  label: true,
  drift: true,
} satisfies Partial<XrayLensProps>;

// the same words on both layers, so inside the lens they read as an x-ray of the letters
const words: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "grid",
  placeContent: "center",
  margin: 0,
  font: "800 clamp(40px, 13cqw, 190px)/0.86 var(--font-display)",
  letterSpacing: "-0.045em",
  textAlign: "center",
};

export default function Demo(props: Partial<XrayLensProps>) {
  return (
    <XrayLens
      {...DEFAULTS}
      {...props}
      reveal={
        <>
          <MemoryDump />
          <p aria-hidden="true" style={{ ...words, color: "rgba(255,255,255,0.07)", WebkitTextStroke: "1.5px rgba(255,255,255,0.75)" }}>
            Below the
            <br />
            surface
          </p>
        </>
      }
      style={{ position: "absolute", inset: 0, containerType: "size", background: "#d9d9d9", color: "#141414" }}
    >
      <p style={words}>
        Below the
        <br />
        surface
      </p>
    </XrayLens>
  );
}
