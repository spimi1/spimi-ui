"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

/**
 * HorizonChart: a chart drawn as a landscape. The values are the hills, joined by a
 * monotone cubic (Fritsch-Carlson, like d3's curveMonotoneX): it passes through every
 * point and never bulges past its neighbours, so heights stay honest. The curve is
 * sampled at a fixed count, so new data morphs the existing hills: a wave rolls left
 * to right and each point settles with a soft overshoot. On hover a dot rides the
 * curve on a spring, gliding between points instead of jumping.
 */
export type HorizonChartProps = {
  /** values, one per point (left to right); the baseline is 0 or the lowest negative value */
  data: number[];
  /** x labels, same length as data (a few are shown along the ground) */
  labels?: string[];
  /** formats a value for the tooltip */
  format?: (n: number) => string;
  /** fill of the hills */
  color?: string;
  /** opacity of the second, softer ridge behind the hills; 0 hides it */
  mistOpacity?: number;
  /** colour of the dot ring, point markers and the tooltip value */
  accent?: string;
  /** colour of the x labels (they sit on the hills) */
  labelColor?: string;
  /** tooltip background */
  tooltipColor?: string;
  /** space above the highest hill, px; the tooltip lives there */
  headroom?: number;
  /** most x labels to show */
  ticks?: number;
  /** length of the morph wave, ms */
  duration?: number;
  /** overshoot of the settling points (0 = none) */
  overshoot?: number;
  /** controlled hovered index (null = none); leave undefined to follow the pointer */
  hoverIndex?: number | null;
  /** called when the pointer picks another point */
  onHoverChange?: (index: number | null) => void;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
};

const SAMPLES = 240;
const VW = 1440;

// Fritsch-Carlson monotone cubic; returns f(t) for t in [0, n-1]
function monotone(ys: number[]) {
  const n = ys.length;
  if (n < 2) return () => ys[0] ?? 0;
  const d = ys.slice(1).map((y, i) => y - ys[i]);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      m[i] = k * a * d[i];
      m[i + 1] = k * b * d[i];
    }
  }
  return (t: number) => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(t)));
    const u = Math.min(1, Math.max(0, t - i));
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * m[i + 1];
  };
}

const CSS = `
@keyframes hzc-in{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}
@keyframes hzc-swap{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.hzc-tip{transition:opacity .25s ease,scale .35s cubic-bezier(.34,1.56,.64,1)}
.hzc-dot{transition:scale .35s cubic-bezier(.34,1.8,.64,1)}
.hzc-line{transition:opacity .25s ease}
@media (prefers-reduced-motion:reduce){.hzc-lab,.hzc-swap{animation:none!important}}
`;

