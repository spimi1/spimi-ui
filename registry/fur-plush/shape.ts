// The seed → body/colour/eyes engine (same construction as the Agent Face avatars), so a plush
// and a flat avatar made from the same seed match.

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Polygon with rounded corners (quadratic joins), as an SVG path. */
function rounded(points: [number, number][], r: number): string {
  const n = points.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const [px, py] = points[(i - 1 + n) % n];
    const [cx, cy] = points[i];
    const [nx, ny] = points[(i + 1) % n];
    const l1 = Math.hypot(cx - px, cy - py);
    const l2 = Math.hypot(nx - cx, ny - cy);
    const r1 = Math.min(r, l1 / 2);
    const r2 = Math.min(r, l2 / 2);
    const ax = cx + ((px - cx) / l1) * r1;
    const ay = cy + ((py - cy) / l1) * r1;
    const bx = cx + ((nx - cx) / l2) * r2;
    const by = cy + ((ny - cy) / l2) * r2;
    d += `${i === 0 ? "M" : "L"}${ax.toFixed(2)} ${ay.toFixed(2)}Q${cx.toFixed(2)} ${cy.toFixed(2)} ${bx.toFixed(2)} ${by.toFixed(2)}`;
  }
  return `${d}Z`;
}

const regular = (sides: number, radius: number, rot: number, cy = 52) =>
  Array.from({ length: sides }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / sides;
    return [50 + radius * Math.cos(a), cy + radius * Math.sin(a)] as [number, number];
  });

const star = (points: number, outer: number, inner: number) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? inner : outer;
    return [50 + rr * Math.cos(a), 52 + rr * Math.sin(a)] as [number, number];
  });

/** Outline in a 100×100 box, eye line height and half the distance between the eyes. */
export type PlushBody = { d: string; eyeY: number; spread: number };

export const PLUSH_BODIES: PlushBody[] = [
  { d: "M50 10C80 10 90 20 90 50C90 80 80 90 50 90C20 90 10 80 10 50C10 20 20 10 50 10Z", eyeY: 48, spread: 15 }, // squircle
  { d: "M50 10A40 40 0 1 1 49.99 10Z", eyeY: 48, spread: 14 }, // circle
  { d: "M28 86C15 86 8 77 8 66C8 56 15 49 24 48C24 33 35 22 50 22C63 22 73 31 75 43C85 44 92 52 92 63C92 76 83 86 70 86Z", eyeY: 60, spread: 15 }, // cloud
  { d: "M50 8C58 18 84 42 84 62C84 80 69 92 50 92C31 92 16 80 16 62C16 42 42 18 50 8Z", eyeY: 62, spread: 13 }, // teardrop
  { d: rounded(regular(6, 44, Math.PI / 6), 12), eyeY: 50, spread: 15 }, // hexagon
  { d: "M50 8C68 8 78 19 78 36V64C78 81 68 92 50 92C32 92 22 81 22 64V36C22 19 32 8 50 8Z", eyeY: 46, spread: 12 }, // capsule
  { d: "M54 9C74 9 92 23 91 46C90 71 75 92 49 92C24 92 8 75 9 51C10 27 32 9 54 9Z", eyeY: 49, spread: 15 }, // blob
  { d: rounded(star(6, 46, 36), 9), eyeY: 50, spread: 13 }, // flower
  { d: "M50 10C72 10 86 26 86 48V84C86 88 82 89 79 86L72 80L64 87C62 89 59 89 57 87L50 80L43 87C41 89 38 89 36 87L28 80L21 86C18 89 14 88 14 84V48C14 26 28 10 50 10Z", eyeY: 46, spread: 14 }, // ghost
  { d: rounded([[50, 6], [94, 50], [50, 94], [6, 50]], 16), eyeY: 48, spread: 13 }, // diamond
  { d: rounded(regular(5, 46, -Math.PI / 2, 54), 13), eyeY: 54, spread: 14 }, // pentagon
  { d: rounded([[50, 7], [88, 19], [86, 54], [50, 94], [14, 54], [12, 19]], 14), eyeY: 44, spread: 15 }, // shield
];

/** Fur base colours, vivid to neutral. */
export const DEFAULT_PLUSH_PALETTE = [
  "#FF7A1A", // orange
  "#FF6B6B", // coral
  "#FF5C8A", // rose
  "#B98CF5", // lilac
  "#5AA9F7", // sky
  "#2DD4BF", // aqua
  "#4ADE80", // mint
  "#A3E635", // lime
  "#FACC15", // yellow
  "#E9D8A6", // sand
  "#D6D6D3", // silver
  "#F2F2F0", // white
];

/** Body, colour and eye shape (0 round, 1 tall, 2 wide) for a seed. */
export function plushFor(seed: string, palette: string[] = DEFAULT_PLUSH_PALETTE) {
  const h = hash(seed || "?");
  return {
    body: PLUSH_BODIES[h % PLUSH_BODIES.length],
    color: palette[(h >>> 5) % Math.max(1, palette.length)] ?? DEFAULT_PLUSH_PALETTE[0],
    eyeShape: (h >>> 10) % 3,
    h,
  };
}
