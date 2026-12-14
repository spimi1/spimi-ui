"use client";

import { Fragment, useLayoutEffect, useRef, type CSSProperties, type ElementType, type RefObject } from "react";

/**
 * ScatterType: kinetic type where every letter is a small physical tile in 3D.
 * Letters start scattered (seeded position, depth, rotation on three axes,
 * scale) and assemble into the line as the box scrolls into view. Each letter
 * rides its own slightly different spring, so a fast scroll lands them with
 * overlap and overshoot, scroll speed makes them flutter, and a fake light
 * shades each tile by its normal. The letters stay real DOM text (crisp at
 * any size); a darker stack of copies behind each one gives it thickness.
 */
export type ScatterTypeProps = {
  /** the headline; words wrap as whole words */
  text?: string;
  as?: ElementType;
  fontFamily?: string;
  fontWeight?: number;
  /** fill the parent box and scale the font so the text fits it (wrapping when that makes it bigger) */
  fit?: boolean;
  /** "assemble": letters come together and stay; "through": they assemble, then scatter out of the top */
  mode?: "assemble" | "through";
  /**
   * what drives it: "scroll" scrubs with scroll position, "in-view" plays a timed assemble when it enters
   * the viewport, "mount" plays it on mount, "loop" plays assemble, hold, scatter forever
   */
  trigger?: "scroll" | "in-view" | "mount" | "loop";
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /**
   * tall pinned track that holds the (sticky) text: progress then runs from the track's top reaching the top
   * of the viewport to its bottom reaching the bottom. Without it, progress runs from the text entering at the
   * bottom to leaving at the top.
   */
  target?: RefObject<HTMLElement | null>;
  /** manual progress 0-1, overrides scroll */
  progress?: number;
  /** change it to replay a timed trigger */
  playKey?: string | number;
  /** length of a timed assemble in ms */
  duration?: number;
  /** "scroll" only: after this many ms without scrolling it loops by itself (0 = never) */
  idle?: number;
  /** how far letters scatter, as a share of the box width */
  spread?: number;
  /** how deep letters scatter, as a multiple of the perspective distance */
  depth?: number;
  /** max scatter rotation per axis in degrees */
  rotation?: number;
  seed?: number;
  /** 0 = all letters move together, higher = more of a cascade */
  stagger?: number;
  /** letter colour (any CSS colour) */
  color?: string;
  /** strength of the fake lighting, 0-1 */
  shade?: number;
  /** tile thickness in em */
  thickness?: number;
  /** letters tilt toward the pointer and spin when pressed near */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

type Spring = { x: number; v: number };
type Letter = {
  el: HTMLElement;
  faces: HTMLElement[];
  cx: number;
  cy: number;
  r: number[]; // entry scatter randoms (re-rolled between loop cycles)
  q: number[]; // exit scatter, order, flutter, spin randoms
  inS: Spring;
  outS: Spring;
  tx: Spring;
  ty: Spring;
  tz: Spring;
  wx: Spring;
  wy: Spring;
  sp: Spring;
  spT: number;
  spAt: number;
  spDir: number;
  tf: string;
  col: string;
  iT: number;
  oT: number;
};

const P = "sct";
const CSS = `
.${P}-host{position:relative;perspective-origin:50% 50%}
.${P}-fit{display:flex;align-items:center;justify-content:center;width:100%;height:100%;margin:0}
.${P}-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.${P}-stage{position:relative;display:block;width:100%;transform-style:preserve-3d}
.${P}-w{display:inline-block;white-space:nowrap;transform-style:preserve-3d}
.${P}-l{position:relative;display:inline-block;transform-style:preserve-3d}
.${P}-f{display:block}
.${P}-b{position:absolute;left:0;top:0;width:100%;display:block;user-select:none;-webkit-user-select:none}
.${P}-sp{position:absolute;visibility:hidden;white-space:pre}
`;

// light from the upper left, in front (CSS y points down)
const LX = -0.46;
const LY = -0.62;
const LZ = 0.64;

function rand(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

// semi-implicit spring step; k = stiffness, z = damping ratio
function step(s: Spring, target: number, k: number, z: number, h: number) {
  s.v += (k * (target - s.x) - 2 * z * Math.sqrt(k) * s.v) * h;
  s.x += s.v * h;
}

function parseRgb(c: string): [number, number, number] | null {
  const m = c.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
  return m ? [+m[1], +m[2], +m[3]] : null;
}

const mix = (a: [number, number, number], b: number, t: number) =>
  `rgb(${Math.round(a[0] + (b - a[0]) * t)},${Math.round(a[1] + (b - a[1]) * t)},${Math.round(a[2] + (b - a[2]) * t)})`;

export function ScatterType({
  text = "Out of order",
  as: Tag = "h2",
  fontFamily = "inherit",
  fontWeight,
  fit = false,
  mode = "assemble",
  trigger = "scroll",
  root,
  target,
  progress,
  playKey,
  duration = 1600,
  idle = 0,
  spread = 1,
  depth = 1,
  rotation = 150,
  seed = 7,
  stagger = 0.6,
  color = "currentColor",
  shade = 0.7,
  thickness = 0.085,
  interactive = true,
  className,
  style,
}: ScatterTypeProps) {
  const hostRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLSpanElement>(null);
  const spaceRef = useRef<HTMLSpanElement>(null);

  // live params: the frame loop reads these every tick, so sliders apply without a restart
  const live = { mode, progress, duration, idle, spread, depth, rotation, seed, stagger, color, shade, interactive, fit, root, target };
  const pRef = useRef(live);
  useLayoutEffect(() => {
    pRef.current = live;
  });

  const words = text.split(/\s+/).filter(Boolean);
  const count = words.reduce((n, w) => n + Array.from(w).length, 0);
  // fewer copies per letter for long texts, keeps the layer count sane
  const layers = count <= 16 ? 8 : count <= 32 ? 5 : count <= 64 ? 3 : 2;

  useLayoutEffect(() => {
    const host = hostRef.current;
    const stage = stageRef.current;
    if (!host || !stage) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const els = [...stage.querySelectorAll<HTMLElement>(`.${P}-l`)];
    const wordEls = [...stage.querySelectorAll<HTMLElement>(`.${P}-w`)];
    const n = els.length;
    const sp = (): Spring => ({ x: 0, v: 0 });

    let curSeed = pRef.current.seed;
    let salt = 0;
    const roll = (i: number, s: number, k: number, len: number) => {
      const r = rand(Math.imul(s + 1, 7919) ^ Math.imul(i + 1, 104729) ^ Math.imul(k + 3, 1299709));
      for (let j = 0; j < 3; j++) r();
      return Array.from({ length: len }, r);
    };
    const L: Letter[] = els.map((el, i) => ({
      el,
      faces: [...el.children] as HTMLElement[],
      cx: 0,
      cy: 0,
      r: roll(i, curSeed, 0, 8),
      q: roll(i, curSeed, 1, 12),
      inS: sp(),
      outS: sp(),
      tx: sp(),
      ty: sp(),
      tz: sp(),
      wx: sp(),
      wy: sp(),
      sp: sp(),
      spT: 0,
      spAt: 0,
      spDir: 1,
      tf: "",
      col: "",
      iT: 0,
      oT: 0,
    }));
    // order of arrival: mostly left to right, loosened by randomness
    const orderIn = (l: Letter, i: number) => (n < 2 ? 0 : 0.55 * (i / (n - 1)) + 0.45 * l.r[7]);
    const orderOut = (l: Letter, i: number) => (n < 2 ? 0 : 0.5 * (1 - i / (n - 1)) + 0.5 * l.q[6]);

    let W = 1;
    let H = 1;
    let PERS = 1000;
    let fs = 16;

    const measure = () => {
      W = Math.max(1, host.clientWidth);
      H = Math.max(1, host.clientHeight);
      if (pRef.current.fit && wordEls.length) {
        // measure at 100px, then binary-search the largest size whose greedy wrap fits the box
        stage.style.fontSize = "100px";
        const ww = wordEls.map((w) => w.offsetWidth / 100);
        const sw = (spaceRef.current?.offsetWidth ?? 25) / 100;
        const lhRaw = parseFloat(getComputedStyle(stage).lineHeight);
        const lh = Number.isFinite(lhRaw) ? lhRaw / 100 : 1.1;
        const maxW = W * 0.96;
        const maxH = H * 0.9;
        const fits = (f: number) => {
          let lines = 1;
          let x = 0;
          for (const w of ww) {
            const wpx = w * f;
            if (wpx > maxW) return false;
            if (x === 0) x = wpx;
            else if (x + sw * f + wpx <= maxW) x += sw * f + wpx;
            else {
              lines++;
              x = wpx;
            }
          }
          return lines * lh * f <= maxH;
        };
        let lo = 6;
        let hi = 2400;
        for (let it = 0; it < 22; it++) {
          const mid = (lo + hi) / 2;
          if (fits(mid)) lo = mid;
          else hi = mid;
        }
        stage.style.fontSize = `${lo.toFixed(2)}px`;
      } else {
        stage.style.fontSize = "";
      }
      fs = parseFloat(getComputedStyle(stage).fontSize) || 16;
      PERS = Math.max(700, Math.max(W, H * 1.4) * 1.15);
      host.style.perspective = `${PERS.toFixed(0)}px`;
      const ox = stage.offsetLeft;
      const oy = stage.offsetTop;
      for (const l of L) {
        l.cx = ox + l.el.offsetLeft + l.el.offsetWidth / 2;
        l.cy = oy + l.el.offsetTop + l.el.offsetHeight / 2;
      }
    };
    measure();

    let base: [number, number, number] = [17, 17, 19];
    let side: [number, number, number] = [80, 80, 82];
    let lastColor = "";
    const resolveColor = (c: string) => {
      lastColor = c;
      stage.style.color = c;
      base = parseRgb(getComputedStyle(stage).color) ?? [17, 17, 19];
      const luma = (0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2]) / 255;
      // the edges of a dark tile catch light, the edges of a light tile fall into shadow
      const t = luma < 0.5 ? 0.3 : 0.38;
      const to = luma < 0.5 ? 255 : 0;
      side = [base[0] + (to - base[0]) * t, base[1] + (to - base[1]) * t, base[2] + (to - base[2]) * t];
    };
    resolveColor(pRef.current.color);

    // d = how much more (or less) the face points at the light than at rest
    const paint = (l: Letter, d: number, sh: number) => {
      const nf = l.faces.length - 1;
      const lit = clamp(0.5 + d * 0.9) * sh;
      const away = base[0] < 128 ? 0 : 255;
      for (let j = 0; j < nf; j++) {
        // deeper copies darker: reads as a lit edge falling off
        const depthK = (nf - j) / nf;
        l.faces[j].style.color = mix(side, away, 0.1 + depthK * 0.22 + (1 - lit) * 0.25);
      }
      l.faces[nf].style.color = d > 0 ? mix(base, 255, Math.min(1, d * 1.7) * sh * 0.62) : mix(base, 0, Math.min(1, -d * 0.9) * sh * 0.85);
    };

    const writeRest = () => {
      for (const l of L) {
        l.el.style.transform = "";
        paint(l, 0, clamp(pRef.current.shade));
      }
    };

    const ro = new ResizeObserver(() => measure());
    ro.observe(host);
    let alive = true;
    const remeasure = () => alive && measure();
    document.fonts?.ready.then(remeasure);
    document.fonts?.addEventListener?.("loadingdone", remeasure);

    if (reduce) {
      writeRest();
      return () => {
        alive = false;
        ro.disconnect();
        document.fonts?.removeEventListener?.("loadingdone", remeasure);
      };
    }

    // global assembled amount A and exit amount O
    const readScroll = () => {
      const p = pRef.current;
      const box = p.root?.current ?? null;
      const vp = box ? box.getBoundingClientRect() : { top: 0, height: innerHeight };
      const tg = p.target?.current;
      if (p.target && !tg) return Number.isNaN(lastRaw) ? 0 : lastRaw;
      if (tg) {
        const r = tg.getBoundingClientRect();
        return clamp((vp.top - r.top) / Math.max(1, r.height - vp.height));
      }
      const r = host.getBoundingClientRect();
      return clamp((vp.top + vp.height - r.top) / (r.height + vp.height));
    };
    const fromRaw = (raw: number) =>
      pRef.current.mode === "through"
        ? { A: clamp(raw / 0.42), O: clamp((raw - 0.58) / 0.42) }
        : { A: clamp(raw / 0.5), O: 0 };

    const HOLD = 1.8;
    const REST = 0.45;
    const loopAt = (t: number) => {
      const D = Math.max(0.3, pRef.current.duration / 1000);
      const S = D * 0.8;
      const T = D + HOLD + S + REST;
      const cyc = Math.floor(t / T);
      const u = t - cyc * T;
      let A = 0;
      if (u < D) A = u / D;
      else if (u < D + HOLD) A = 1;
      else if (u < D + HOLD + S) A = 1 - (u - D - HOLD) / S;
      return { A, cyc, hold: u >= D && u < D + HOLD ? u - D : -1 };
    };

    let started = trigger === "mount" || trigger === "loop";
    let startAt = performance.now();
    let looping = trigger === "loop";
    let loopT0 = performance.now();
    let lastRaw = NaN;
    let lastMove = -Infinity;
    let rolledCyc = -1;
    let knockCyc = -1;
    let prevA = 0;
    let prevO = 0;
    let vel = 0;

    const startLoop = (now: number, level: number, first: boolean) => {
      looping = true;
      const D = Math.max(0.3, pRef.current.duration / 1000);
      // open on a half-built word so the first frame already reads
      if (first && level < 0.05) level = 0.62;
      const phase = level >= 0.999 ? D : level * D;
      loopT0 = now - phase * 1000;
      rolledCyc = 0;
      knockCyc = -1;
    };

    const knock = (px: number, py: number, now: number) => {
      const R = Math.max(90, fs * 0.95);
      for (const l of L) {
        const d = Math.hypot(l.cx - px, l.cy - py);
        if (d > R || l.inS.x < 0.5) continue;
        if (Math.abs(l.spT - l.sp.x) > 90) continue;
        l.spAt = now + (d / R) * 170;
        l.spDir = l.cx >= px ? 1 : -1;
      }
    };

    const drive = (now: number, first: boolean) => {
      const p = pRef.current;
      if (trigger === "scroll") {
        if (typeof p.progress === "number") {
          looping = false;
          return fromRaw(clamp(p.progress));
        }
        const raw = readScroll();
        if (Number.isNaN(lastRaw)) lastRaw = raw;
        else if (Math.abs(raw - lastRaw) > 0.0004) {
          lastRaw = raw;
          lastMove = now;
          looping = false;
        }
        if (!looping && p.idle > 0 && now - lastMove > p.idle) {
          const cur = fromRaw(raw);
          startLoop(now, first ? cur.A - cur.O : prevA - prevO, first);
        }
        if (!looping) return fromRaw(raw);
      }
      if (looping) {
        const { A, cyc, hold } = loopAt((now - loopT0) / 1000);
        if (hold >= 0 && rolledCyc !== cyc) {
          // new scatter for the next cycle while the word is whole
          rolledCyc = cyc;
          salt++;
          L.forEach((l, i) => (l.r = roll(i, curSeed + salt * 31, 0, 8)));
        }
        if (hold > 0.75 && knockCyc !== cyc && L.length) {
          knockCyc = cyc;
          const l = L[Math.floor(rand(cyc * 13 + 5)() * L.length)];
          knock(l.cx, l.cy, now);
        }
        return { A, O: 0 };
      }
      if (!started) return { A: 0, O: 0 };
      return { A: clamp((now - startAt) / Math.max(1, p.duration)), O: 0 };
    };

    const ptr = { x: 0, y: 0, on: false };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const m = Math.max(80, fs);
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.on = ptr.x > -m && ptr.y > -m && ptr.x < r.width + m && ptr.y < r.height + m;
    };
    const onLeave = () => (ptr.on = false);
    const onDown = (e: PointerEvent) => {
      if (!pRef.current.interactive) return;
      const r = host.getBoundingClientRect();
      knock(e.clientX - r.left, e.clientY - r.top, performance.now());
    };

    const targets = (A: number, O: number, st: number) => {
      for (let i = 0; i < n; i++) {
        const l = L[i];
        l.iT = smooth(A * (1 + st) - st * orderIn(l, i));
        l.oT = smooth(O * (1 + st) - st * orderOut(l, i));
      }
    };

    let raf = 0;
    let last = performance.now();
    let visible = true;

    const render = () => {
      const p = pRef.current;
      if (p.color !== lastColor) resolveColor(p.color);
      const spr = p.spread;
      const sx = W * 0.5 * spr;
      const sy = Math.max(H, W * 0.42) * 0.36 * spr;
      const pull = Math.min(1, spr);
      const dep = p.depth;
      const rot = p.rotation;
      const sh = clamp(p.shade);
      for (let i = 0; i < n; i++) {
        const l = L[i];
        const { r, q } = l;
        const ein = 1 - l.inS.x;
        const eo = l.outS.x;
        // entry: anywhere in the box, partly crossing over other letters; some float forward, most sink deep
        const ex = (r[0] * 2 - 1) * sx - (l.cx - W / 2) * 0.55 * pull;
        const ey = (r[1] * 2 - 1) * sy - (l.cy - H / 2) * 0.4 * pull;
        const ez = r[2] < 0.16 ? (r[2] / 0.16) * PERS * 0.22 * Math.min(1, dep) : -Math.pow((r[2] - 0.16) / 0.84, 0.8) * dep * PERS * 1.4;
        // exit: up and out of the top of the box
        const xx = (q[0] * 2 - 1) * W * 0.28 * spr;
        const xy = -(l.cy + H * (0.5 + q[1] * 0.6)) * Math.max(0.35, pull);
        const xz = (q[2] * 2 - 1) * PERS * 0.45 * dep;
        const swoop = Math.sin(Math.PI * clamp(l.inS.x)) * (q[11] - 0.5) * fs * 0.8;
        const dx = ex * ein + xx * eo;
        const dy = ey * ein + xy * eo + swoop * ein;
        const dz = ez * ein + xz * eo + l.tz.x;
        const axis = q[9] < 0.5;
        const rx = (r[3] * 2 - 1) * rot * ein + (q[3] * 0.7 + 0.3) * rot * (q[10] < 0.5 ? -1 : 1) * eo + l.ty.x + l.wx.x + (axis ? l.sp.x : 0);
        const ry = (r[4] * 2 - 1) * rot * 1.15 * ein + (q[4] * 2 - 1) * rot * eo + l.tx.x + l.wy.x + (axis ? 0 : l.sp.x);
        const rz = (r[5] * 2 - 1) * rot * 0.45 * ein + (q[5] * 2 - 1) * rot * 0.4 * eo;
        const sc = Math.max(0.05, 1 + (0.7 + r[6] * 0.5 - 1) * ein);

        const still = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.05 && Math.abs(rx) + Math.abs(ry) + Math.abs(rz) < 0.02 && Math.abs(sc - 1) < 0.0005;
        const tf = still
          ? ""
          : `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,${dz.toFixed(2)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        if (tf !== l.tf) {
          l.tf = tf;
          l.el.style.transform = tf;
        }

        // fake lighting from the tile normal: n = Rx(Ry(0,0,1))
        const a = (rx * Math.PI) / 180;
        const b = (ry * Math.PI) / 180;
        const nx = Math.sin(b);
        const ny = -Math.cos(b) * Math.sin(a);
        const nz = Math.cos(b) * Math.cos(a);
        const d = nx * LX + ny * LY + nz * LZ - LZ;
        const q64 = Math.round(d * 48) / 48;
        const key = `${q64}|${sh}|${lastColor}`;
        if (key !== l.col) {
          l.col = key;
          paint(l, q64, sh);
        }
      }
    };

    const tick = (now: number, first = false) => {
      raf = 0;
      const dt = first ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = pRef.current;
      if (p.seed !== curSeed) {
        curSeed = p.seed;
        L.forEach((l, i) => {
          l.r = roll(i, curSeed + salt * 31, 0, 8);
          l.q = roll(i, curSeed, 1, 12);
        });
      }
      const { A, O } = drive(now, first);
      const st = Math.max(0, p.stagger);
      targets(A, O, st);
      if (dt > 0) {
        const v = (A - prevA + (O - prevO)) / dt;
        vel += (v - vel) * Math.min(1, dt * 9);
      }
      prevA = A;
      prevO = O;

      const R = Math.max(120, fs * 1.9);
      const flutter = clamp(vel, -4, 4);
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let i = 0; i < n; i++) {
        const l = L[i];
        const q = l.q;
        if (first) {
          l.inS.x = l.iT;
          l.outS.x = l.oT;
          continue;
        }
        if (l.spAt && now >= l.spAt) {
          l.spAt = 0;
          l.spT += 360 * l.spDir;
        }
        // pointer tilt: the tile turns its face toward the cursor and lifts
        let tX = 0;
        let tY = 0;
        let tZ = 0;
        if (p.interactive && ptr.on) {
          const ddx = ptr.x - l.cx;
          const ddy = ptr.y - l.cy;
          const dd = Math.hypot(ddx, ddy);
          const f = smooth(1 - dd / R) * clamp(l.inS.x) * (1 - clamp(l.outS.x));
          if (f > 0) {
            const near = Math.min(1, dd / (R * 0.22));
            tX = (ddx / (dd + 1e-3)) * 30 * f * near;
            tY = -(ddy / (dd + 1e-3)) * 30 * f * near;
            tZ = fs * 0.22 * f;
          }
        }
        const kIn = 70 * (0.7 + q[8] * 0.65);
        for (let s = 0; s < steps; s++) {
          step(l.inS, l.iT, kIn, 0.52, h);
          step(l.outS, l.oT, kIn * 0.8, 0.7, h);
          step(l.tx, tX, 150, 0.48, h);
          step(l.ty, tY, 150, 0.48, h);
          step(l.tz, tZ, 150, 0.6, h);
          // scroll speed bends the tiles; a loose spring makes them flutter back
          step(l.wx, flutter * 13 * (q[7] * 2 - 1), 55, 0.22, h);
          step(l.wy, flutter * 16 * (q[9] * 2 - 1), 55, 0.22, h);
          step(l.sp, l.spT, 60, 0.42, h);
        }
        if (l.spT !== 0 && Math.abs(l.sp.x - l.spT) < 0.4 && Math.abs(l.sp.v) < 2) {
          l.sp.x = l.sp.v = l.spT = 0; // a full turn looks like no turn
        }
      }
      render();
      if (visible) raf = requestAnimationFrame((t) => tick(t));
    };

    // first frame on the next rAF (still before paint): parent refs such as `target` are attached by then
    raf = requestAnimationFrame((t) => tick(t, true));

    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && trigger === "in-view" && !started) {
        started = true;
        startAt = performance.now();
      }
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame((t) => tick(t));
      } else if (!visible) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    io.observe(host);
    addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", remeasure);
      removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
    };
  }, [text, layers, trigger, playKey, fit]);

  let li = 0;
  const back = Array.from({ length: layers }, (_, k) => k);
  return (
    <Tag
      ref={hostRef}
      className={[`${P}-host`, fit ? `${P}-fit` : "", className].filter(Boolean).join(" ")}
      style={{ fontFamily, fontWeight, ...style }}
    >
      <style href={`${P}-css`} precedence="default">
        {CSS}
      </style>
      <span className={`${P}-sr`}>{text}</span>
      <span ref={stageRef} className={`${P}-stage`} aria-hidden="true" style={{ textAlign: "center" }}>
        <span ref={spaceRef} className={`${P}-sp`}>
          {" "}
        </span>
        {words.map((w, wi) => (
          <Fragment key={wi}>
            {wi > 0 ? " " : null}
            <span className={`${P}-w`}>
              {Array.from(w).map((ch) => (
                <span key={li++} className={`${P}-l`} style={{ transformOrigin: `50% 50% ${(-thickness / 2).toFixed(3)}em` }}>
                  {back.map((k) => (
                    <span
                      key={k}
                      className={`${P}-b`}
                      style={{ transform: `translateZ(${(-thickness * (layers - k) / layers).toFixed(3)}em)` }}
                    >
                      {ch}
                    </span>
                  ))}
                  <span className={`${P}-f`}>{ch}</span>
                </span>
              ))}
            </span>
          </Fragment>
        ))}
      </span>
    </Tag>
  );
}