export function HorizonChart({
  data,
  labels,
  format = (n) => n.toLocaleString("en-US"),
  color = "#ffffff",
  mistOpacity = 0.32,
  accent = "#111111",
  labelColor = "rgba(0,0,0,0.42)",
  tooltipColor = "#ffffff",
  headroom = 78,
  ticks = 7,
  duration = 1150,
  overshoot = 1.25,
  hoverIndex,
  onHoverChange,
  ariaLabel,
  className,
  style,
}: HorizonChartProps) {
  const sig = data.join(",");
  const norm = useMemo(() => {
    const vals = sig ? sig.split(",").map(Number) : [];
    const lo = Math.min(0, ...vals);
    const span = Math.max(...vals, lo) - lo || 1;
    return vals.map((v) => (v - lo) / span);
  }, [sig]);
  const n = Math.max(1, norm.length - 1);

  const [H, setH] = useState(240);
  const [inner, setInner] = useState<number | null>(null);
  const idx = hoverIndex !== undefined ? hoverIndex : inner;
  const hi = idx !== null ? Math.max(0, Math.min(idx, data.length - 1)) : null;
  // the tooltip keeps its last content while it fades out
  const [lastHi, setLastHi] = useState(hi);
  if (hi !== null && hi !== lastHi) setLastHi(hi);
  const tipI = lastHi !== null && lastHi < data.length ? lastHi : null;

  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<SVGPathElement>(null);
  const mistRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const kickRef = useRef<() => void>(() => {});
  const eng = useRef({
    shown: new Float64Array(SAMPLES),
    from: new Float64Array(SAMPLES),
    target: new Float64Array(SAMPLES),
    t0: 0,
    anim: false,
    duration,
    overshoot,
    x: 0,
    v: 0,
    goal: 0,
    hasGoal: false,
    H: 240,
    top: 78,
    reduce: false,
  });

  // geometry + options the loop reads
  useEffect(() => {
    const e = eng.current;
    e.duration = duration;
    e.overshoot = overshoot;
    e.H = H;
    e.top = Math.min(headroom, H * 0.6);
    kickRef.current();
  }, [duration, overshoot, H, headroom]);

  // the render loop: morph wave + spring dot, idle when both have settled
  useEffect(() => {
    const e = eng.current;
    e.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    const base = () => e.H - 6;
    const yOf = (v: number) => base() - v * (base() - e.top);
    const build = (dy: number) => {
      const step = VW / (SAMPLES - 1);
      let d = `M 0 ${(yOf(e.shown[0]) + dy).toFixed(1)}`;
      for (let i = 1; i < SAMPLES; i++) d += ` L ${(i * step).toFixed(1)} ${(yOf(e.shown[i]) + dy).toFixed(1)}`;
      return `${d} L ${VW} ${e.H} L 0 ${e.H} Z`;
    };
    // the dot rides the curve as drawn, so it stays glued while the hills morph
    const curveAt = (f: number) => {
      const p = Math.max(0, Math.min(1, f)) * (SAMPLES - 1);
      const i = Math.min(SAMPLES - 2, Math.floor(p));
      return e.shown[i] + (e.shown[i + 1] - e.shown[i]) * (p - i);
    };
    const paintDot = () => {
      const root = rootRef.current;
      if (!root) return;
      const w = root.clientWidth;
      const x = e.x * w;
      const y = yOf(curveAt(e.x));
      if (dotRef.current) dotRef.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      const tip = tipRef.current;
      const tipH = tip ? tip.offsetHeight + 8 : 60;
      if (lineRef.current) {
        lineRef.current.style.transform = `translate(${x.toFixed(1)}px,${tipH}px)`;
        lineRef.current.style.height = `${Math.max(0, y - tipH)}px`;
      }
      if (tip) {
        const half = tip.offsetWidth / 2 + 4;
        const tx = Math.min(w - half, Math.max(half, x));
        tip.style.transform = `translateX(${tx.toFixed(1)}px) translateX(-50%)`;
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      let busy = false;
      if (e.anim) {
        const t = e.reduce ? 1 : Math.min(1, (now - e.t0) / e.duration);
        const spread = 0.35;
        const c = e.overshoot;
        for (let i = 0; i < SAMPLES; i++) {
          // each point starts a little later than its left neighbour: a wave rolling right
          const u = Math.min(1, Math.max(0, (t - (i / SAMPLES) * spread) / (1 - spread)));
          const k = 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
          e.shown[i] = e.from[i] + (e.target[i] - e.from[i]) * k;
        }
        if (t >= 1) e.anim = false;
        else busy = true;
      }
      mainRef.current?.setAttribute("d", build(0));
      mistRef.current?.setAttribute("d", build(-Math.min(24, e.H * 0.1)));

      if (e.hasGoal) {
        if (e.reduce) {
          e.x = e.goal;
          e.v = 0;
        } else {
          // spring: stiffness 320, damping 34, mass 0.9, a few sub-steps for stability
          for (let s = 0; s < 4; s++) {
            const h = dt / 4;
            const a = (-320 * (e.x - e.goal) - 34 * e.v) / 0.9;
            e.v += a * h;
            e.x += e.v * h;
          }
          if (Math.abs(e.x - e.goal) > 1e-4 || Math.abs(e.v) > 1e-4) busy = true;
          else {
            e.x = e.goal;
            e.v = 0;
          }
        }
      }
      paintDot();
      if (busy) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    kickRef.current = kick;
    kick();

    const root = rootRef.current;
    const ro = new ResizeObserver(([en]) => {
      setH(Math.max(60, Math.round(en.contentRect.height)));
      kick();
    });
    if (root) ro.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      kickRef.current = () => {};
    };
  }, []);

  // new data: sample the spline and start the wave from whatever is on screen
  useEffect(() => {
    const e = eng.current;
    const f = monotone(norm);
    for (let k = 0; k < SAMPLES; k++) e.target[k] = Math.max(0, f((k / (SAMPLES - 1)) * (norm.length - 1)));
    e.from.set(e.shown);
    e.t0 = performance.now();
    e.anim = true;
    kickRef.current();
  }, [norm]);

  // hovered point: the first one jumps, after that the dot glides on the spring
  useEffect(() => {
    const e = eng.current;
    if (hi === null) {
      e.hasGoal = false;
      return;
    }
    const g = hi / n;
    if (!e.hasGoal) {
      e.x = g;
      e.v = 0;
    }
    e.goal = g;
    e.hasGoal = true;
    kickRef.current();
  }, [hi, n]);

  const pick = (clientX: number) => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r) return;
    const i = Math.round(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * n);
    if (i !== inner) {
      setInner(i);
      onHoverChange?.(i);
    }
  };
  const leave = () => {
    setInner(null);
    onHoverChange?.(null);
  };

  const on = hi !== null;
  const top = Math.min(headroom, H * 0.6);
  const yPct = (v: number) => (((H - 6) - v * (H - 6 - top)) / H) * 100;
  const every = Math.ceil(data.length / Math.max(1, ticks));
  const flat = `M 0 ${H - 6} L ${VW} ${H - 6} L ${VW} ${H} L 0 ${H} Z`;

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label={ariaLabel ?? `Chart of ${data.length} values`}
      className={className}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 120, touchAction: "pan-y", userSelect: "none", ...style }}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerLeave={leave}
    >
      <style>{CSS}</style>
      <svg
        viewBox={`0 0 ${VW} ${H}`}
        preserveAspectRatio="none"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
        aria-hidden="true"
      >
        {/* first paint is a flat baseline; afterwards only the loop writes `d` */}
        <path ref={mistRef} d={flat} fill={color} opacity={mistOpacity} />
        <path ref={mainRef} d={flat} fill={color} />
      </svg>

      {labels?.map((l, i) =>
        i % every === 0 && i > 0 && i < data.length - 1 ? (
          <span
            key={`${sig}-${i}`}
            className="hzc-lab"
            style={{
              position: "absolute",
              bottom: 12,
              left: `${(i / n) * 100}%`,
              transform: "translateX(-50%)",
              font: "500 13px/1 system-ui, sans-serif",
              color: labelColor,
              whiteSpace: "nowrap",
              animation: `hzc-in .4s ${0.25 + (i / data.length) * 0.5}s both`,
            }}
          >
            {l}
          </span>
        ) : null,
      )}

      <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: on ? 1 : 0, transition: "opacity .3s" }}>
        {norm.map((v, i) => (
          <span
            key={i}
            style={{
              position: "absolute",
              left: `${(i / n) * 100}%`,
              top: `${yPct(v)}%`,
              width: 6,
              height: 6,
              margin: "-3px 0 0 -3px",
              borderRadius: "50%",
              background: accent,
              opacity: 0.35,
            }}
          />
        ))}
      </div>

      <span
        ref={lineRef}
        aria-hidden="true"
        className="hzc-line"
        style={{ position: "absolute", left: 0, top: 0, width: 1, background: color, opacity: on ? 0.8 : 0, pointerEvents: "none" }}
      />
      <span
        ref={dotRef}
        aria-hidden="true"
        className="hzc-dot"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 20,
          height: 20,
          boxSizing: "border-box",
          borderRadius: "50%",
          border: `4px solid ${accent}`,
          background: tooltipColor,
          boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
          scale: on ? "1" : "0",
          pointerEvents: "none",
        }}
      />
      <span
        ref={tipRef}
        aria-hidden="true"
        className="hzc-tip"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          padding: "8px 16px",
          borderRadius: 16,
          background: tooltipColor,
          boxShadow: "0 10px 30px -10px rgba(0,0,0,0.45)",
          textAlign: "center",
          whiteSpace: "nowrap",
          overflow: "hidden",
          opacity: on ? 1 : 0,
          scale: on ? "1" : "0.75",
          transformOrigin: "50% 100%",
          pointerEvents: "none",
        }}
      >
        {tipI !== null && (
          <span key={tipI} className="hzc-swap" style={{ display: "block", animation: "hzc-swap .22s cubic-bezier(.22,1,.36,1)" }}>
            {labels?.[tipI] && <span style={{ display: "block", font: "500 12px/1.3 system-ui, sans-serif", color: "rgba(0,0,0,0.5)" }}>{labels[tipI]}</span>}
            <span style={{ display: "block", font: "700 18px/1.25 system-ui, sans-serif", color: accent, fontVariantNumeric: "tabular-nums" }}>
              {format(data[tipI])}
            </span>
          </span>
        )}
      </span>
    </div>
  );
}
