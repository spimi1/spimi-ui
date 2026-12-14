"use client";

import { useEffect, useRef, type CSSProperties, type ElementType } from "react";

/**
 * FlexType: a kinetic headline where every letter is a live variable-font glyph.
 * Letters near the pointer swell in weight and width, letters far away relax to
 * thin; each letter rides its own spring, so a fast sweep leaves a travelling wave.
 * The line always fits its box exactly: advance widths are measured once per axis
 * sample into a lookup table, and every frame the other letters compensate in
 * width (a 1D solve over the lookup) instead of the line changing size. Nothing
 * reads layout inside the animation loop; letters are placed with transforms.
 */
export type FlexTypeAxes = {
  /** weight range [thin, heavy] */
  wght?: [number, number];
  /** width range [condensed, wide] */
  wdth?: [number, number];
  /** optical size range, follows the font size; `null` for fonts without opsz */
  opsz?: [number, number] | null;
};

export type FlexTypeProps = {
  /** the text; `\n` starts a new line, each line fits the width on its own */
  text?: string;
  as?: ElementType;
  /** CSS font-family of a variable font (CSS variables work) */
  fontFamily?: string;
  /** variable axes the letters move between (defaults suit Bricolage Grotesque) */
  axes?: FlexTypeAxes;
  /** pointer influence radius, in em of the font size */
  radius?: number;
  /** spring stiffness of each letter */
  stiffness?: number;
  /** spring damping of each letter (lower = more wobble) */
  damping?: number;
  /** 1 = letters near the pointer get wider, -1 = they condense while the rest widen */
  stretch?: number;
  /** max lean in degrees from pointer velocity */
  lean?: number;
  /** "width": font size fits the width, height follows; "box": fit inside the parent box; "none": use the CSS font size */
  fit?: "width" | "box" | "none";
  /** horizontal alignment when a line is narrower than the box */
  align?: "left" | "center" | "right";
  /** line height, unitless */
  lineHeight?: number;
  /** extra space between letters, in em */
  tracking?: number;
  color?: string;
  /** a simulated pointer sweeps a slow weight wave across the text while nobody points at it */
  idle?: boolean;
  /** pressing sends a heavy weight shockwave out from the pointer */
  pulse?: boolean;
  /** play the intro on mount or when scrolled into view */
  trigger?: "mount" | "in-view";
  /** change it to replay the intro */
  playKey?: string | number;
  /** delay between letters in the intro, ms */
  stagger?: number;
  className?: string;
  style?: CSSProperties;
};

// axis samples per letter for the advance lookup (bilinear in between)
const NW = 5;
const ND = 3;
// the pose the line is sized for: light weight, middle width
const REST = 0.3;
// angular speed of the idle sweep, rad/s
const SIM_W = 0.6;

