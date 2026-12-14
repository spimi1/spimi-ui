"use client";

import { EdgeLens, type EdgeLensProps } from "./edge-lens";

const DEFAULTS = {
  warp: 1,
  zone: 0.14,
  speed: 40,
  cardHeight: 0.62,
  radius: 14,
} satisfies Partial<EdgeLensProps>;

// generated posters (no photos): hard edges and stripes show the stretch and the colour fringes best
const W = 480;
const H = 615;
const INK = "#141414";
const GREY = "#d9d9d9";
const COBALT = "#1539ff";
const ORANGE = "#fe8500";

const stripes = (n: number, a: string, vertical: boolean) =>
  Array.from({ length: n }, (_, i) =>
    i % 2 === 0
      ? ""
      : vertical
        ? `<rect x="${(i * W) / n}" y="0" width="${W / n}" height="${H}" fill="${a}"/>`
        : `<rect x="0" y="${(i * H) / n}" width="${W}" height="${H / n}" fill="${a}"/>`,
  ).join("");

const POSTERS = [
  // orange disc on graphite
  `<rect width="${W}" height="${H}" fill="#2a2a2d"/><circle cx="240" cy="330" r="150" fill="${ORANGE}"/><circle cx="240" cy="330" r="196" fill="none" stroke="${GREY}" stroke-width="2"/>`,
  // vertical stripes
  `<rect width="${W}" height="${H}" fill="${GREY}"/>${stripes(13, INK, true)}`,
  // checker with one cobalt cell
  `<rect width="${W}" height="${H}" fill="#bdbdbd"/>${Array.from({ length: 30 }, (_, i) => {
    const c = i % 5, r = Math.floor(i / 5);
    return (c + r) % 2 ? `<rect x="${c * 96}" y="${r * 102.5}" width="96" height="102.5" fill="${i === 17 ? COBALT : "#3a3a3e"}"/>` : "";
  }).join("")}`,
  // concentric rings
  `<rect width="${W}" height="${H}" fill="${GREY}"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="240" cy="308" r="${24 + i * 30}" fill="none" stroke="${INK}" stroke-width="${i % 3 ? 3 : 9}"/>`).join("")}`,
  // cobalt field, white grid and a white bar
  `<rect width="${W}" height="${H}" fill="${COBALT}"/>${Array.from({ length: 7 }, (_, i) => `<line x1="${i * 80}" y1="0" x2="${i * 80}" y2="${H}" stroke="#fff" stroke-opacity=".35"/><line x1="0" y1="${i * 102.5}" x2="${W}" y2="${i * 102.5}" stroke="#fff" stroke-opacity=".35"/>`).join("")}<rect x="60" y="420" width="360" height="40" fill="#fff"/>`,
  // graphite gradient with a light slab
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a5a60"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect x="96" y="120" width="120" height="380" rx="60" fill="${GREY}"/><rect x="264" y="250" width="120" height="250" rx="60" fill="${ORANGE}"/>`,
  // horizontal stripes, uneven
  `<rect width="${W}" height="${H}" fill="#111113"/>${[30, 80, 115, 170, 190, 260, 300, 380, 400, 470, 540].map((y, i) => `<rect x="0" y="${y}" width="${W}" height="${i % 3 ? 10 : 34}" fill="${i === 5 ? ORANGE : GREY}"/>`).join("")}`,
  // dot grid and a half disc
  `<rect width="${W}" height="${H}" fill="${GREY}"/>${Array.from({ length: 80 }, (_, i) => `<circle cx="${30 + (i % 8) * 60}" cy="${30 + Math.floor(i / 8) * 60}" r="5" fill="${INK}"/>`).join("")}<path d="M60 615 A180 180 0 0 1 420 615 Z" fill="${INK}"/>`,
];

const IMAGES = POSTERS.map(
  (body) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`)}`,
);

export default function Demo(props: Partial<EdgeLensProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <EdgeLens {...DEFAULTS} {...props} images={IMAGES} label="A drifting strip of generated posters" style={{ position: "absolute", inset: 0 }} />
    </div>
  );
}
