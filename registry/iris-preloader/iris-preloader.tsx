"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * IrisPreloader: a camera iris of curved metal blades covers the page. It starts
 * as a pinhole and opens with load progress, so the real content shows through
 * the aperture. At 100% the iris cocks, springs fully open with a twist and an
 * overshoot, then the blades slide out past the frame.
 */
export type IrisPreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over `tasks`. */
  progress?: number;
  /** Promises to wait for; progress is the share of them that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires when the iris snaps open (start entrance animations underneath here). */
  onReveal?: () => void;
  /** Fires once the blades are gone and the overlay has unmounted. */
  onDone?: () => void;
  /** Shortest load in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = wait forever). */
  timeout?: number;
  /** Text engraved above the aperture and read to screen readers. */
  label?: string;
  /** Number of blades (5–16). */
  blades?: number;
  /** Blade metal colour; highlights and shadows are derived from it. */
  metal?: string;
  /** Edge highlight, tick ring and readout colour. */
  rim?: string;
  /** How far the whole iris twists as it snaps open, in degrees. */
  rotation?: number;
  /** Tone the blades fall off into towards the frame edges. */
  background?: string;
  /** Cover the whole window (position: fixed) instead of the component's own box. */
  fixed?: boolean;
  /** Content revealed through the aperture. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.irp{position:absolute;inset:0;z-index:20;overflow:hidden;transition:opacity .22s ease-out}
.irp[data-fixed]{position:fixed;z-index:200}
.irp canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.irp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

const FONT = 'ui-monospace,"SF Mono","Cascadia Mono","JetBrains Mono",Consolas,monospace';
const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inQuart = (t: number) => t ** 4;

// timeline of the exit, ms
const COCK = 150; // the iris pinches shut a touch, like a shutter being cocked
const OPEN_K = 175; // spring to fully open: underdamped, ~18% overshoot
const OPEN_Z = 0.47;
const SLIDE_AT = COCK + 420; // then the blades slide out past the frame
const SLIDE = 430;

type RGB = [number, number, number];

export function IrisPreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1600,
  timeout = 10000,
  label = "Loading",
  blades = 9,
  metal = "#55555b",
  rim = "#f2f2f4",
  rotation = 50,
  background = "#0b0b0c",
  fixed = false,
  children,
  className,
  style,
}: IrisPreloaderProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // live props for the loop, which is set up once
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout, label, blades, metal, rim, rotation, background });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout, label, blades, metal, rim, rotation, background };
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
    const cv = el?.querySelector("canvas");
    const ctx = cv?.getContext("2d");
    if (!el || !cv || !ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    let finished = false;

    // any CSS colour -> rgb, through a 1×1 canvas
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const cache = new Map<string, RGB>();
    const rgb = (c: string): RGB => {
      let v = cache.get(c);
      if (!v) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = "#000";
        probe.fillStyle = c;
        probe.fillRect(0, 0, 1, 1);
        const d = probe.getImageData(0, 0, 1, 1).data;
        v = [d[0], d[1], d[2]];
        cache.set(c, v);
      }
      return v;
    };
    const mix = (a: RGB, b: RGB, t: number, al = 1) =>
      `rgba(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))},${al})`;
    const BLACK: RGB = [0, 0, 0];
    const WHITE: RGB = [255, 255, 255];

    // circular brushing, laid over the blades only (source-atop); rebuilt at the
    // device-pixel size of the frame so the fine lines never alias
    const tex = document.createElement("canvas");
    let texFor = 0;
    const brush = (px: number) => {
      const n = Math.min(2048, Math.max(256, Math.ceil(px / 64) * 64));
      if (n === texFor) return;
      texFor = n;
      tex.width = tex.height = n;
      const t = tex.getContext("2d")!;
      const c = n / 2;
      let s = 7;
      const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      for (let k = 0, m = n * 1.3; k < m; k++) {
        t.strokeStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.012 + rnd() * 0.04})` : `rgba(0,0,0,${0.02 + rnd() * 0.05})`;
        t.lineWidth = 0.6 + rnd() * 1.2;
        t.beginPath();
        const a = rnd() * TAU;
        t.arc(c, c, 4 + rnd() * (c - 4), a, a + 0.5 + rnd() * 4);
        t.stroke();
      }
    };

    const target = () => {
      const o = live.current;
      if (o.timeout > 0 && performance.now() - t0 > o.timeout) return 1;
      if (typeof o.progress === "number") return clamp01(o.progress);
      const w = work.current;
      return w.active ? (w.total ? w.done / w.total : 1) : 1;
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      live.current.onDone?.();
      setDone(true);
    };

    let vw = el.clientWidth || 1;
    let vh = el.clientHeight || 1;
    let dpr = 1;
    const size = () => {
      vw = el.clientWidth || 1;
      vh = el.clientHeight || 1;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(vw * dpr);
      cv.height = Math.round(vh * dpr);
      dirty = true;
    };
    let dirty = true;
    const ro = new ResizeObserver(size);
    ro.observe(el);
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      dirty = true;
    });
    io.observe(el);
    size();

    // ---- geometry -------------------------------------------------------
    // Blade i is the wedge with apex at aperture vertex P_i, bounded by the ray
    // P_i -> P_{i+1} -> beyond (its leading edge) and the ray along the outward
    // normal of side i. These wedges cover everything outside the polygon at any
    // radius, and blade i lies over blade i+1. A radial swirl (a homeomorphism,
    // so no gaps can open) curves the straight edges into iris-like sickles.
    let curl = 0.5;
    let curlK = 100;
    const warp = (x: number, y: number, out: number[]) => {
      const a = curl * Math.log1p(Math.hypot(x, y) / curlK);
      const c = Math.cos(a);
      const s = Math.sin(a);
      out.push(x * c - y * s, y * c + x * s);
    };

    type Blade = { path: Path2D; edge: number[]; side: number };
    const buildBlade = (i: number, N: number, R: number, th: number, L: number): Blade => {
      const al = TAU / N;
      const a0 = th + i * al;
      const m = a0 + al / 2;
      const px = R * Math.cos(a0);
      const py = R * Math.sin(a0);
      const dx = -Math.sin(m);
      const dy = Math.cos(m);
      const nx = Math.cos(m);
      const ny = Math.sin(m);
      const sideLen = 2 * R * Math.sin(al / 2);
      const edge: number[] = [];
      // the aperture side, sampled evenly so it meets the next apex exactly
      for (let k = 0; k <= 10; k++) warp(px + dx * sideLen * (k / 10), py + dy * sideLen * (k / 10), edge);
      // then the run out over the next blades, denser near the aperture
      for (let k = 1; k <= 36; k++) {
        const t = sideLen + (L - sideLen) * (k / 36) ** 1.7;
        warp(px + dx * t, py + dy * t, edge);
      }
      const pts = edge.slice();
      for (let k = 1; k <= 10; k++) warp(px + (dx + (nx * k) / 10) * L, py + (dy + (ny * k) / 10) * L, pts);
      for (let k = 1; k <= 10; k++) warp(px + (nx + dx * (1 - k / 10)) * L, py + (ny + dy * (1 - k / 10)) * L, pts);
      for (let k = 1; k <= 20; k++) {
        const t = L * (1 - k / 20) ** 1.7;
        warp(px + nx * t, py + ny * t, pts);
      }
      const path = new Path2D();
      path.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) path.lineTo(pts[k], pts[k + 1]);
      path.closePath();
      return { path, edge, side: 11 };
    };

    const polyline = (pts: number[], from = 0, to = pts.length / 2) => {
      const p = new Path2D();
      p.moveTo(pts[from * 2], pts[from * 2 + 1]);
      for (let k = from + 1; k < to; k++) p.lineTo(pts[k * 2], pts[k * 2 + 1]);
      return p;
    };

    // ---- state ------------------------------------------------------------
    type Phase = "load" | "out";
    let phase: Phase = "load";
    let ps = t0;
    let shown = 0;
    let last = t0;
    let revealed = false;
    let lastAria = -1;
    let rAtFull = 0;
    const sp = { x: 0, v: 0 };

    const draw = (now: number, r: number, spin: number, ui: number, flash: number) => {
      const o = live.current;
      const N = Math.max(5, Math.min(16, Math.round(o.blades) || 9));
      const al = TAU / N;
      const minD = Math.min(vw, vh);
      const halfDiag = Math.hypot(vw, vh) / 2;
      curlK = minD * 0.22;
      curl = 0.42;
      const R = r / Math.cos(al / 2);
      const L = halfDiag + R + 60;
      const th = -Math.PI / 2 + 0.3 + spin;
      const mtl = rgb(o.metal);
      const rm = rgb(o.rim);
      const bg = rgb(o.background);
      const sc = Math.max(0.55, Math.min(1.25, minD / 800));

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr, 0, 0, dpr, (vw / 2) * dpr, (vh / 2) * dpr);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      const list: Blade[] = [];
      for (let i = 0; i < N; i++) list.push(buildBlade(i, N, R, th, L));

      const drift = reduce ? 0 : (now - t0) * 0.00011;
      const dark = mix(mtl, BLACK, 0.62);
      const low = mix(mtl, BLACK, 0.32);
      const base = mix(mtl, mtl, 0);
      const hi = mix(mtl, WHITE, 0.42);
      const spec = mix(mtl, WHITE, 0.7);
      const shadowW = [2.5 * sc, 7 * sc, 16 * sc];
      const shadowA = [0.32, 0.16, 0.08];

      const drawBlade = (i: number) => {
        const b = list[i];
        const edge = polyline(b.edge);
        // soft shadow cast by the leading edge onto the blade below (and into the aperture)
        for (let k = 2; k >= 0; k--) {
          ctx.strokeStyle = `rgba(0,0,0,${shadowA[k]})`;
          ctx.lineWidth = shadowW[k];
          ctx.stroke(edge);
        }
        // anisotropic sheen: circular brushing lights up as two lobes
        const g = ctx.createConicGradient(-0.9 + i * 0.23 + (i % 2) * 0.17 + spin * 0.6 + drift, 0, 0);
        g.addColorStop(0, low);
        g.addColorStop(0.07, hi);
        g.addColorStop(0.12, spec);
        g.addColorStop(0.18, hi);
        g.addColorStop(0.3, base);
        g.addColorStop(0.42, dark);
        g.addColorStop(0.5, low);
        g.addColorStop(0.58, base);
        g.addColorStop(0.64, hi);
        g.addColorStop(0.7, base);
        g.addColorStop(0.84, dark);
        g.addColorStop(1, low);
        ctx.fillStyle = g;
        ctx.fill(b.path);
        // silver edge highlight, brightest at the aperture
        const ex = b.edge;
        const n = ex.length / 2 - 1;
        const fx = ex[Math.min(n, 30) * 2];
        const fy = ex[Math.min(n, 30) * 2 + 1];
        const lg = ctx.createLinearGradient(ex[0], ex[1], fx, fy);
        lg.addColorStop(0, mix(rm, rm, 0, 0.95));
        lg.addColorStop(0.35, mix(rm, rm, 0, 0.5));
        lg.addColorStop(1, mix(rm, rm, 0, 0.06));
        ctx.strokeStyle = lg;
        ctx.lineWidth = Math.max(0.8, 1.1 * sc);
        ctx.stroke(edge);
      };

      // painter's order gives i over i+1 for every pair except across the wrap
      for (let i = N - 1; i >= 0; i--) drawBlade(i);

      // fix the wrap: redraw the last blades inside the sectors where they reach
      // over blade 0, but never inside the aperture (keeps shadows single)
      const reach = Math.floor((Math.PI / 2 + al / 2) / al) + 1;
      const a0 = th;
      const a1 = th + (reach + 0) * al + al;
      const big = L * 2.2;
      const sector: number[] = [0, 0];
      for (let k = 1; k <= 24; k++) {
        const t = big * (k / 24) ** 1.7;
        warp(Math.cos(a0) * t, Math.sin(a0) * t, sector);
      }
      for (let k = 1; k <= 24; k++) {
        const a = a0 + ((a1 - a0) * k) / 24;
        warp(Math.cos(a) * big, Math.sin(a) * big, sector);
      }
      for (let k = 1; k < 24; k++) {
        const t = big * (1 - k / 24) ** 1.7;
        warp(Math.cos(a1) * t, Math.sin(a1) * t, sector);
      }
      const clipSector = polyline(sector);
      clipSector.closePath();
      const outside = new Path2D();
      outside.rect(-big, -big, big * 2, big * 2);
      const ap: number[] = [];
      for (const b of list) for (let k = 0; k < b.side * 2; k++) ap.push(b.edge[k]);
      outside.addPath(polyline(ap));
      ctx.save();
      ctx.clip(clipSector);
      ctx.clip(outside, "evenodd");
      for (let j = 1; j <= Math.min(reach, N - 2); j++) drawBlade(N - j);
      ctx.restore();

      // material: brushing turns with the iris; light falls off into the background tone
      ctx.globalCompositeOperation = "source-atop";
      const tr = halfDiag * 1.05;
      brush(tr * 2 * dpr);
      ctx.save();
      ctx.rotate(spin * 0.8);
      ctx.drawImage(tex, -tr, -tr, tr * 2, tr * 2);
      ctx.restore();
      const vg = ctx.createRadialGradient(0, 0, 0, 0, 0, halfDiag);
      vg.addColorStop(0, mix(bg, bg, 0, 0));
      vg.addColorStop(0.4, mix(bg, bg, 0, 0.05));
      vg.addColorStop(1, mix(bg, bg, 0, 0.78));
      ctx.fillStyle = vg;
      ctx.fillRect(-vw, -vh, vw * 2, vh * 2);
      ctx.globalCompositeOperation = "source-over";

      if (ui <= 0) return;
      // engraved readout: progress ticks around the aperture, label on top, % below
      const rt = Math.max(R + 12 * sc, Math.max(34, minD * 0.115));
      const fs = Math.max(11, Math.min(13, minD * 0.016));
      const rtx = rt + 9 * sc + fs * 0.9;
      const count = 96;
      ctx.globalAlpha = ui;
      ctx.lineCap = "butt";
      const lit = new Path2D();
      const dim = new Path2D();
      for (let k = 0; k < count; k++) {
        const f = k / count;
        const a = -Math.PI / 2 + f * TAU;
        const len = (k % 8 === 0 ? 8 : 4) * sc + 1;
        const pth = f < shown ? lit : dim;
        pth.moveTo(Math.cos(a) * rt, Math.sin(a) * rt);
        pth.lineTo(Math.cos(a) * (rt + len), Math.sin(a) * (rt + len));
      }
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = mix(rm, rm, 0, 1);
      ctx.stroke(lit);
      ctx.strokeStyle = mix(rm, rm, 0, 0.3 + flash * 0.7);
      ctx.stroke(dim);
      ctx.font = `500 ${fs}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 4;
      const arc = (text: string, top: boolean, track: number) => {
        const adv = ctx.measureText("0").width + fs * track;
        const span = (adv * text.length) / rtx;
        for (let k = 0; k < text.length; k++) {
          const off = (k + 0.5) * adv / rtx - span / 2;
          const a = top ? -Math.PI / 2 + off : Math.PI / 2 - off;
          ctx.save();
          ctx.translate(Math.cos(a) * rtx, Math.sin(a) * rtx);
          ctx.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
          ctx.fillText(text[k], 0, 0);
          ctx.restore();
        }
      };
      ctx.fillStyle = mix(rm, rm, 0, 0.92);
      arc(o.label.toUpperCase().slice(0, 28), true, 0.34);
      arc(`${String(Math.round(shown * 100)).padStart(3, "0")}%`, false, 0.2);
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.globalAlpha = 1;
    };

    const rFor = (p: number) => {
      const minD = Math.min(vw, vh);
      return lerp(Math.max(1.6, minD * 0.006), minD * 0.27, p ** 0.85);
    };
    const aria = () => {
      const v = Math.round(shown * 100);
      if (v !== lastAria) {
        lastAria = v;
        el.setAttribute("aria-valuenow", String(v));
      }
    };

    if (reduce) {
      let lastShown = -1;
      const wait = () => {
        const goal = Math.min(target(), (performance.now() - t0) / live.current.minDuration);
        shown = Math.max(shown, goal);
        aria();
        if (visible && (shown !== lastShown || dirty)) {
          lastShown = shown;
          dirty = false;
          draw(performance.now(), rFor(shown), shown * 0.3, 1, 0);
        }
        if (shown < 1) return void (raf = requestAnimationFrame(wait));
        live.current.onReveal?.();
        el.style.opacity = "0";
        setTimeout(finish, 240);
      };
      raf = requestAnimationFrame(wait);
      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
      };
    }

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const rotRad = (live.current.rotation * Math.PI) / 180;

      if (phase === "load") {
        const goal = Math.min(target(), (now - ps) / live.current.minDuration);
        shown = Math.max(shown, shown + (goal - shown) * (1 - Math.exp(-dt / 0.16)));
        if (goal >= 1 && shown > 0.996) shown = 1;
        aria();
        // a real iris turns a little as it opens
        if (visible) draw(now, rFor(shown), outCubic(shown) * 0.35, 1, 0);
        if (shown >= 1) {
          phase = "out";
          ps = now;
          rAtFull = rFor(1);
        }
        return;
      }

      // out: cock, spring open with a twist, then slide the blades past the frame
      const t = now - ps;
      const minD = Math.min(vw, vh);
      const halfDiag = Math.hypot(vw, vh) / 2;
      const rOpen = minD * 0.5;
      const rGone = halfDiag + 40;
      const ui = 1 - outCubic(clamp01(t / 260));
      const flash = Math.sin(clamp01(t / 260) * Math.PI);
      let r: number;
      let spin: number;
      if (t < COCK) {
        const c = Math.sin((t / COCK) * Math.PI * 0.5);
        r = rAtFull * (1 - 0.1 * c);
        spin = 0.35 - 0.05 * c;
      } else {
        if (!revealed) {
          revealed = true;
          live.current.onReveal?.();
        }
        const C = 2 * OPEN_Z * Math.sqrt(OPEN_K);
        for (let n = 0, h = dt / 4; n < 4; n++) {
          sp.v += (OPEN_K * (1 - sp.x) - C * sp.v) * h;
          sp.x += sp.v * h;
        }
        const k = inQuart(clamp01((t - SLIDE_AT) / SLIDE));
        r = lerp(rAtFull * 0.9, rOpen, sp.x) + k * (rGone - rOpen);
        spin = 0.3 + rotRad * sp.x + rotRad * 0.35 * k;
        if (k >= 1) {
          cancelAnimationFrame(raf);
          finish();
          return;
        }
      }
      if (visible) draw(now, r, spin, ui, flash);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      {children}
      {!done && (
        <div
          ref={overlay}
          className="irp"
          data-fixed={fixed ? "" : undefined}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
        >
          <style>{CSS}</style>
          <span className="irp-sr">{label}</span>
          <canvas aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
