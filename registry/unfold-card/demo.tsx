"use client";

import { useEffect, useRef, useState } from "react";
import { UnfoldCard, type UnfoldCardProps, type UnfoldItem } from "./unfold-card";

// Generated 16:10 pictures: the card shows a centre crop, opening one reveals the edges.
const GRAIN = `<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.13 0"/></filter>`;
const svg = (body: string, defs = "") =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000"><defs>${GRAIN}${defs}</defs>${body}<rect width="1600" height="1000" filter="url(#g)"/></svg>`,
  )}`;

const ART = [
  // horizon with a low sun
  svg(
    `<rect width="1600" height="1000" fill="url(#sky)"/><circle cx="800" cy="600" r="190" fill="#fe8500"/><rect y="600" width="1600" height="400" fill="#141416"/>${Array.from(
      { length: 9 },
      (_, i) => `<rect x="${560 - i * 40}" y="${630 + i * 40}" width="${480 + i * 80}" height="${6 + i}" fill="#fe8500" opacity="${0.75 - i * 0.07}"/>`,
    ).join("")}`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bdbdc2"/><stop offset="0.6" stop-color="#e6e2dc"/></linearGradient>`,
  ),
  // cobalt rings running off the edges
  svg(
    `<rect width="1600" height="1000" fill="#1539ff"/>${Array.from(
      { length: 14 },
      (_, i) => `<circle cx="1180" cy="430" r="${60 + i * 70}" fill="none" stroke="#e9e9ec" stroke-width="${i % 3 ? 3 : 10}" opacity="${0.9 - i * 0.05}"/>`,
    ).join("")}<circle cx="1180" cy="430" r="40" fill="#e9e9ec"/>`,
  ),
  // arches in grey
  svg(
    `<rect width="1600" height="1000" fill="#cfcfd3"/>${[0, 1, 2, 3, 4]
      .map(
        (i) =>
          `<path d="M${120 + i * 290} 1000 V${560 - (i % 2) * 120} a120 120 0 0 1 240 0 V1000 Z" fill="${["#2a2a2e", "#8d8d93", "#1539ff", "#5b5b61", "#141416"][i]}"/>`,
      )
      .join("")}<rect y="0" width="1600" height="90" fill="#141416"/>`,
  ),
  // ink grid with a diagonal band
  svg(
    `<rect width="1600" height="1000" fill="#121214"/><rect width="1600" height="1000" fill="url(#dots)"/><path d="M-100 860 L1700 140 L1700 330 L-100 1050 Z" fill="#e9e9ec"/><path d="M-100 1050 L1700 330 L1700 360 L-100 1080 Z" fill="#fe8500"/><circle cx="800" cy="500" r="86" fill="none" stroke="#fe8500" stroke-width="10"/>`,
    `<pattern id="dots" width="50" height="50" patternUnits="userSpaceOnUse"><circle cx="25" cy="25" r="2.6" fill="#55555b"/></pattern>`,
  ),
  // soft gradient blobs
  svg(
    `<rect width="1600" height="1000" fill="#d4d4d8"/><circle cx="560" cy="420" r="420" fill="url(#a)"/><circle cx="1120" cy="640" r="380" fill="url(#b)"/><rect x="760" y="120" width="80" height="760" fill="#141416"/>`,
    `<radialGradient id="a"><stop offset="0" stop-color="#1539ff"/><stop offset="1" stop-color="#1539ff" stop-opacity="0"/></radialGradient><radialGradient id="b"><stop offset="0" stop-color="#fe8500"/><stop offset="1" stop-color="#fe8500" stop-opacity="0"/></radialGradient>`,
  ),
];

const ITEMS: UnfoldItem[] = ART.map((src) => ({ src, ratio: 1.6 }));

const DEFAULTS = {
  items: ITEMS,
  cardAspect: 0.75,
  radius: 10,
  gap: 16,
} satisfies UnfoldCardProps;

// Opens a card by itself when nobody is interacting, then folds it back and moves on.
export default function Demo(props: Partial<UnfoldCardProps>) {
  const [open, setOpen] = useState<number | null>(null);
  const touched = useRef(-1e9);
  const items = props.items?.length ? props.items : ITEMS;
  const count = items.length;

  useEffect(() => {
    let k = 0;
    let t = 0;
    const loop = (opening: boolean) => {
      t = window.setTimeout(() => {
        if (performance.now() - touched.current < 6000) return loop(opening);
        setOpen(opening ? k % count : null);
        if (!opening) k += 2;
        loop(!opening);
      }, opening ? 1400 : 2600);
    };
    loop(true);
    return () => clearTimeout(t);
  }, [count]);

  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9", fontFamily: "var(--font-display)" }}>
      <UnfoldCard
        {...DEFAULTS}
        {...props}
        items={items}
        open={open}
        onOpenChange={(i) => {
          touched.current = performance.now();
          setOpen(i);
        }}
        manageFocus={false}
        style={{ position: "absolute", inset: 0 }}
      />
    </div>
  );
}
