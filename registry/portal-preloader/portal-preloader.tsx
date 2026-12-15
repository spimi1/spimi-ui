"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * PortalPreloader: a giant heavy counter rolls 000 → 100. At 100 the counter of
 * the last "0" opens as a real window onto the content, and the camera dives
 * through it: the whole overlay is an SVG that scales around that hole until the
 * hole is bigger than the frame. Everything stays vector, so it is crisp at 40×.
 */
export type PortalPreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over `tasks`. */
  progress?: number;
  /** Promises to wait for; progress is the share of them that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires when the hole opens (start entrance animations underneath here). */
  onReveal?: () => void;
  /** Fires once the overlay has unmounted and the content has settled. */
  onDone?: () => void;
  /** Shortest count in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = wait forever). */
  timeout?: number;
  /** Small caption and screen-reader label. */
  label?: string;
  /** Counter colour. */
  ink?: string;
  /** Overlay background until the reveal. */
  background?: string;
  /** Dive through the last zero (true) or lift the overlay with a simple wipe (false). */
  zoom?: boolean;
  /** Digit columns, 2–5. The counter runs to 1 followed by zeros (3 → 100, 4 → 1000). */
  digits?: number;
  /** Cover the whole window (position: fixed) instead of the component's own box. */
  fixed?: boolean;
  /** Content revealed underneath. It is wrapped in a div that takes a short camera settle at the end. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const FONT = `"Arial Black","Helvetica Neue",Helvetica,Arial,system-ui,sans-serif`;
const TRACK = 0.95; // column pitch as a share of the widest digit: tight tracking

// will-change on the svg: its own layer gets greyscale antialiasing (no LCD colour fringes on the giant glyphs)
const CSS = `
.ppl{position:absolute;inset:0;z-index:20;overflow:hidden}
.ppl:not([data-ready]){background:var(--ppl-bg)}
.ppl[data-fixed]{position:fixed;z-index:200}
.ppl svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:hidden;will-change:transform}
.ppl-t{font-family:${FONT};font-weight:900;font-variant-numeric:tabular-nums lining-nums}
.ppl-l{position:absolute;left:clamp(14px,3.2%,40px);bottom:clamp(12px,3.6%,36px);display:flex;gap:10px;align-items:center;
  font:600 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;letter-spacing:.18em;
  text-transform:uppercase;white-space:nowrap;opacity:.62}
.ppl-l i{display:block;width:18px;height:1px;background:currentColor}
`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const inOutQuart = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const f2 = (v: number) => v.toFixed(2);

/** Glyph geometry in em, measured from whatever font actually rendered. */
type Glyphs = {
  adv: number; // widest digit advance
  top: number; // max ascent of the digits
  bottom: number; // max descent of the digits
  hole: {
    d: string; // counter outline of "0", origin = advance centre on the baseline
    cx: number;
    cy: number;
    pad: number; // dilation under the ring, so no background sliver survives at the hole's edge
    ray: (ux: number, uy: number) => number; // distance from the hole centre to its edge along a direction
  };
};

