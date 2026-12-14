"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

/**
 * LiquidTankSlider: a vertical amount slider shaped as a glass tank of liquid.
 * The level follows a damped spring, so it overshoots and sloshes; dragging
 * fast tilts the surface, hitting the top or bottom splashes back, and the
 * surface is a live SVG wave that also clips the liquid.
 */
export type LiquidTankSliderProps = {
  /** Controlled value. */
  value?: number;
  /** Starting value when uncontrolled. */
  defaultValue?: number;
  /** Called with the new value while dragging and on keyboard input. */
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  /** Keyboard step (Shift or PageUp/PageDown move 10 steps). */
  step?: number;
  /** Level curve: 1 = linear, 2 = finer control at the low end. */
  curve?: number;
  /** Unit appended to the accessible value text. */
  unit?: string;
  /** Accessible name. */
  label?: string;
  /** Tank width in px. */
  width?: number;
  /** Tank height in px. */
  height?: number;
  disabled?: boolean;
  /** 0 = watery and bouncy, 1 = thick and calm. */
  viscosity?: number;
  /** How much drag speed tilts the surface. */
  tilt?: number;
  /** Bounce off the top and bottom, 0–1. */
  splash?: number;
  /** Values to mark on the scale. */
  ticks?: number[];
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.lts{position:relative;width:var(--w);height:var(--h)}
.lts::before{content:'';position:absolute;inset:-18% -40%;border-radius:50%;pointer-events:none;filter:blur(28px);
  background:radial-gradient(50% 50% at 50% calc(100% - var(--lvl,.3) * 60%),color-mix(in srgb,var(--c) calc(12% + var(--e) * 30%),transparent),transparent 70%)}
.lts-tank{position:relative;width:100%;height:100%;border-radius:calc(var(--w) * .34);overflow:hidden;isolation:isolate;touch-action:none;
  cursor:ns-resize;user-select:none;-webkit-user-select:none;outline-offset:5px;-webkit-tap-highlight-color:transparent;
  background:linear-gradient(90deg,rgb(255 255 255/.82),rgb(244 244 246/.6) 55%,rgb(255 255 255/.82));
  box-shadow:inset 0 0 0 1.5px rgb(0 0 0/.12),inset 0 18px 40px -20px rgb(255 255 255/.95),inset 0 -30px 60px -30px rgb(0 0 0/.12),
    0 30px 70px -30px color-mix(in srgb,var(--c) 45%,rgb(0 0 0/.4))}
.lts-tank:focus-visible{outline:2px solid var(--c)}
.lts-tank[aria-disabled]{cursor:default;opacity:.6}
.lts-glass{position:absolute;inset:0;z-index:3;pointer-events:none;mix-blend-mode:screen;
  background:radial-gradient(120% 16% at 50% 0%,rgb(255 255 255/.55),transparent 70%),radial-gradient(40% 8% at 30% 2%,rgb(255 255 255/.5),transparent),
  url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.4' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.12 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.lts-liquid{position:absolute;inset:0;z-index:1;clip-path:inset(100% 0 0 0);
  background:radial-gradient(90% 40% at 50% 100%,color-mix(in srgb,var(--c) 70%,#000),transparent 70%),
  linear-gradient(180deg,color-mix(in srgb,var(--c) 22%,#fff) 0%,color-mix(in srgb,var(--c) 55%,#fff) 14%,var(--c) 52%,color-mix(in srgb,var(--c) 72%,#000) 100%)}
.lts-bubble{position:absolute;left:var(--x);bottom:-10px;width:var(--s);height:var(--s);border-radius:50%;opacity:.8;
  background:radial-gradient(circle at 35% 35%,rgb(255 255 255/.95),rgb(255 255 255/.3) 60%,transparent 70%);
  animation:lts-rise calc(2.6s + var(--i) * .37s) linear infinite;animation-delay:calc(var(--i) * -.73s)}
@keyframes lts-rise{0%{transform:translate(0,0)}50%{transform:translate(4px,calc(var(--h) * -.5))}100%{transform:translate(-3px,calc(var(--h) * -1))}}
.lts-surface{position:absolute;inset:0;z-index:2;width:100%;height:100%;overflow:visible;pointer-events:none}
.lts-surface path{fill:none;stroke:color-mix(in srgb,var(--c) 18%,#fff);stroke-width:2.2;
  filter:drop-shadow(0 0 6px color-mix(in srgb,var(--c) 70%,#fff)) drop-shadow(0 0 14px color-mix(in srgb,var(--c) calc(30% + var(--e) * 40%),transparent))}
.lts-sheen{position:absolute;z-index:4;top:6%;bottom:6%;left:14%;width:12%;border-radius:999px;pointer-events:none;
  background:linear-gradient(180deg,rgb(255 255 255/.36),rgb(255 255 255/.04) 70%,transparent)}
.lts-scale{position:absolute;z-index:5;inset:0 10px 0 auto;width:34%;pointer-events:none}
.lts-tick{position:absolute;right:0;transform:translateY(-50%);display:flex;align-items:center;gap:4px;
  font:500 10px/1 ui-monospace,monospace;letter-spacing:.04em;color:rgb(20 20 24/.7);text-shadow:0 1px 0 rgb(255 255 255/.85)}
.lts-tick::after{content:'';width:8px;height:1px;background:rgb(20 20 24/.3)}
.lts-marker{position:absolute;z-index:6;inset:0 12% auto;height:3px;margin-top:-1.5px;border-radius:2px;background:#fff;pointer-events:none;
  box-shadow:0 0 12px var(--c);opacity:0;transition:opacity .15s ease}
.lts-tank[data-held] .lts-marker,.lts-tank:focus-visible .lts-marker{opacity:1}
@media (prefers-reduced-motion:reduce){.lts-bubble{display:none}}
`;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const H = 1 / 120; // physics substep, s
const DT_MAX = 0.05;
const TILT_GAIN = 0.07;
const TILT_MAX = 26; // deg
const REST_POS = 0.05;
const REST_VEL = 2;
const BAND = 12; // px around the surface that grabs it instead of jumping
const WAVE_POINTS = 18;

type Grip = { id: number; rect: DOMRect; scale: number; band: boolean; grab: number | null; at: number; sent: number };

export function LiquidTankSlider({
  value: controlled,
  defaultValue,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  curve = 1,
  unit = "",
  label = "Amount",
  width = 132,
  height = 420,
  disabled = false,
  viscosity = 0.18,
  tilt = 0.55,
  splash = 0.42,
  ticks = [],
  color = "#ff6a1f",
  className,
  style,
}: LiquidTankSliderProps) {
  const [inner, setInner] = useState(defaultValue ?? min);
  const value = controlled ?? inner;
  const commit = (v: number) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
  };

  const toLevel = (q: number) => {
    const span = Math.max(1e-9, max - min);
    return clamp(Math.pow(clamp((q - min) / span, 0, 1), 1 / curve) * 100, 0, 100);
  };
  const toQty = (L: number) => {
    const raw = min + (max - min) * Math.pow(clamp(L, 0, 100) / 100, curve);
    return clamp(Math.round(raw / step) * step, min, max);
  };

  const tank = useRef<HTMLDivElement>(null);
  const liquid = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGPathElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const energy = Math.pow(toLevel(value) / 100, 1.2);

  // the simulation lives outside React; the loop reads the latest props from `live`
  const sim = useRef({ x: toLevel(value), v: 0, L: toLevel(value), raf: 0, last: 0, t: 0 });
  const grip = useRef<Grip | null>(null);
  const live = useRef({ width, height, viscosity, tilt, splash, energy, reduce: false, onScreen: true });
  const wakeRef = useRef(() => {});

  useEffect(() => {
    Object.assign(live.current, { width, height, viscosity, tilt, splash, energy });
    wakeRef.current();
  });

  useEffect(() => {
    const s = sim.current;
    const o = live.current;
    const wavePath = (topPct: number, lean: number, amp: number, phase: number) => {
      const y0 = (topPct / 100) * o.height;
      let d = "";
      for (let i = 0; i <= WAVE_POINTS; i++) {
        const u = i / WAVE_POINTS;
        const y =
          y0 +
          lean * (1 - 2 * u) +
          Math.sin(u * Math.PI * 2.4 + phase) * amp +
          Math.sin(u * Math.PI * 5.1 - phase * 1.7) * amp * 0.35;
        d += `${i ? "L" : "M"}${(u * o.width).toFixed(2)} ${y.toFixed(2)} `;
      }
      return d;
    };
    const paint = () => {
      const th = o.reduce ? 0 : clamp(o.tilt * s.v * TILT_GAIN, -TILT_MAX, TILT_MAX);
      const lean = (Math.tan((th * Math.PI) / 180) * o.width) / 2;
      const idle = o.reduce ? 0 : 1.6 + o.energy * 2.2;
      const amp = idle + Math.min(9, Math.abs(s.v) * 0.05);
      const path = wavePath(100 - s.x, lean, amp, s.t * 2.1);
      if (liquid.current)
        liquid.current.style.clipPath = `path('${path} L${o.width} ${o.height} L0 ${o.height} Z')`;
      surface.current?.setAttribute("d", path);
      if (marker.current) marker.current.style.transform = `translateY(${((100 - s.L) * o.height) / 100}px)`;
      tank.current?.parentElement?.style.setProperty("--lvl", (s.x / 100).toFixed(4));
    };
    // damped spring toward the target level, substepped; walls bounce
    const tick = (now: number) => {
      const dt = s.last ? Math.min((now - s.last) / 1000, DT_MAX) : H;
      s.last = now;
      s.t += dt;
      const k = 1224 - 1044 * o.viscosity;
      const zeta = o.reduce ? 1 : 0.26 - 0.17 * o.viscosity;
      const c = 2 * zeta * Math.sqrt(k);
      const rest = o.reduce ? 0 : o.splash;
      for (let n = Math.ceil(dt / H), h = dt / n; n > 0; n -= 1) {
        s.v = s.v * Math.exp(-c * h) + k * (s.L - s.x) * h;
        s.x += s.v * h;
        if (s.x > 100) {
          s.x = 100;
          s.v = -s.v * rest;
        } else if (s.x < 0) {
          s.x = 0;
          s.v = -s.v * rest;
        }
      }
      if (!grip.current && Math.abs(s.L - s.x) < REST_POS && Math.abs(s.v) < REST_VEL) {
        s.x = s.L;
        s.v = 0;
      }
      paint();
      const settled = !grip.current && s.x === s.L && s.v === 0;
      // the idle wave keeps running while visible, unless motion is reduced
      if ((settled && o.reduce) || !o.onScreen) {
        s.raf = 0;
        s.last = 0;
      } else s.raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!s.raf && o.onScreen) s.raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => {
      o.reduce = mq.matches;
      wake();
    };
    onMq();
    mq.addEventListener("change", onMq);
    paint();
    const io = new IntersectionObserver(([en]) => {
      o.onScreen = en.isIntersecting;
      if (o.onScreen) wake();
    });
    if (tank.current) io.observe(tank.current);
    wake();
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      s.last = 0;
      wakeRef.current = () => {};
      io.disconnect();
      mq.removeEventListener("change", onMq);
    };
  }, []);

  const setLevel = (L: number) => {
    sim.current.L = clamp(L, 0, 100);
    wakeRef.current();
  };

  const toQtyRef = useRef(toQty);
  const toLevelRef = useRef(toLevel);
  useEffect(() => {
    toQtyRef.current = toQty;
    toLevelRef.current = toLevel;
  });

  // follow outside changes (keyboard, the parent), but not our own echo while dragging
  useEffect(() => {
    const s = sim.current;
    if (grip.current && toQtyRef.current(s.L) === value) return;
    s.L = toLevelRef.current(value);
    wakeRef.current();
  }, [value, min, max]);

  const levelAt = (clientY: number, g: Grip) =>
    clamp(((g.rect.bottom - clientY) / g.scale / (tank.current?.offsetHeight || g.rect.height)) * 100, 0, 100);
  const report = () => {
    const g = grip.current;
    const q = toQty(sim.current.L);
    if (g && q !== g.sent) {
      g.sent = q;
      commit(q);
    }
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || grip.current || e.button !== 0) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const scale = rect.height / (el.offsetHeight || rect.height) || 1;
    const markerY = rect.top + ((100 - sim.current.L) / 100) * rect.height;
    const g: Grip = {
      id: e.pointerId,
      rect,
      scale,
      band: Math.abs(e.clientY - markerY) <= BAND * scale,
      grab: null,
      at: sim.current.L,
      sent: NaN,
    };
    grip.current = g;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    setHeld(true);
    // grabbing the surface moves it relative to where it was; elsewhere jumps there
    if (g.band) wakeRef.current();
    else {
      setLevel(levelAt(e.clientY, g));
      report();
    }
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    const at = levelAt(e.clientY, g);
    if (g.band && g.grab === null) {
      g.grab = sim.current.L - at;
      return;
    }
    setLevel(at + (g.grab ?? 0));
    report();
  };
  const up = (pointerId: number, reason?: "cancel" | "escape") => {
    const g = grip.current;
    if (!g || g.id !== pointerId) return;
    grip.current = null;
    try {
      tank.current?.releasePointerCapture(pointerId);
    } catch {}
    setHeld(false);
    if (reason === "escape") {
      setLevel(g.at);
      commit(toQty(g.at));
    } else setLevel(toLevel(value));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "Escape") {
      if (grip.current) up(grip.current.id, "escape");
      return;
    }
    const big = step * 10;
    const s = e.shiftKey ? big : step;
    const next = (
      {
        ArrowUp: value + s,
        ArrowRight: value + s,
        ArrowDown: value - s,
        ArrowLeft: value - s,
        PageUp: value + big,
        PageDown: value - big,
        Home: min,
        End: max,
      } as Record<string, number>
    )[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const v = clamp(Math.round(next / step) * step, min, max);
    if (v !== value) commit(v);
  };

  const marks = ticks.filter((v) => v >= min && v <= max).map((v) => ({ v, y: 100 - toLevel(v) }));
  const bubbles = Math.round(4 + energy * 14);

  return (
    <div
      className={["lts", className].filter(Boolean).join(" ")}
      style={
        {
          "--w": `${width}px`,
          "--h": `${height}px`,
          "--e": energy.toFixed(3),
          "--c": color,
          ...style,
        } as CSSProperties
      }
    >
      <style>{CSS}</style>
      <div
        ref={tank}
        className="lts-tank"
        role="slider"
        tabIndex={disabled ? undefined : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={unit ? `${value} ${unit}` : String(value)}
        aria-orientation="vertical"
        aria-disabled={disabled || undefined}
        data-held={held ? "" : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => up(e.pointerId)}
        onPointerCancel={(e) => up(e.pointerId, "cancel")}
        onLostPointerCapture={(e) => up(e.pointerId, "cancel")}
        onKeyDown={key}
      >
        <div className="lts-glass" aria-hidden="true" />
        <div ref={liquid} className="lts-liquid" aria-hidden="true">
          {Array.from({ length: bubbles }, (_, n) => {
            const i = n + 1;
            return (
              <span
                key={i}
                className="lts-bubble"
                style={{ "--i": i, "--x": `${((i * 37) % 86) + 6}%`, "--s": `${3 + ((i * 7) % 6)}px` } as CSSProperties}
              />
            );
          })}
        </div>
        <svg className="lts-surface" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path ref={surface} d="" />
        </svg>
        <div className="lts-sheen" aria-hidden="true" />
        <div className="lts-scale" aria-hidden="true">
          {marks.map((t) => (
            <span key={t.v} className="lts-tick" style={{ top: `${t.y}%` }}>
              {t.v}
            </span>
          ))}
        </div>
        <div ref={marker} className="lts-marker" aria-hidden="true" />
      </div>
    </div>
  );
}
