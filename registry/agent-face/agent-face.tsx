"use client";

import { motion, useInView, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

/**
 * AgentFace: a deterministic avatar. One construction for every face: a coloured
 * body with the eyes CUT OUT of it (SVG mask), picked from a seed string:
 * 12 bodies × palette × 3 eye shapes. Motion is the status:
 *   idle      breathes, blinks, eyes follow the pointer (or wander when it rests)
 *   working   squints, quick squash-and-stretch
 *   thinking  tilts, looks up, a spark orbits
 *   waiting   sways, looks side to side
 *   blocked   flat eyes, short shake
 *   done      happy arcs, hop
 *   paused    sleepy half-closed eyes, slow breath
 */
export type FaceState = "idle" | "working" | "thinking" | "waiting" | "blocked" | "done" | "paused";

/** [light, base, shade] stops of the body gradient */
export type FaceColor = [string, string, string];

export type AgentFaceProps = {
  /** identity: the same seed always gives the same face */
  seed: string;
  /** what the face is doing; each state has its own motion */
  state?: FaceState;
  /** rendered size in px */
  size?: number;
  /** colours the seed picks from */
  palette?: FaceColor[];
  /** pin the colour instead of deriving it from the seed */
  color?: FaceColor;
  /** "cut" punches the eyes out of the body (the background shows through); "solid" paints them on top */
  eyes?: "cut" | "solid";
  /** eye colour when eyes="solid" */
  eyeColor?: string;
  /** eyes track the pointer in idle/done */
  followPointer?: boolean;
  /** when the pointer rests (or there is none) the idle gaze drifts on its own */
  wander?: boolean;
  /** knitted texture with a fuzzy edge */
  knit?: boolean;
  /** accessible label */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Polygon with rounded corners (quadratic joins), as an SVG path. Fixed decimals keep SSR and client identical. */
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

/** A body: outline in a 100×100 box, eye line height and half the distance between the eyes. */
export type FaceBody = { d: string; eyeY: number; spread: number };

export const FACE_BODIES: FaceBody[] = [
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

/** Twelve tones, vivid to neutral. Reads on light grey and on black. */
export const DEFAULT_FACE_PALETTE: FaceColor[] = [
  ["#FFB078", "#FF7A1A", "#C2540A"], // orange
  ["#FFA3A3", "#FF6B6B", "#C43F3F"], // coral
  ["#FF9BBB", "#FF5C8A", "#C1305C"], // rose
  ["#E2C6FF", "#B98CF5", "#7A4FC0"], // lilac
  ["#A8D4FF", "#5AA9F7", "#2F6FC0"], // sky
  ["#93EEE4", "#2DD4BF", "#13907F"], // aqua
  ["#9EF0BC", "#4ADE80", "#1F9A4D"], // mint
  ["#CDF28A", "#A3E635", "#6E9F1A"], // lime
  ["#FDE68A", "#FACC15", "#B48A06"], // yellow
  ["#F6EDD4", "#E9D8A6", "#B39F69"], // sand
  ["#F4F4F2", "#D6D6D3", "#8E8E8A"], // silver
  ["#FFFFFF", "#F2F2F0", "#A9A9A5"], // white
];

/** The face a seed resolves to (body, colour, eye shape). Handy for keeping other visuals in sync. */
export function faceFor(seed: string, palette: FaceColor[] = DEFAULT_FACE_PALETTE) {
  const h = hash(seed || "?");
  return {
    body: FACE_BODIES[h % FACE_BODIES.length],
    color: palette[(h >>> 5) % Math.max(1, palette.length)] ?? DEFAULT_FACE_PALETTE[0],
    eyeShape: (h >>> 10) % 3,
    h,
  };
}

// one pointer listener shared by every face on the page, coalesced to one call per frame
type Pt = { x: number; y: number };
const listeners = new Set<(p: Pt) => void>();
let lastPt: Pt | null = null;
let ptRaf = 0;
const onPointer = (e: PointerEvent) => {
  lastPt = { x: e.clientX, y: e.clientY };
  if (ptRaf) return;
  ptRaf = requestAnimationFrame(() => {
    ptRaf = 0;
    if (lastPt) for (const l of listeners) l(lastPt);
  });
};
function subscribePointer(fn: (p: Pt) => void) {
  if (listeners.size === 0) window.addEventListener("pointermove", onPointer, { passive: true });
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      window.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(ptRaf);
      ptRaf = 0;
    }
  };
}

export function AgentFace({
  seed,
  state = "idle",
  size = 64,
  palette = DEFAULT_FACE_PALETTE,
  color,
  eyes = "cut",
  eyeColor = "#0b0b0c",
  followPointer = true,
  wander = true,
  knit = false,
  label,
  className,
  style,
}: AgentFaceProps) {
  const reduceMotion = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = { mask: `afm-${uid}`, grad: `afg-${uid}`, sheen: `afs-${uid}`, knit: `afk-${uid}`, fuzz: `aff-${uid}` };
  const derived = faceFor(seed, palette);
  const { body, eyeShape, h } = derived;
  const fill = color ?? derived.color;
  const root = useRef<HTMLSpanElement>(null);
  // off screen the face stands still: dozens of motion loops never eat the main thread
  const seen = useInView(root, { margin: "120px" });
  const reduce = !!reduceMotion || !seen;

  // gaze springs (eye offset in body units)
  const gx = useSpring(0, { stiffness: 170, damping: 18 });
  const gy = useSpring(0, { stiffness: 170, damping: 18 });

  useEffect(() => {
    if (state === "thinking") {
      gx.set(-4);
      gy.set(-6);
      return;
    }
    if (state === "working") {
      gx.set(0);
      gy.set(2);
      return;
    }
    if (reduce || (state !== "idle" && state !== "done")) {
      gx.set(0);
      gy.set(0);
      return;
    }
    let lastMove = -1e9;
    const unsub = followPointer
      ? subscribePointer((p) => {
          const r = root.current?.getBoundingClientRect();
          if (!r || r.width === 0) return;
          lastMove = performance.now();
          const dx = p.x - (r.left + r.width / 2);
          const dy = p.y - (r.top + r.height / 2);
          const dist = Math.hypot(dx, dy) || 1;
          const reach = Math.min(1, dist / 260);
          gx.set((dx / dist) * 6 * reach);
          gy.set((dy / dist) * 4.5 * reach);
        })
      : () => {};
    // a resting pointer (or none, e.g. touch) lets the eyes glance around on their own
    const drift = wander
      ? setInterval(() => {
          if (performance.now() - lastMove < 3000) return;
          const a = Math.random() * Math.PI * 2;
          const k = Math.random() < 0.3 ? 0 : 0.5 + Math.random() * 0.5;
          gx.set(Math.cos(a) * 6 * k);
          gy.set(Math.sin(a) * 4.5 * k);
        }, 1400 + (h % 900))
      : 0;
    return () => {
      unsub();
      clearInterval(drift);
    };
  }, [state, reduce, followPointer, wander, gx, gy, h]);

  // waiting: look left/right
  useEffect(() => {
    if (reduce || state !== "waiting") return;
    let left = true;
    const t = setInterval(() => {
      gx.set(left ? -6 : 6);
      left = !left;
    }, 1300);
    return () => clearInterval(t);
  }, [state, reduce, gx]);

  // blink, with a per-seed rhythm so a row of faces never blinks in sync
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (reduce || !(state === "idle" || state === "waiting" || state === "thinking")) return;
    let off = 0;
    const t = setInterval(() => {
      setBlink(true);
      off = window.setTimeout(() => setBlink(false), 120);
    }, 3200 + (h % 1800));
    return () => {
      clearInterval(t);
      clearTimeout(off);
      setBlink(false);
    };
  }, [state, reduce, h]);

  const eyeScaleY = blink ? 0.08 : state === "working" ? 0.5 : state === "paused" ? 0.3 : 1;
  const ex1 = 50 - body.spread;
  const ex2 = 50 + body.spread;
  const ey = body.eyeY;
  const ink = eyes === "cut" ? "#000" : eyeColor;

  const eye = (cx: number) => {
    if (state === "done")
      return <path d={`M${cx - 7} ${ey + 3} Q${cx} ${ey - 7} ${cx + 7} ${ey + 3}`} fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" />;
    if (state === "blocked") return <rect x={cx - 7} y={ey - 2.5} width="14" height="5" rx="2.5" fill={ink} />;
    if (eyeShape === 0) return <circle cx={cx} cy={ey} r="7.5" fill={ink} />;
    if (eyeShape === 1) return <ellipse cx={cx} cy={ey} rx="5.8" ry="9.5" fill={ink} />;
    return <rect x={cx - 8.5} y={ey - 6} width="17" height="12" rx="6" fill={ink} />;
  };

  const eyeGroup = (
    <motion.g style={{ x: gx, y: gy }}>
      <motion.g animate={{ scaleY: eyeScaleY }} transition={{ duration: 0.11 }} style={{ transformOrigin: `50px ${ey}px` }}>
        {eye(ex1)}
        {eye(ex2)}
      </motion.g>
    </motion.g>
  );

  const loop = { repeat: Infinity, ease: "easeInOut" as const };
  const bodyAnim = reduce
    ? { scale: 1, x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 }
    : state === "working"
      ? { scaleY: [1, 0.94, 1.04, 1], scaleX: [1, 1.04, 0.97, 1], transition: { duration: 0.55, ...loop } }
      : state === "done"
        ? { y: [0, -10, 0, -4, 0], transition: { duration: 0.9, repeat: Infinity, repeatDelay: 1.4 } }
        : state === "blocked"
          ? { x: [0, -3, 3, -2, 0], transition: { duration: 0.45, repeat: Infinity, repeatDelay: 2 } }
          : state === "waiting"
            ? { rotate: [0, -5, 0, 5, 0], transition: { duration: 2.6, ...loop } }
            : state === "thinking"
              ? { rotate: [-6, -3, -6], transition: { duration: 1.8, ...loop } }
              : state === "paused"
                ? { scale: [1, 1.015, 1], transition: { duration: 5, ...loop } }
                : { scale: [1, 1.03, 1], transition: { duration: 3.6, ...loop } };

  return (
    <span
      ref={root}
      role="img"
      aria-label={label ?? `${seed}, ${state}`}
      className={className}
      style={{ display: "inline-grid", placeItems: "center", flexShrink: 0, width: size, height: size, ...style }}
    >
      <svg viewBox="-4 -12 108 112" width={size} height={size} style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id={ids.grad} x1="0.15" y1="0" x2="0.7" y2="1">
            <stop offset="0" stopColor={fill[0]} />
            <stop offset="0.5" stopColor={fill[1]} />
            <stop offset="1" stopColor={fill[2]} />
          </linearGradient>
          <radialGradient id={ids.sheen} cx="0.3" cy="0.2" r="0.45">
            <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={ids.mask} maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
            <rect x="-20" y="-20" width="140" height="140" fill="#fff" />
            {eyes === "cut" && eyeGroup}
          </mask>
          {knit && (
            <>
              {/* jersey stitch: rows of V-shaped loops, lighter ridges and dark gaps */}
              <pattern id={ids.knit} width="9" height="8" patternUnits="userSpaceOnUse">
                <ellipse cx="2.4" cy="4" rx="2" ry="3.9" transform="rotate(-24 2.4 4)" fill="#fff" fillOpacity="0.3" />
                <ellipse cx="6.6" cy="4" rx="2" ry="3.9" transform="rotate(24 6.6 4)" fill="#fff" fillOpacity="0.3" />
                <path d="M4.5 0V8" stroke="#000" strokeOpacity="0.2" strokeWidth="0.9" />
                <path d="M0 8.2H9" stroke="#000" strokeOpacity="0.16" strokeWidth="0.8" />
              </pattern>
              {/* fuzzy outline, like yarn */}
              <filter id={ids.fuzz} x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
                <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
              </filter>
            </>
          )}
        </defs>

        <motion.g animate={bodyAnim} style={{ transformOrigin: "50px 90px" }}>
          <g mask={`url(#${ids.mask})`} filter={knit && size >= 56 ? `url(#${ids.fuzz})` : undefined}>
            <path d={body.d} fill={`url(#${ids.grad})`} />
            {knit && <path d={body.d} fill={`url(#${ids.knit})`} />}
            <path d={body.d} fill={`url(#${ids.sheen})`} />
          </g>
          {eyes === "solid" && eyeGroup}
        </motion.g>

        {state === "thinking" && !reduce && (
          <motion.circle
            r="3.6"
            fill={fill[0]}
            animate={{ cx: [84, 95, 84, 73, 84], cy: [4, -6, -16, -6, 4], opacity: [1, 0.8, 1, 0.8, 1] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
          />
        )}
        {state === "paused" && (
          <text x="80" y="6" fontSize="16" fontWeight="700" fill="currentColor" opacity="0.5" fontFamily="system-ui, sans-serif">
            z
          </text>
        )}
      </svg>
    </span>
  );
}
