"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * MarqueePreloader: a fake design-tool cursor drags a selection box whose size
 * is the real load progress, with guides, a % chip and a live "W × H" readout.
 * At 100% the selection fills, springs out to the whole box and lifts like a
 * curtain over whatever is underneath.
 */
export type MarqueePreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over `tasks`. */
  progress?: number;
  /** Promises to wait for; progress is the share of them that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires when the curtain starts to lift (start entrance animations underneath here). */
  onReveal?: () => void;
  /** Fires once the curtain is gone and the overlay has unmounted. */
  onDone?: () => void;
  /** Shortest drag in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = wait forever). */
  timeout?: number;
  /** Text in the chip and for screen readers. */
  label?: string;
  /** Selection, guides and fill colour. */
  accent?: string;
  /** Overlay background until the curtain lifts. */
  background?: string;
  /** Cover the whole window (position: fixed) instead of the component's own box. */
  fixed?: boolean;
  /** Content revealed underneath. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.mqp{position:absolute;inset:0;z-index:20;overflow:hidden;background:var(--mqp-bg);color:var(--mqp-accent);
  font:500 11px/1 ui-monospace,"JetBrains Mono","Cascadia Mono",Consolas,monospace;transition:opacity .2s}
.mqp[data-fixed]{position:fixed;z-index:200}
.mqp[data-lift]{background:transparent}
.mqp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mqp-g{position:absolute;opacity:0;transition:opacity .35s}
.mqp-gx{left:0;right:0;height:0;border-top:1px dashed color-mix(in srgb,var(--mqp-accent) 35%,transparent)}
.mqp-gy{top:0;bottom:0;width:0;border-left:1px dashed color-mix(in srgb,var(--mqp-accent) 35%,transparent)}
.mqp[data-drag] .mqp-g{opacity:1}
.mqp[data-fill] .mqp-g{opacity:0}
.mqp-rect{position:absolute;left:0;top:0;width:0;height:0;opacity:0;border:1px solid var(--mqp-accent);
  background:color-mix(in srgb,var(--mqp-accent) 6%,transparent);transition:background .22s;will-change:width,height,left,top,clip-path}
.mqp[data-drag] .mqp-rect,.mqp[data-fill] .mqp-rect{opacity:1}
.mqp[data-fill] .mqp-rect{background:var(--mqp-accent)}
.mqp-chip{position:absolute;left:-1px;bottom:calc(100% + 8px);display:flex;gap:8px;padding:5px 8px;background:var(--mqp-accent);
  color:#fff;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap}
.mqp-chip b{font-weight:500;min-width:4ch}
.mqp-size{position:absolute;right:-1px;top:calc(100% + 8px);letter-spacing:.04em;white-space:nowrap;font-variant-numeric:tabular-nums}
.mqp-h{position:absolute;width:7px;height:7px;background:#fff;border:1px solid var(--mqp-accent)}
.mqp-h.tl{left:-4px;top:-4px}.mqp-h.tr{right:-4px;top:-4px}.mqp-h.bl{left:-4px;bottom:-4px}.mqp-h.br{right:-4px;bottom:-4px}
.mqp[data-fill] .mqp-chip,.mqp[data-fill] .mqp-size,.mqp[data-fill] .mqp-h{opacity:0;transition:opacity .15s}
.mqp-cur{position:absolute;left:0;top:0;height:auto;aspect-ratio:32/40;margin:-2px 0 0 -2px;transform-origin:2px 2px;
  filter:drop-shadow(0 6px 10px rgba(0,0,0,.18));will-change:transform;opacity:0}
`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const inOutQuart = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
// a quick press: down to `depth` and back, over `ms`
const press = (t: number, ms: number, depth: number) => {
  const k = clamp01(t / ms);
  return k < 0.5 ? 1 - (1 - depth) * outCubic(k * 2) : depth + (1 - depth) * outCubic(k * 2 - 1);
};

// timeline, ms
const GLIDE = 620;
const PRESS = 260;
const SPRING_AT = 200;
const LIFT_AT = 760;
const LIFT = 820;

export function MarqueePreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1300,
  timeout = 10000,
  label = "Loading",
  accent = "#1539ff",
  background = "#f4f4f0",
  fixed = false,
  children,
  className,
  style,
}: MarqueePreloaderProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // live props for the animation loop, which is set up once
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout };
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
    if (!el) return;
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    const rect = q(".mqp-rect");
    const cursor = q(".mqp-cur");
    const chip = q(".mqp-chip b");
    const size = q(".mqp-size");
    const gx = q(".mqp-gx");
    const gy = q(".mqp-gy");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    let finished = false;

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

    if (reduce) {
      const wait = () => {
        if (target() < 1) return void (raf = requestAnimationFrame(wait));
        live.current.onReveal?.();
        el.style.opacity = "0";
        setTimeout(finish, 220);
      };
      raf = requestAnimationFrame(wait);
      return () => cancelAnimationFrame(raf);
    }

    // the box is measured live, so a resize mid-load keeps everything in place
    let vw = el.clientWidth;
    let vh = el.clientHeight;
    const geo = () => {
      const W = Math.min(vw * (vw < 700 ? 0.72 : 0.34), 560);
      const H = W * 0.62;
      return { W, H, ax: (vw - W) / 2, ay: (vh - H) / 2 - vh * 0.02 };
    };
    const ro = new ResizeObserver(() => {
      vw = el.clientWidth;
      vh = el.clientHeight;
    });
    ro.observe(el);

    const curW = Math.max(26, Math.min(46, vw * 0.032));
    cursor.style.width = `${curW}px`;
    cursor.style.opacity = "1";
    const place = (x: number, y: number, s = 1) => {
      cursor.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(3)})`;
    };
    const box = (l: number, t: number, w: number, h: number) => {
      rect.style.left = `${l.toFixed(1)}px`;
      rect.style.top = `${t.toFixed(1)}px`;
      rect.style.width = `${w.toFixed(1)}px`;
      rect.style.height = `${h.toFixed(1)}px`;
    };
    const from = { x: vw * 0.78, y: vh * 0.84 };
    place(from.x, from.y);

    type Phase = "glide" | "drag" | "out";
    let phase: Phase = "glide";
    let ps = t0; // phase start
    let shown = 0;
    let last = t0;
    let lifted = false;
    // the fill springs out to the box: underdamped, a touch of overshoot
    const sp = { x: 0, v: 0 };
    const K = 130;
    const C = 2 * 0.84 * Math.sqrt(K);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = geo();
      gx.style.top = `${g.ay}px`;
      gy.style.left = `${g.ax}px`;

      if (phase === "glide") {
        const e = inOutCubic(clamp01((now - ps) / GLIDE));
        place(lerp(from.x, g.ax, e), lerp(from.y, g.ay, e));
        if (e >= 1) {
          phase = "drag";
          ps = now;
          box(g.ax, g.ay, 0, 0);
          el.dataset.drag = "";
        }
        return;
      }

      if (phase === "drag") {
        const goal = Math.min(target(), (now - ps) / live.current.minDuration);
        shown += (goal - shown) * (1 - Math.exp(-dt / 0.16));
        if (goal >= 1 && shown > 0.996) shown = 1;
        const e = outCubic(shown);
        const w = g.W * e;
        const h = g.H * e;
        box(g.ax, g.ay, w, h);
        place(g.ax + w, g.ay + h, press(now - ps, PRESS, 0.82));
        chip.textContent = `${Math.round(shown * 100)}%`;
        size.textContent = `${Math.round(w)} × ${Math.round(h)}`;
        if (shown >= 1) {
          phase = "out";
          ps = now;
          delete el.dataset.drag;
          el.dataset.fill = "";
        }
        return;
      }

      // out: the cursor lets go and drifts off, the fill springs to the box, then lifts
      const t = now - ps;
      const c = outCubic(clamp01(t / 520));
      place(g.ax + g.W + 26 * c, g.ay + g.H + 30 * c, press(t, 520, 0.84));
      cursor.style.opacity = String(1 - c);
      if (t > SPRING_AT) {
        for (let n = 0, h = dt / 4; n < 4; n++) {
          sp.v += (K * (1 - sp.x) - C * sp.v) * h;
          sp.x += sp.v * h;
        }
      }
      box(lerp(g.ax, 0, sp.x), lerp(g.ay, 0, sp.x), lerp(g.W, vw, sp.x), lerp(g.H, vh, sp.x));
      if (t > LIFT_AT) {
        if (!lifted) {
          lifted = true;
          el.dataset.lift = "";
          live.current.onReveal?.();
        }
        const k = clamp01((t - LIFT_AT) / LIFT);
        rect.style.clipPath = `inset(0 0 ${(inOutQuart(k) * 100).toFixed(2)}% 0)`;
        if (k >= 1) {
          cancelAnimationFrame(raf);
          finish();
        }
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      {children}
      {!done && (
        <div
          ref={overlay}
          className="mqp"
          data-fixed={fixed ? "" : undefined}
          role="status"
          aria-live="polite"
          style={{ "--mqp-accent": accent, "--mqp-bg": background } as CSSProperties}
        >
          <style>{CSS}</style>
          <span className="mqp-sr">{label}</span>
          <i className="mqp-g mqp-gx" aria-hidden="true" />
          <i className="mqp-g mqp-gy" aria-hidden="true" />
          <div className="mqp-rect" aria-hidden="true">
            <span className="mqp-chip">
              {label} <b>0%</b>
            </span>
            <span className="mqp-size">0 × 0</span>
            <i className="mqp-h tl" />
            <i className="mqp-h tr" />
            <i className="mqp-h bl" />
            <i className="mqp-h br" />
          </div>
          <svg className="mqp-cur" viewBox="0 0 32 40" aria-hidden="true">
            <path
              d="M2 2 L2 33 L10 25.5 L15.5 38 L21 35.6 L15.6 23.4 L27 23.4 Z"
              fill="#0b0b0f"
              stroke="#fff"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
