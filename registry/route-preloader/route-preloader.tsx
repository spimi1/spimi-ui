"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * RoutePreloader: a plane flies a dotted route across the screen as the page loads, inking the
 * line behind it while a big counter ticks up. At 100% the whole screen folds into a single point
 * (a circular clip closing on `exitAt`), so the next scene can burst out of exactly that spot.
 */
export type RoutePreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over tasks. */
  progress?: number;
  /** Promises to wait for; progress is the share that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires as the screen starts folding into the point (start the entrance underneath here). */
  onReveal?: () => void;
  /** Fires once the overlay has closed and unmounted. */
  onDone?: () => void;
  /** Shortest load in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = never). */
  timeout?: number;
  /** Where the screen folds into, as fractions of the overlay box, or a function read at exit time. */
  exitAt?: { x: number; y: number } | (() => { x: number; y: number });
  /** Small text in the bottom-right corner (a wordmark), also the screen-reader label. */
  label?: ReactNode;
  /** Show the 000–100 counter. */
  counter?: boolean;
  /** Overlay colour. */
  background?: string;
  /** Line, plane and counter colour. */
  ink?: string;
  /** Fill of the destination dot. */
  accent?: string;
  /** Cover the whole window instead of the component's own box. */
  fixed?: boolean;
  /** Content under the overlay. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const PLANE = "M12 0c0-.9-.8-1.5-2-1.5H4.2L-1.8-9.5h-2.4L-.6-1.5h-5.1L-8-4.6h-1.8L-8.6 0-9.8 4.6H-8l2.3-3.1h5.1L-4.2 9.5h2.4L4.2 1.5H10c1.2 0 2-.6 2-1.5z";
const ROUTE = "M70 250 C 300 10, 700 10, 930 250";
const FOLD = 1250; // ms the clip takes to close

const CSS = `
.rpl{position:absolute;inset:0;z-index:20;overflow:hidden;container-type:size;background:var(--rpl-bg);color:var(--rpl-ink);
clip-path:circle(150% at var(--rpl-x,50%) var(--rpl-y,50%));transition:clip-path ${FOLD}ms cubic-bezier(.76,0,.24,1) .2s}
.rpl[data-fixed]{position:fixed;z-index:200}
.rpl[data-out]{clip-path:circle(0% at var(--rpl-x,50%) var(--rpl-y,50%))}
.rpl-in{position:absolute;inset:0;padding:clamp(16px,3cqw,40px);transition:opacity .45s cubic-bezier(.22,1,.36,1),transform .8s cubic-bezier(.22,1,.36,1)}
.rpl[data-out] .rpl-in{opacity:0;transform:translateY(-4cqh) scale(.97)}
.rpl-label{position:absolute;right:clamp(16px,3cqw,40px);bottom:clamp(16px,3cqw,40px);font-weight:700;font-size:clamp(14px,1.6cqw,20px);letter-spacing:-.02em}
.rpl-route{position:absolute;left:50%;top:44%;width:min(86cqw,1100px);translate:-50% -50%;overflow:visible}
.rpl-track{stroke:var(--rpl-ink);stroke-opacity:.18;stroke-width:2;stroke-dasharray:2 10;stroke-linecap:round}
.rpl-line{stroke:var(--rpl-ink);stroke-width:3;stroke-linecap:round}
.rpl-dot{fill:var(--rpl-ink)}
.rpl-end{fill:var(--rpl-x2);stroke:var(--rpl-ink);stroke-width:3}
.rpl-plane{fill:var(--rpl-ink)}
.rpl-count{position:absolute;left:clamp(16px,3cqw,40px);bottom:clamp(10px,2cqw,28px);display:flex;align-items:flex-start;
font-size:clamp(4.5rem,22cqw,22rem);line-height:.8;font-weight:600;letter-spacing:-.06em;font-variant-numeric:tabular-nums}
.rpl-count i{font-style:normal;font-size:.24em;margin:.12em 0 0 .08em;opacity:.4}
.rpl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function RoutePreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1500,
  timeout = 10000,
  exitAt = { x: 0.5, y: 0.5 },
  label = "Loading",
  counter = true,
  background = "#efede6",
  ink = "#0c0e12",
  accent = "#e6ff5c",
  fixed = false,
  children,
  className,
  style,
}: RoutePreloaderProps) {
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const plane = useRef<SVGGElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout, exitAt });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout, exitAt };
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
    const el = root.current;
    const path = line.current;
    if (!el || !path) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;
    const t0 = performance.now();
    const timers: number[] = [];
    let shown = 0;
    let raf = 0;

    const target = () => {
      const o = live.current;
      if (o.timeout > 0 && performance.now() - t0 > o.timeout) return 1;
      if (typeof o.progress === "number") return clamp01(o.progress);
      const w = work.current;
      return w.active ? (w.total ? w.done / w.total : 1) : 1;
    };

    const paint = (v: number) => {
      path.style.strokeDashoffset = `${len * (1 - v)}`;
      const a = path.getPointAtLength(len * v);
      const b = path.getPointAtLength(Math.min(len, len * v + 1));
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      plane.current?.setAttribute("transform", `translate(${a.x} ${a.y}) rotate(${ang}) scale(1.6)`);
      if (count.current) count.current.textContent = String(Math.round(v * 100)).padStart(3, "0");
      el.setAttribute("aria-valuenow", String(Math.round(v * 100)));
    };

    const finish = () => {
      const e = live.current.exitAt;
      const pt = typeof e === "function" ? e() : e;
      el.style.setProperty("--rpl-x", `${clamp01(pt.x) * 100}%`);
      el.style.setProperty("--rpl-y", `${clamp01(pt.y) * 100}%`);
      el.dataset.out = "";
      live.current.onReveal?.();
      timers.push(
        window.setTimeout(() => {
          live.current.onDone?.();
          setDone(true);
        }, reduced ? 0 : FOLD + 250),
      );
    };

    const tick = (now: number) => {
      // never faster than minDuration, eased toward the real progress
      const cap = reduced ? 1 : (now - t0) / live.current.minDuration;
      const goal = Math.min(cap, target());
      shown = Math.min(goal, shown + Math.max(0.004, (goal - shown) * 0.08));
      paint(shown);
      if (shown >= 0.999) return finish();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      {children}
      {!done && (
        <div
          ref={root}
          className="rpl"
          data-fixed={fixed ? "" : undefined}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          style={{ ["--rpl-bg" as string]: background, ["--rpl-ink" as string]: ink, ["--rpl-x2" as string]: accent }}
        >
          <style>{CSS}</style>
          <span className="rpl-sr">{label}</span>
          <div className="rpl-in" aria-hidden="true">
            <div className="rpl-label">{label}</div>
            <svg className="rpl-route" viewBox="0 0 1000 280" fill="none">
              <path d={ROUTE} className="rpl-track" />
              <path ref={line} d={ROUTE} className="rpl-line" />
              <circle cx="70" cy="250" r="7" className="rpl-dot" />
              <circle cx="930" cy="250" r="7" className="rpl-end" />
              <g ref={plane} transform="translate(70 250) scale(1.6)">
                <path d={PLANE} className="rpl-plane" />
              </g>
            </svg>
            {counter && (
              <div className="rpl-count">
                <span ref={count}>000</span>
                <i>%</i>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
