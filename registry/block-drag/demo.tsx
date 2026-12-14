"use client";

import { BlockDrag, type BlockDragProps } from "./block-drag";

// A generated picture with hard edges, rings and stripes, so every shifted block reads.
const ART = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1c20"/><stop offset="1" stop-color="#0b0b0d"/></linearGradient>
<radialGradient id="orb" cx="0.38" cy="0.34" r="0.75"><stop offset="0" stop-color="#6f86ff"/><stop offset="0.45" stop-color="#1539ff"/><stop offset="1" stop-color="#050c40"/></radialGradient>
<pattern id="st" width="1600" height="14" patternUnits="userSpaceOnUse"><rect width="1600" height="6" fill="#d9d9d9"/></pattern>
<pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="20" cy="20" r="2.2" fill="#5a5a60"/></pattern>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.16 0"/></filter>
</defs>
<rect width="1600" height="1000" fill="url(#bg)"/>
<rect width="1600" height="1000" fill="url(#dots)"/>
<rect x="0" y="640" width="1600" height="168" fill="url(#st)"/>
<g fill="none" stroke="#8a8a90" stroke-width="3">
<circle cx="800" cy="480" r="300"/><circle cx="800" cy="480" r="350"/><circle cx="800" cy="480" r="400"/>
</g>
<circle cx="800" cy="480" r="250" fill="url(#orb)"/>
<rect x="1130" y="190" width="210" height="210" fill="#e9e9ec"/>
<rect x="1162" y="222" width="146" height="146" fill="#0b0b0d"/>
<circle cx="330" cy="300" r="74" fill="#fe8500"/>
<rect x="210" y="820" width="420" height="34" fill="#e9e9ec"/>
<rect x="1040" y="860" width="300" height="18" fill="#fe8500"/>
<rect width="1600" height="1000" filter="url(#grain)"/>
</svg>`;
const SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ART)}`;

const DEFAULTS = {
  src: SRC,
  alt: "Abstract shapes that shift in blocks under the pointer",
  idle: true,
  cell: 24,
  maxShift: 100,
  split: 0.1,
  relax: 0.93,
  pokeStrength: 55,
} satisfies BlockDragProps;

export default function Demo(props: Partial<BlockDragProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <BlockDrag {...DEFAULTS} {...props} src={props.src || SRC} style={{ position: "absolute", inset: 0, cursor: "crosshair" }} />
    </div>
  );
}