type GState = { s: number; v: number; l: number; lv: number; p: number; pv: number };
type Glyph = {
  ch: string;
  el: HTMLElement;
  st: GState;
  delay: number;
  tgt: number;
  near: number;
  w: number;
  D: number;
  cx: number;
  fvs: string;
  tf: string;
  op: string;
};
type Line = {
  el: HTMLElement;
  gs: Glyph[];
  lut: Map<string, Float64Array>;
  opsz: number;
  R: number;
  base: number;
  cy: number;
  fs: number;
  left: number;
};
type Pulse = { x: number; y: number; t: number };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function splitLines(text: string): string[][] {
  return String(text ?? "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => [...l.trim()].slice(0, 48))
    .filter((l) => l.length > 0)
    .slice(0, 6);
}

export function FlexType({
  text = "Flex",
  as: Tag = "h2",
  fontFamily = "inherit",
  axes,
  radius = 0.55,
  stiffness = 170,
  damping = 19,
  stretch = 1,
  lean = 10,
  fit = "width",
  align = "center",
  lineHeight = 0.92,
  tracking = 0,
  color,
  idle = true,
  pulse = true,
  trigger = "mount",
  playKey,
  stagger = 60,
  className,
  style,
}: FlexTypeProps) {
  const rootRef = useRef<HTMLElement>(null);
  // spring state survives re-runs (text edits, axis changes) so nothing jumps
  const statesRef = useRef<GState[]>([]);
  // wall-clock start of the intro; null = not played yet
  const introRef = useRef<number | null>(null);
  const replayRef = useRef<() => void>(() => {});
  const kickRef = useRef<() => void>(() => {});
  const live = useRef({ radius, stiffness, damping, stretch, lean, idle, pulse });

  const wMin = num(axes?.wght?.[0], 200);
  const wMax = Math.max(wMin, num(axes?.wght?.[1], 800));
  const dMin = num(axes?.wdth?.[0], 75);
  const dMax = Math.max(dMin, num(axes?.wdth?.[1], 100));
  const oOn = axes?.opsz !== null;
  const oMin = num(axes?.opsz?.[0], 12);
  const oMax = Math.max(oMin, num(axes?.opsz?.[1], 96));
  const lh = clamp(num(lineHeight, 0.92), 0.6, 2);
  const track = clamp(num(tracking, 0), -0.2, 0.5);
  const stag = clamp(num(stagger, 60), 0, 400);

  // live knobs: read by the loop every frame, no restart
  useEffect(() => {
    live.current = {
      radius: clamp(num(radius, 0.55), 0.1, 4),
      stiffness: clamp(num(stiffness, 170), 10, 1200),
      damping: clamp(num(damping, 19), 1, 120),
      stretch: clamp(num(stretch, 1), -1, 1),
      lean: clamp(num(lean, 10), 0, 30),
      idle: idle !== false,
      pulse: pulse !== false,
    };
    kickRef.current();
  }, [radius, stiffness, damping, stretch, lean, idle, pulse]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const chars = splitLines(text);
    const wSpan = wMax - wMin;
    const dSpan = dMax - dMin;
    const sizer = root.querySelector<HTMLElement>(":scope > [data-ft-sizer]");
    const lineEls = [...root.querySelectorAll<HTMLElement>(":scope > [data-ft-line]")];
    const states = statesRef.current;
    const started = introRef.current !== null || reduce;

    let gi = 0;
    const lines: Line[] = lineEls.map((el, li) => ({
      el,
      gs: [...el.querySelectorAll<HTMLElement>(":scope > [data-ft-ch]")].map((sp, ci) => {
        const st = states[gi] ?? (states[gi] = { s: REST, v: 0, l: 0, lv: 0, p: started ? 1 : 0, pv: 0 });
        if (reduce) {
          st.s = REST;
          st.p = 1;
          st.v = st.l = st.lv = st.pv = 0;
        }
        const g: Glyph = {
          ch: chars[li]?.[ci] ?? sp.textContent ?? "",
          el: sp,
          st,
          delay: (gi * stag) / 1000,
          tgt: 0,
          near: 0,
          w: wMin,
          D: dMin,
          cx: 0,
          fvs: "",
          tf: "",
          op: "x",
        };
        gi++;
        return g;
      }),
      lut: new Map(),
      opsz: 0,
      R: 1,
      base: 16,
      cy: 0,
      fs: 0,
      left: 0,
    }));
    states.length = gi;
    if (!lines.length) return;
    const lastDelay = ((gi - 1) * stag) / 1000;

    const fvsOf = (w: number, d: number, o: number) =>
      `"wght" ${w.toFixed(1)}, "wdth" ${d.toFixed(2)}${oOn ? `, "opsz" ${o}` : ""}`;

    // advance widths (em) per character on an NW x ND grid of weight x width
    const cache = new Map<number, Map<string, Float64Array>>();
    const lutFor = (o: number, need: string[]) => {
      let m = cache.get(o);
      if (!m) cache.set(o, (m = new Map()));
      const miss = [...new Set(need)].filter((c) => !m!.has(c));
      if (miss.length) {
        const box = document.createElement("span");
        box.setAttribute("aria-hidden", "true");
        box.style.cssText =
          "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;font-size:100px;line-height:1;letter-spacing:0;font-kerning:none;white-space:pre";
        const els: HTMLElement[] = [];
        for (const c of miss)
          for (let i = 0; i < NW; i++)
            for (let j = 0; j < ND; j++) {
              const s = document.createElement("span");
              s.textContent = c;
              s.style.cssText = `position:absolute;left:0;top:0;font-variation-settings:${fvsOf(
                wMin + (wSpan * i) / (NW - 1),
                dMin + (dSpan * j) / (ND - 1),
                o,
              )}`;
              box.appendChild(s);
              els.push(s);
            }
        root.appendChild(box);
        let k = 0;
        for (const c of miss) {
          const t = new Float64Array(NW * ND);
          for (let i = 0; i < NW * ND; i++) t[i] = els[k++].getBoundingClientRect().width / 100;
          m.set(c, t);
        }
        box.remove();
      }
      return m;
    };

    const adv = (t: Float64Array | undefined, w: number, d: number) => {
      if (!t) return 0.5;
      const fw = wSpan > 0 ? clamp((w - wMin) / wSpan, 0, 1) * (NW - 1) : 0;
      const fd = dSpan > 0 ? clamp((d - dMin) / dSpan, 0, 1) * (ND - 1) : 0;
      const iw = Math.min(NW - 2, Math.floor(fw));
      const id = Math.min(ND - 2, Math.floor(fd));
      const tw = fw - iw;
      const td = fd - id;
      const a = t[iw * ND + id];
      const b = t[(iw + 1) * ND + id];
      const c = t[iw * ND + id + 1];
      const e = t[(iw + 1) * ND + id + 1];
      return (a + (b - a) * tw) * (1 - td) + (c + (e - c) * tw) * td;
    };

    const restWidth = (l: Line) => {
      const w = wMin + wSpan * REST;
      const d = dMin + dSpan * 0.5;
      let sum = track * (l.gs.length - 1);
      for (const g of l.gs) sum += adv(l.lut.get(g.ch), w, d);
      return Math.max(0.05, sum);
    };

    let W = 0;
    let H = 0;
    let ready = false;
    let pendingIntro = trigger === "mount" && !started;

    // sizes only: runs on resize and font load, never per frame
    const layout = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      if (W < 2) return;
      const cssFs = parseFloat(getComputedStyle(root).fontSize) || 16;
      for (const l of lines) {
        const cs = l.gs.map((g) => g.ch);
        let o = oOn ? oMax : -1;
        l.lut = lutFor(o, cs);
        l.R = restWidth(l);
        l.base = fit === "none" ? cssFs : W / l.R;
        if (oOn) {
          // optical size follows the size the line ends up at
          const o2 = clamp(Math.round(l.base), oMin, oMax);
          if (o2 !== o) {
            o = o2;
            l.lut = lutFor(o, cs);
            l.R = restWidth(l);
            if (fit !== "none") l.base = W / l.R;
          }
        }
        l.opsz = o;
      }
      let total = lines.reduce((a, l) => a + l.base * lh, 0);
      let top = 0;
      if (fit === "box" && H > 1) {
        if (total > H) {
          const k = H / total;
          for (const l of lines) l.base *= k;
          total = H;
        }
        top = (H - total) / 2;
      }
      for (const l of lines) {
        const h = l.base * lh;
        l.cy = top + h / 2;
        top += h;
        l.el.style.transform = `translate(0px,${l.cy.toFixed(2)}px)`;
      }
      if (sizer && fit !== "box") sizer.style.height = `${total.toFixed(2)}px`;
      ready = true;
      if (pendingIntro) {
        pendingIntro = false;
        startIntro();
      }
    };

    // pointer, in root-relative px; rect is cached and only re-read after scroll/resize
    const ptr = { cx: -1, cy: -1, x: 0, y: 0, in: false, vx: 0, lastX: NaN };
    let rect: DOMRect | null = null;
    const locate = () => {
      if (ptr.cx < 0) {
        ptr.in = false;
        return;
      }
      if (!rect) rect = root.getBoundingClientRect();
      ptr.x = ptr.cx - rect.left;
      ptr.y = ptr.cy - rect.top;
      const first = lines[0];
      const lastL = lines[lines.length - 1];
      const m = Math.max(...lines.map((l) => l.base)) * 0.5;
      ptr.in =
        ptr.x > -m &&
        ptr.x < rect.width + m &&
        ptr.y > first.cy - first.base * lh * 0.5 - m &&
        ptr.y < lastL.cy + lastL.base * lh * 0.5 + m;
    };

    const pulses: Pulse[] = [];
    let mReal = 0;
    let idleW = live.current.idle ? 1 : 0;
    let clock = 0;
    let autoPulseAt = 5;
    // simulated pointer phase: starts near the left end heading right, one offset per line
    const simPhase = (li: number) => clock * SIM_W + li * 1.25 - 1.25;

    // one simulation step + paint; dt = 0 just paints the current state
    const frame = (dt: number) => {
      const L = live.current;
      const now = performance.now();
      clock += dt;
      const introT = introRef.current === null ? -1 : (now - introRef.current) / 1000;
      const kReal = ptr.in ? 1 : 0;
      mReal += (kReal - mReal) * (1 - Math.exp(-dt * (ptr.in ? 7 : 1.6)));
      const kIdle = L.idle && !reduce ? 1 : 0;
      idleW += (kIdle - idleW) * (1 - Math.exp(-dt * 1.5));

      if (dt > 0) {
        if (ptr.in) {
          if (Number.isNaN(ptr.lastX)) ptr.lastX = ptr.x;
          const raw = (ptr.x - ptr.lastX) / dt;
          ptr.lastX = ptr.x;
          ptr.vx += (raw - ptr.vx) * (1 - Math.exp(-dt * 14));
        } else {
          ptr.lastX = NaN;
          ptr.vx *= Math.exp(-dt * 6);
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
          pulses[i].t += dt;
          if (pulses[i].t > 2.4) pulses.splice(i, 1);
        }
      }

      const r2 = 2 * L.radius * L.radius;
      const steps = dt > 0 ? Math.ceil(dt * 120) : 0;
      const h = steps ? dt / steps : 0;
      let busy = pulses.length > 0 || Math.abs(kReal - mReal) > 0.002 || Math.abs(kIdle - idleW) > 0.002;
      if (introT >= 0 && introT < lastDelay + 2.5) busy = true;

      for (let li = 0; li < lines.length; li++) {
        const l = lines[li];
        const fs0 = l.fs || l.base;
        const gs = l.gs;
        // simulated pointer: sweeps past both ends of the line and turns, one phase per line
        const amp = l.R / 2 + 0.2;
        const ph = simPhase(li);
        const simU = l.R / 2 + amp * Math.sin(ph);
        const simV = amp * SIM_W * Math.cos(ph);
        const dy = Math.max(0, Math.abs(ptr.y - l.cy) / fs0 - lh * 0.32);
        const vEm = mReal * (ptr.vx / fs0) + (1 - mReal) * idleW * simV;
        const leanT = -Math.tanh(vEm / 6) * L.lean;

        for (const g of gs) {
          const ex = g.cx / fs0;
          const dr = ex - ptr.x / fs0;
          const ds = ex - l.left / fs0 - simU;
          const near =
            mReal * Math.exp(-(dr * dr + dy * dy) / r2) + (1 - mReal) * idleW * Math.exp(-(ds * ds) / r2);
          let push = 0;
          for (const p of pulses) {
            const px = ex - p.x / fs0;
            const py = Math.max(0, Math.abs(p.y - l.cy) / fs0 - lh * 0.32);
            const d = Math.sqrt(px * px + py * py) - p.t * 4.2;
            push += 1.1 * Math.exp(-(d * d) / 0.22) * Math.exp(-p.t * 1.1);
          }
          g.near = near;
          g.tgt = Math.min(1.45, near + push);
          const st = g.st;
          const lt = leanT * (0.3 + 0.7 * near);
          for (let k = 0; k < steps; k++) {
            st.v += (L.stiffness * (g.tgt - st.s) - L.damping * st.v) * h;
            st.s += st.v * h;
            st.lv += (230 * (lt - st.l) - 13 * st.lv) * h;
            st.l += st.lv * h;
            if (introT >= g.delay) {
              st.pv += (95 * (1 - st.p) - 12 * st.pv) * h;
              st.p += st.pv * h;
            }
          }
          if (Math.abs(st.v) > 1e-3 || Math.abs(g.tgt - st.s) > 1e-3 || Math.abs(st.l - lt) > 0.01 || Math.abs(st.lv) > 0.01)
            busy = true;
          const sc = clamp(st.s, 0, 1);
          g.w = wMin + wSpan * sc;
          g.D = dMin + dSpan * (0.5 + L.stretch * (sc - 0.5));
        }

        // width compensation: shift every letter's width by c so the line keeps its rest width
        const lut = l.lut;
        const widthAt = (c: number) => {
          let t = track * (gs.length - 1);
          for (const g of gs) t += adv(lut.get(g.ch), g.w, clamp(g.D + c, dMin, dMax));
          return t;
        };
        let c = 0;
        let r = 1;
        if (dSpan > 0) {
          let lo = -dSpan;
          let hi = dSpan;
          const fLo = widthAt(lo);
          const fHi = widthAt(hi);
          if (fLo >= l.R) {
            c = lo;
            r = l.R / fLo;
          } else if (fHi <= l.R) {
            c = hi;
            r = l.R / fHi;
          } else {
            for (let i = 0; i < 18; i++) {
              const mid = (lo + hi) / 2;
              if (widthAt(mid) < l.R) lo = mid;
              else hi = mid;
            }
            c = (lo + hi) / 2;
          }
        } else {
          // no width axis: the residual goes into the size
          r = l.R / Math.max(0.05, widthAt(0));
        }

        // intro: letters arrive thin and condensed, the line grows from its anchor
        const fs = l.base * r;
        let A = track * (gs.length - 1);
        const advs: number[] = [];
        const ws: number[] = [];
        const ds: number[] = [];
        for (const g of gs) {
          const pc = clamp(g.st.p, 0, 1);
          const we = wMin + (g.w - wMin) * pc;
          const de = dMin + (clamp(g.D + c, dMin, dMax) - dMin) * pc;
          const a = adv(lut.get(g.ch), we, de);
          ws.push(we);
          ds.push(de);
          advs.push(a);
          // an arriving letter unfolds from a sliver, so it only claims part of its advance
          A += a * (0.15 + 0.85 * pc);
        }
        const widthPx = A * fs;
        l.left = align === "left" ? 0 : align === "right" ? W - widthPx : (W - widthPx) / 2;
        if (Math.abs(fs - l.fs) > 0.004) {
          l.fs = fs;
          l.el.style.fontSize = `${fs.toFixed(3)}px`;
        }
        let x = l.left / fs;
        for (let i = 0; i < gs.length; i++) {
          const g = gs[i];
          const st = g.st;
          const sx = 0.15 + 0.85 * clamp(st.p, 0, 1);
          const a = advs[i];
          g.cx = (x + (a * sx) / 2) * fs;
          const fvs = fvsOf(ws[i], ds[i], l.opsz);
          if (fvs !== g.fvs) {
            g.fvs = fvs;
            g.el.style.fontVariationSettings = fvs;
          }
          const sy = (0.6 + 0.4 * st.p) * (1 + 0.12 * Math.max(0, st.s - 1));
          // the box is scaled about its centre: shift so its left edge stays at x
          const tx = x - (a * (1 - sx)) / 2;
          const tf =
            sx < 0.9999
              ? `translate(${tx.toFixed(4)}em,-50%) skewX(${st.l.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`
              : `translate(${x.toFixed(4)}em,-50%) skewX(${st.l.toFixed(2)}deg) scaleY(${sy.toFixed(4)})`;
          if (tf !== g.tf) {
            g.tf = tf;
            g.el.style.transform = tf;
          }
          const op = st.p >= 0.45 ? "" : st.p <= 0 ? "0" : (st.p / 0.45).toFixed(3);
          if (op !== g.op) {
            g.op = op;
            g.el.style.opacity = op;
          }
          x += a * sx + track;
        }
      }

      // idle beat: now and then the simulated pointer presses too
      if (dt > 0 && L.idle && L.pulse && !reduce && mReal < 0.05) {
        if (clock > autoPulseAt) {
          autoPulseAt = clock + 6.5;
          const l = lines[0];
          const fs0 = l.fs || l.base;
          const u = l.R / 2 + (l.R / 2 + 0.2) * Math.sin(simPhase(0));
          pulses.push({ x: l.left + u * fs0, y: l.cy, t: 0 });
        }
      } else if (mReal >= 0.05) autoPulseAt = clock + 4;

      return busy || (L.idle && !reduce);
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    let disposed = false;
    const loop = (t: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      const keep = frame(dt);
      if (keep && visible && !disposed) raf = requestAnimationFrame(loop);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible && ready && !reduce && !disposed) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    };
    kickRef.current = wake;

    function startIntro() {
      introRef.current = performance.now();
      for (const l of lines) for (const g of l.gs) {
        g.st.p = 0;
        g.st.pv = 0;
      }
      if (ready) frame(0);
      wake();
    }
    replayRef.current = () => {
      if (reduce) return;
      startIntro();
    };

    const relayout = () => {
      if (disposed) return;
      layout();
      if (ready) {
        frame(0);
        wake();
      }
    };

    const onMove = (e: PointerEvent) => {
      ptr.cx = e.clientX;
      ptr.cy = e.clientY;
      locate();
      if (ptr.in) wake();
      else if (mReal > 0.002) wake();
    };
    const onDown = (e: PointerEvent) => {
      onMove(e);
      if (ptr.in && live.current.pulse && !reduce) {
        if (pulses.length > 4) pulses.shift();
        pulses.push({ x: ptr.x, y: ptr.y, t: 0 });
        wake();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        ptr.cx = -1;
        ptr.in = false;
        wake();
      }
    };
    const onGone = () => {
      ptr.cx = -1;
      ptr.in = false;
      wake();
    };
    const onScroll = () => {
      rect = null;
      if (ptr.cx >= 0) {
        locate();
        wake();
      }
    };
    const onResize = () => {
      rect = null;
    };

    relayout();
    const fonts = document.fonts;
    const onFonts = () => {
      cache.clear();
      relayout();
    };
    fonts?.ready.then(() => !disposed && onFonts());
    fonts?.addEventListener?.("loadingdone", onFonts);

    const ro = new ResizeObserver(() => {
      rect = null;
      const w = root.clientWidth;
      const hh = root.clientHeight;
      if (w === W && (fit !== "box" || hh === H)) return;
      relayout();
    });
    ro.observe(root);

    const io = new IntersectionObserver(
      ([en]) => {
        visible = en.isIntersecting;
        if (visible) {
          if (trigger === "in-view" && introRef.current === null && !reduce && en.intersectionRatio >= 0.2) startIntro();
          wake();
        } else {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { threshold: [0, 0.2] },
    );
    io.observe(root);

    const pe = { passive: true } as const;
    addEventListener("pointermove", onMove, pe);
    addEventListener("pointerdown", onDown, pe);
    addEventListener("pointerup", onUp, pe);
    addEventListener("blur", onGone);
    addEventListener("resize", onResize, pe);
    addEventListener("scroll", onScroll, { passive: true, capture: true });
    document.documentElement.addEventListener("pointerleave", onGone);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      fonts?.removeEventListener?.("loadingdone", onFonts);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("blur", onGone);
      removeEventListener("resize", onResize);
      removeEventListener("scroll", onScroll, { capture: true });
      document.documentElement.removeEventListener("pointerleave", onGone);
      kickRef.current = () => {};
      replayRef.current = () => {};
    };
  }, [text, fontFamily, wMin, wMax, dMin, dMax, oOn, oMin, oMax, fit, align, lh, track, trigger, stag]);

  // a new playKey replays the intro
  const lastKey = useRef(playKey);
  useEffect(() => {
    if (lastKey.current === playKey) return;
    lastKey.current = playKey;
    replayRef.current();
  }, [playKey]);

  const lines = splitLines(text);
  const label = lines.map((l) => l.join("")).join(" ");
  // pre-measure height guess (container units) so the box barely moves once measured
  const est = lines.reduce((a, l) => a + lh / Math.max(1, l.length * 0.56), 0);

  return (
    <Tag
      ref={rootRef}
      aria-label={label}
      className={className}
      style={{
        position: "relative",
        display: "block",
        margin: 0,
        width: "100%",
        height: fit === "box" ? "100%" : undefined,
        color,
        fontFamily,
        fontKerning: "none",
        containerType: "inline-size",
        ...style,
      }}
    >
      {fit !== "box" && (
        <span
          data-ft-sizer=""
          aria-hidden="true"
          style={{
            display: "block",
            height: fit === "none" ? `${(lines.length * lh).toFixed(3)}em` : `calc(100cqw * ${est.toFixed(4)})`,
          }}
        />
      )}
      {lines.map((l, li) => (
        <span
          key={li}
          data-ft-line=""
          aria-hidden="true"
          style={{ position: "absolute", left: 0, top: 0, lineHeight: lh, whiteSpace: "pre" }}
        >
          {l.map((c, ci) => (
            <span
              key={ci}
              data-ft-ch=""
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                display: "inline-block",
                whiteSpace: "pre",
                letterSpacing: 0,
                transformOrigin: "50% 74%",
                opacity: 0,
              }}
            >
              {c}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
}