// Renders "0" on a canvas in the same font stack and flood-fills its counter.
// Works for any OS font; falls back to an ellipse if the zero has no closed counter.
function measureGlyphs(): Glyphs {
  const S = 260;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const setFont = () => {
    ctx.font = `900 ${S}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
  };
  setFont();
  let adv = 0;
  let top = 0;
  let bottom = 0;
  for (let d = 0; d < 10; d++) {
    const m = ctx.measureText(String(d));
    adv = Math.max(adv, m.width);
    top = Math.max(top, m.actualBoundingBoxAscent);
    bottom = Math.max(bottom, m.actualBoundingBoxDescent);
  }
  const z = ctx.measureText("0");
  const L = z.actualBoundingBoxLeft;
  const R = z.actualBoundingBoxRight;
  const A = z.actualBoundingBoxAscent;
  const D = z.actualBoundingBoxDescent;
  const pad = 6;
  const w = Math.ceil(L + R) + pad * 2;
  const h = Math.ceil(A + D) + pad * 2;
  c.width = w;
  c.height = h;
  setFont();
  const ox = pad + L;
  const oy = pad + A;
  ctx.fillStyle = "#000";
  ctx.fillText("0", ox, oy);
  const px = ctx.getImageData(0, 0, w, h).data;
  const ink = (x: number, y: number) => px[(y * w + x) * 4 + 3] >= 128;

  const fallback = (): Glyphs["hole"] => {
    const cx = (R - L) / 2 / S;
    const cy = -(A - D) / 2 / S;
    const rx = ((L + R) / S) * 0.16;
    const ry = ((A + D) / S) * 0.3;
    return {
      d: `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`,
      cx,
      cy,
      pad: 0,
      ray: (ux, uy) => 1 / Math.hypot(ux / rx, uy / ry),
    };
  };

  // seed: the glyph box centre, or the nearest empty pixel to it
  let sx = Math.round(ox + (R - L) / 2);
  let sy = Math.round(oy - (A - D) / 2);
  if (ink(sx, sy)) {
    let found = false;
    for (let r = 1; r < w * 0.2 && !found; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]])
        if (!ink(sx + dx, sy + dy)) {
          sx += dx;
          sy += dy;
          found = true;
          break;
        }
    if (!found) return { adv: adv / S, top: top / S, bottom: bottom / S, hole: fallback() };
  }
  const hole = new Uint8Array(w * h);
  const stack = [sx + sy * w];
  hole[sx + sy * w] = 1;
  let leak = false;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
      leak = true;
      break;
    }
    for (const j of [i - 1, i + 1, i - w, i + w])
      if (!hole[j] && px[j * 4 + 3] < 128) {
        hole[j] = 1;
        stack.push(j);
      }
  }
  if (leak) return { adv: adv / S, top: top / S, bottom: bottom / S, hole: fallback() };

  let y0 = h;
  let y1 = 0;
  let x0 = w;
  let x1 = 0;
  const minX = new Int32Array(h).fill(-1);
  const maxX = new Int32Array(h).fill(-1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (hole[x + y * w]) {
        if (minX[y] < 0) minX[y] = x;
        maxX[y] = x;
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
  const hx = (x0 + x1 + 1) / 2;
  const hy = (y0 + y1 + 1) / 2;
  // ring thickness at the hole's middle row, to size the dilation
  const my = Math.round(hy);
  let ring = 0;
  for (let x = minX[my] - 1; x >= 0 && ink(x, my); x--) ring++;

  // outline: left edges top → bottom, right edges bottom → top
  const pts: string[] = [];
  const P = (x: number, y: number) => `${((x - ox) / S).toFixed(4)} ${((y - oy) / S).toFixed(4)}`;
  const rows: number[] = [];
  for (let y = y0; y <= y1; y += 2) if (minX[y] >= 0) rows.push(y);
  if (rows[rows.length - 1] !== y1) rows.push(y1);
  rows.forEach((y, k) => pts.push((k ? "L" : "M") + P(minX[y], y + (k === 0 ? 0 : k === rows.length - 1 ? 1 : 0.5))));
  for (let k = rows.length - 1; k >= 0; k--) {
    const y = rows[k];
    pts.push("L" + P(maxX[y] + 1, y + (k === 0 ? 0 : k === rows.length - 1 ? 1 : 0.5)));
  }
  const ray = (ux: number, uy: number) => {
    let t = 0;
    for (;;) {
      const x = Math.round(hx + ux * (t + 0.5));
      const y = Math.round(hy + uy * (t + 0.5));
      if (x < 0 || y < 0 || x >= w || y >= h || !hole[x + y * w]) return t / S;
      t += 0.5;
    }
  };
  return {
    adv: adv / S,
    top: top / S,
    bottom: bottom / S,
    hole: { d: pts.join("") + "Z", cx: (hx - ox) / S, cy: (hy - oy) / S, pad: (ring * 0.45) / S, ray },
  };
}

// exit timeline, ms
const BREATH = 230; // hole opens, the counter pulls back a touch
const DIVE = 980; // expo-in dive through the hole
const SETTLE = 520; // the content behind lands with a small overshoot
const WIPE = 820;
const PUSH = 0.05; // how much the content behind grows during the dive

export function PortalPreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1800,
  timeout = 10000,
  label = "Loading",
  ink = "#0e0e10",
  background = "#ececed",
  zoom = true,
  digits = 3,
  fixed = false,
  children,
  className,
  style,
}: PortalPreloaderProps) {
  const uid = "ppl" + useId().replace(/[^\w-]/g, "");
  const n = Math.max(2, Math.min(5, Math.round(Number(digits)) || 3));
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);
  const [done, setDone] = useState(false);
  // live props for the animation loop, which is set up once
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout, zoom });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout, zoom };
  });

  useEffect(() => {
    if (!tasks) {
      work.current = { done: 0, total: 0, active: false };
      return;
    }
    const st = { done: 0, total: tasks.length, active: true };
    work.current = st;
    let on = true;
    for (const p of tasks)
      Promise.resolve(p)
        .catch(() => {})
        .then(() => {
          if (on) st.done++;
        });
    return () => {
      on = false;
    };
  }, [tasks]);

  useEffect(() => {
    const el = overlay.current;
    const wrap = stage.current;
    const root = wrap?.parentElement;
    if (!el || !wrap || !root) return;
    const rootOverflow = root.style.overflow;
    const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
    const svg = q<SVGSVGElement>("svg");
    const zg = q<SVGGElement>("[data-zoom]");
    const glyphs = q<SVGGElement>("[data-glyphs]");
    const inkUse = q<SVGUseElement>("[data-ink]");
    const hint = q<SVGUseElement>("[data-hint]");
    const holeEl = q<SVGPathElement>("[data-hole]");
    const mask = q<SVGMaskElement>("mask");
    const big = Array.from(el.querySelectorAll<SVGRectElement>("[data-big]"));
    const cap = q<HTMLElement>(".ppl-l");
    const cols = Array.from(el.querySelectorAll<SVGGElement>("[data-col]")).map((g) => ({
      clip: el.querySelector<SVGRectElement>(`#${g.dataset.col} rect`)!,
      a: g.children[0] as SVGGElement,
      b: g.children[1] as SVGGElement,
      ta: g.children[0].firstElementChild as SVGTextElement,
      tb: g.children[1].firstElementChild as SVGTextElement,
      q: 0, // roll position in digits, only ever grows
      qT: 0,
      v: 0,
      digit: 0,
      e: 1, // entrance offset in pitches, springs to 0
      ev: 0,
      shownA: "0",
      shownB: "1",
    }));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const maxVal = 10 ** (n - 1);
    const t0 = performance.now();
    let raf = 0;
    let finished = false;
    let visible = true;
    let fadeT = 0;

    const target = () => {
      const o = live.current;
      if (o.timeout > 0 && performance.now() - t0 > o.timeout) return 1;
      if (typeof o.progress === "number") return clamp01(o.progress);
      const w = work.current;
      return w.active ? (w.total ? w.done / w.total : 1) : 1;
    };
    let ariaNow = -1;
    const aria = (p: number) => {
      const v = Math.round(p * 100);
      if (v !== ariaNow) el.setAttribute("aria-valuenow", String((ariaNow = v)));
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      wrap.style.transform = "";
      wrap.style.transformOrigin = "";
      root.style.overflow = rootOverflow;
      live.current.onDone?.();
      setGone(true);
      setDone(true);
    };

    const G = measureGlyphs();
    holeEl.setAttribute("d", G.hole.d);
    holeEl.setAttribute("stroke-width", String(G.hole.pad * 2));

    // layout in px; the overlay box is measured live so a resize mid-load keeps everything in place
    let W = 0;
    let H = 0;
    const L = { fs: 0, cy: 0, bOff: 0, pitch: 0, colX: [] as number[], hx: 0, hy: 0, sEnd: 30 };
    const layout = () => {
      W = el.clientWidth;
      H = el.clientHeight;
      if (!W || !H) return;
      const capH = G.top + G.bottom;
      const step = G.adv * TRACK;
      const fs = Math.min((W * 0.9) / (n * step), (H * 0.6) / capH);
      L.fs = fs;
      L.cy = H * 0.5;
      L.bOff = ((G.top - G.bottom) / 2) * fs;
      L.pitch = capH * fs * 1.3;
      const x0 = (W - n * step * fs) / 2 + (step * fs) / 2;
      L.colX = cols.map((_, i) => x0 + i * step * fs);
      const last = L.colX[n - 1];
      L.hx = last + G.hole.cx * fs;
      L.hy = L.cy + L.bOff + G.hole.cy * fs;
      // the dive ends with the hole centred: scale until every frame corner sits inside the counter
      let s = 1;
      for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [0, H / 2]]) {
        const dx = x - W / 2;
        const dy = y - H / 2;
        const d = Math.hypot(dx, dy);
        s = Math.max(s, d / Math.max(1e-3, G.hole.ray(dx / d, dy / d) * fs));
      }
      L.sEnd = s * 1.12;

      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      for (const r of big) {
        r.setAttribute("x", String(-W));
        r.setAttribute("y", String(-H));
        r.setAttribute("width", String(W * 3));
        r.setAttribute("height", String(H * 3));
      }
      mask.setAttribute("x", String(-W));
      mask.setAttribute("y", String(-H));
      mask.setAttribute("width", String(W * 3));
      mask.setAttribute("height", String(H * 3));
      glyphs.setAttribute("font-size", f2(fs));
      const half = (step * fs) / 2;
      cols.forEach((c, i) => {
        c.clip.setAttribute("x", f2(L.colX[i] - half * 1.06));
        c.clip.setAttribute("width", f2(half * 2.12));
        c.clip.setAttribute("y", f2(L.cy - (capH * fs) / 2 - fs * 0.04));
        c.clip.setAttribute("height", f2(capH * fs + fs * 0.08));
      });
      holeEl.setAttribute("transform", `translate(${f2(last)} ${f2(L.cy + L.bOff)}) scale(${fs.toFixed(3)})`);
    };
    layout();
    el.dataset.ready = "";
    const ro = new ResizeObserver(layout);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(el);

    const drawCols = () => {
      cols.forEach((c, i) => {
        const fl = Math.floor(c.q);
        const fr = c.q - fl;
        const A = String(((fl % 10) + 10) % 10);
        const B = String((((fl + 1) % 10) + 10) % 10);
        if (A !== c.shownA) c.ta.textContent = c.shownA = A;
        if (B !== c.shownB) c.tb.textContent = c.shownB = B;
        // stretch with speed: the cheap, crisp version of motion blur
        const sy = 1 + Math.min(0.32, Math.abs(c.v + c.ev * 0.6) * 0.02);
        const base = L.cy + c.e * L.pitch;
        const x = f2(L.colX[i]);
        c.a.setAttribute("transform", `translate(${x} ${f2(base - fr * L.pitch)}) scale(1 ${sy.toFixed(3)}) translate(0 ${f2(L.bOff)})`);
        c.b.setAttribute("transform", `translate(${x} ${f2(base + (1 - fr) * L.pitch)}) scale(1 ${sy.toFixed(3)}) translate(0 ${f2(L.bOff)})`);
      });
    };

    type Phase = "load" | "exit" | "settle";
    let phase: Phase = "load";
    let ps = t0;
    let last = t0;
    let shown = 0;
    let hintK = 0;
    let wipe = false;
    // roll spring: quick, a hair underdamped so each digit lands with a tiny bounce
    const K = 560;
    const C = 2 * 0.6 * Math.sqrt(K);
    const KE = 240;
    const CE = 2 * 0.62 * Math.sqrt(KE);

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (phase === "load") {
        const goal = Math.min(target(), (now - t0) / live.current.minDuration);
        shown = Math.max(shown, shown + (goal - shown) * (1 - Math.exp(-dt / 0.2)));
        if (goal >= 1 && shown > 0.997) shown = 1;
        aria(shown);
        const val = shown >= 1 ? maxVal : Math.min(maxVal - 1, Math.floor(shown * maxVal));
        cols.forEach((c, i) => {
          const d = Math.floor(val / 10 ** (n - 1 - i)) % 10;
          if (d !== c.digit) {
            c.qT += (d - c.digit + 10) % 10;
            c.digit = d;
          }
        });
        // the last few percent: the digits go faintly see-through
        hintK = smooth(0.84, 1, shown) * 0.24;
      }

      let settled = true;
      cols.forEach((c, i) => {
        if (reduce) {
          c.q = c.qT;
          c.v = c.e = c.ev = 0;
          return;
        }
        const h = dt / 4;
        const go = now - t0 > 140 + i * 80;
        for (let k = 0; k < 4; k++) {
          c.v += (K * (c.qT - c.q) - C * c.v) * h;
          c.q += c.v * h;
          if (go) {
            c.ev += (KE * -c.e - CE * c.ev) * h;
            c.e += c.ev * h;
          }
        }
        if (Math.abs(c.qT - c.q) > 0.004 || Math.abs(c.v) > 0.08 || Math.abs(c.e) > 0.004 || Math.abs(c.ev) > 0.08) settled = false;
      });

      if (phase === "load" && shown >= 1 && settled) {
        cols.forEach((c) => {
          c.q = c.qT;
          c.v = 0;
          c.e = 0;
          c.ev = 0;
        });
        phase = "exit";
        ps = now;
        wipe = !live.current.zoom;
        if (reduce) {
          // reduced motion: no roll, no dive, a short fade
          live.current.onReveal?.();
          drawCols();
          el.style.transition = "opacity .22s";
          el.style.opacity = "0";
          cancelAnimationFrame(raf);
          fadeT = window.setTimeout(finish, 240);
          return;
        }
        // the content behind scales around the frame centre, where the hole ends up
        const r = el.getBoundingClientRect();
        const s = wrap.getBoundingClientRect();
        root.style.overflow = "clip";
        wrap.style.transformOrigin = `${f2(r.left + r.width / 2 - s.left)}px ${f2(r.top + r.height / 2 - s.top)}px`;
        live.current.onReveal?.();
      }

      if (phase === "exit") {
        const t = now - ps;
        if (wipe) {
          const k = inOutQuart(clamp01(t / WIPE));
          if (visible) {
            el.style.clipPath = `inset(0 0 ${f2(k * 100)}% 0)`;
            zg.setAttribute("transform", `translate(0 ${f2(-H * 0.14 * outCubic(clamp01(t / WIPE)))})`);
            hint.setAttribute("opacity", "0");
            inkUse.setAttribute("opacity", "1");
            cap.style.opacity = String(0.62 * (1 - k));
          }
          if (k >= 1) {
            cancelAnimationFrame(raf);
            finish();
          }
          return;
        }
        const a = outCubic(clamp01(t / BREATH));
        hintK = hintK * (1 - a);
        const pan = inOutCubic(clamp01(t / (BREATH + DIVE * 0.7)));
        const k = clamp01((t - BREATH) / DIVE);
        const f = (2 ** (5.4 * k) - 1) / (2 ** 5.4 - 1); // expo in
        const s0 = 0.965;
        const s = t < BREATH ? 1 - (1 - s0) * a : Math.exp(lerp(Math.log(s0), Math.log(L.sEnd), f));
        const fx = lerp(L.hx, W / 2, pan);
        const fy = lerp(L.hy, H / 2, pan);
        if (visible) {
          zg.setAttribute("transform", `translate(${f2(fx)} ${f2(fy)}) scale(${s.toFixed(4)}) translate(${f2(-L.hx)} ${f2(-L.hy)})`);
          holeEl.setAttribute("opacity", a.toFixed(3));
          cap.style.opacity = String(0.62 * (1 - a));
          // the world behind drifts towards the camera too, slower than the counter (it is further away)
          wrap.style.transform = `scale(${(1 + PUSH * f).toFixed(4)})`;
        }
        if (k >= 1) {
          phase = "settle";
          ps = now;
          setGone(true);
        }
      } else if (phase === "settle") {
        const t = (now - ps) / 1000;
        // landing: the content eases back to rest; never below 1, so its edges stay out of frame
        const cs = 1 + PUSH * (1 - outCubic(clamp01(t / (SETTLE / 1000))));
        wrap.style.transform = `scale(${cs.toFixed(4)})`;
        if (now - ps >= SETTLE) {
          cancelAnimationFrame(raf);
          finish();
        }
        return;
      }

      if (!visible) return;
      drawCols();
      hint.setAttribute("opacity", Math.min(1, hintK * 3).toFixed(3));
      inkUse.setAttribute("opacity", (1 - hintK).toFixed(3));
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fadeT);
      ro.disconnect();
      io.disconnect();
      wrap.style.transform = "";
      root.style.overflow = rootOverflow;
    };
  }, [n]);

  const cols = Array.from({ length: n }, (_, i) => `${uid}c${i}`);

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      <div ref={stage} style={{ height: "100%" }}>
        {children}
      </div>
      {!gone && (
        <div
          ref={overlay}
          className="ppl"
          data-fixed={fixed ? "" : undefined}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          style={{ color: ink, "--ppl-bg": background } as CSSProperties}
        >
          <style>{CSS}</style>
          <svg aria-hidden="true" preserveAspectRatio="none">
            <defs>
              {cols.map((id) => (
                <clipPath key={id} id={id} clipPathUnits="userSpaceOnUse">
                  <rect />
                </clipPath>
              ))}
              <g id={`${uid}d`} data-glyphs className="ppl-t" textAnchor="middle" fontFamily={FONT} fontWeight={900}>
                {cols.map((id) => (
                  <g key={id} data-col={id} clipPath={`url(#${id})`}>
                    <g>
                      <text>0</text>
                    </g>
                    <g>
                      <text>1</text>
                    </g>
                  </g>
                ))}
              </g>
              <mask id={`${uid}m`} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
                <rect data-big fill="#fff" />
                <use href={`#${uid}d`} data-hint fill="#000" opacity="0" />
                <path data-hole fill="#000" stroke="#000" strokeLinejoin="round" opacity="0" />
              </mask>
            </defs>
            <g data-zoom>
              <rect data-big fill={background} mask={`url(#${uid}m)`} />
              <use href={`#${uid}d`} data-ink fill={ink} />
            </g>
          </svg>
          <span className="ppl-l" aria-hidden="true">
            <i />
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
