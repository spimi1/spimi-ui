"use client";

import { useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

/**
 * KatanaSlash: a click (or a drag) cuts the stage. A glowing line draws across,
 * the content splits along it into two clip-path halves that slide apart and
 * spring back, floating motes are thrown away from the blade and sparks fly.
 * An optional synthesized WebAudio "shing" plays with it.
 *
 * The cut half is a second copy of `children` (inert, aria-hidden), so keep the
 * content presentational: live state inside it (video time, inputs) is not mirrored.
 */
export type KatanaSlashHandle = {
  /** cut through a point (px, relative to the component); random when omitted */
  slash: (x?: number, y?: number, angle?: number) => void;
};

export type KatanaSlashProps = {
  /** what gets cut */
  children: ReactNode;
  /** play a synthesized metallic "shing" on every cut (needs one user gesture first) */
  sound?: boolean;
  /** sound volume, 0-1 */
  volume?: number;
  /** how far (px) the cut half slides along the blade */
  shift?: number;
  /** ambient motes floating over the content; 0 disables them */
  particles?: number;
  /** colour of the motes and sparks (any CSS colour) */
  particleColor?: string;
  /** colour of the blade line and its glow (any CSS colour) */
  lineColor?: string;
  /** cut automatically after this many ms without interaction; 0 = off */
  autoSlash?: number;
  /** ignore pointer input (auto and imperative cuts still work) */
  disabled?: boolean;
  /** imperative handle: `ref.current.slash()` */
  ref?: Ref<KatanaSlashHandle>;
  className?: string;
  style?: CSSProperties;
};

type Cut = { t0: number; x: number; y: number; dx: number; dy: number; from: number; len: number };
type Mote = { x: number; y: number; z: number; vx: number; vy: number; ix: number; iy: number; ph: number };
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const power2Out = (t: number) => 1 - (1 - t) * (1 - t);
// elastic.out(1, p): the same curve GSAP uses, so the heal keeps the original's wobble
const elasticOut = (t: number, p: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin(((t - p / 4) * (2 * Math.PI)) / p) + 1;

const SKIP = "a,button,input,textarea,select,label,[data-no-slash]";
const DRAG = 40;

/** A swept noise whoosh plus two ringing partials. */
function shing(ac: AudioContext, volume: number) {
  const t0 = ac.currentTime;
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);

  const len = Math.floor(ac.sampleRate * 0.35);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(1800, t0);
  band.frequency.exponentialRampToValueAtTime(7500, t0 + 0.12);
  noise.connect(band).connect(out);
  noise.start(t0);

  for (const [f, v] of [
    [3150, 0.16],
    [4720, 0.09],
  ]) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t0 + 0.04);
    g.gain.linearRampToValueAtTime(v, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    o.connect(g).connect(out);
    o.start(t0 + 0.04);
    o.stop(t0 + 0.95);
  }
}

export function KatanaSlash({
  children,
  sound = false,
  volume = 0.22,
  shift = 64,
  particles = 70,
  particleColor = "#ffffff",
  lineColor = "#ffffff",
  autoSlash = 0,
  disabled = false,
  ref,
  className,
  style,
}: KatanaSlashProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const aRef = useRef<HTMLDivElement>(null);
  const bRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const slashRef = useRef<(x?: number, y?: number, angle?: number, user?: boolean) => void>(() => {});
  const opts = useRef({ sound, volume, shift, particleColor, lineColor, autoSlash, disabled });

  useEffect(() => {
    opts.current = { sound, volume, shift, particleColor, lineColor, autoSlash, disabled };
  });

  useImperativeHandle(ref, () => ({ slash: (x, y, angle) => slashRef.current(x, y, angle) }), []);

  useEffect(() => {
    const root = rootRef.current;
    const la = aRef.current;
    const lb = bRef.current;
    const canvas = cvRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !la || !lb || !canvas || !ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let motes: Mote[] = [];
    let sparks: Spark[] = [];
    let cut: Cut | null = null;
    let visible = true;
    let raf = 0;
    let last = performance.now();
    let lastAct = performance.now();
    let ac: AudioContext | null = null;

    // resolve any CSS colour to "r,g,b" through the canvas parser
    const rgbOf = (c: string) => {
      ctx.fillStyle = "#000";
      ctx.fillStyle = c;
      const s = String(ctx.fillStyle);
      if (s.startsWith("#")) {
        const n = parseInt(s.slice(1, 7), 16);
        return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
      }
      const m = s.match(/[\d.]+/g);
      return m ? m.slice(0, 3).join(",") : "255,255,255";
    };

    const seed = () => {
      motes = Array.from({ length: particles }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        z: Math.random(),
        vx: (Math.random() - 0.5) * 8,
        vy: -(4 + Math.random() * 12),
        ix: 0,
        iy: 0,
        ph: Math.random() * 6.28,
      }));
    };

    const resize = () => {
      const r = root.getBoundingClientRect();
      const first = !W;
      const sx = W ? r.width / W : 1;
      const sy = H ? r.height / H : 1;
      W = r.width;
      H = r.height;
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      if (first) seed();
      else
        for (const m of motes) {
          m.x *= sx;
          m.y *= sy;
        }
      draw(performance.now(), 0);
    };

    const resetLayers = () => {
      la.style.transform = "";
      la.style.clipPath = "";
      lb.style.transform = "";
      lb.style.visibility = "hidden";
    };

    const draw = (now: number, dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const pc = rgbOf(opts.current.particleColor);

      // motes: slow drift, a sideways sway and decaying impulses from the blade
      if (motes.length) {
        const decay = Math.exp(-dt * 2.4);
        for (const m of motes) {
          if (!reduce) {
            m.x += (m.vx + m.ix + Math.sin(now * 0.0009 + m.ph) * 6) * dt;
            m.y += (m.vy + m.iy) * dt;
            m.ix *= decay;
            m.iy *= decay;
            if (m.x < -10) m.x += W + 20;
            else if (m.x > W + 10) m.x -= W + 20;
            if (m.y < -10) m.y += H + 20;
            else if (m.y > H + 10) m.y -= H + 20;
          }
          const sp = Math.hypot(m.ix, m.iy);
          ctx.fillStyle = `rgba(${pc},${(0.25 + m.z * 0.5).toFixed(3)})`;
          if (sp > 40) {
            // fast motes streak along their motion
            ctx.strokeStyle = ctx.fillStyle;
            ctx.lineWidth = 0.8 + m.z * 1.4;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(m.x - m.ix * 0.03, m.y - m.iy * 0.03);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(m.x, m.y, 0.6 + m.z * 1.3, 0, 6.283);
            ctx.fill();
          }
        }
      }

      if (sparks.length) {
        ctx.lineCap = "round";
        sparks = sparks.filter((s) => (s.age += dt) < s.life);
        for (const s of sparks) {
          const k = 1 - s.age / s.life;
          const f = Math.exp(-dt * 5);
          s.vx *= f;
          s.vy *= f;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          ctx.strokeStyle = `rgba(${pc},${k.toFixed(3)})`;
          ctx.lineWidth = 1.6 * k + 0.4;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04);
          ctx.stroke();
        }
      }

      if (!cut) return;
      const e = now - cut.t0;
      const { x, y, dx, dy, from, len } = cut;
      const nx = -dy;
      const ny = dx;

      // the content halves: slide out fast, hold, then heal with an elastic overshoot
      if (!reduce) {
        const out = expoOut(clamp01((e - 60) / 200));
        const back = e >= 620 ? elasticOut(clamp01((e - 620) / 1100), 0.55) : 0;
        const m = out * (1 - back);
        const sh = opts.current.shift * -from;
        lb.style.transform = `translate3d(${((dx * sh + nx * 12) * m).toFixed(2)}px,${((dy * sh + ny * 12) * m).toFixed(2)}px,0)`;
        la.style.transform = `translate3d(${((-dx * sh * 0.3 - nx * 5) * m).toFixed(2)}px,${((-dy * sh * 0.3 - ny * 5) * m).toFixed(2)}px,0)`;
      }

      // the blade: grows from one side, thins, then fades away
      const fadeAt = reduce ? 300 : 600;
      const grow = expoOut(clamp01(e / 140));
      let thick = e < 140 ? 1 : 1 - 0.5 * power2Out(clamp01((e - 140) / 250));
      let alpha = e < 140 ? 1 : 1 - 0.25 * power2Out(clamp01((e - 140) / 250));
      if (e > fadeAt) {
        const k = clamp01((e - fadeAt) / 450) ** 2;
        thick *= 1 - k;
        alpha *= 1 - k;
      }
      if (alpha > 0.002) {
        const lc = rgbOf(opts.current.lineColor);
        const sx = x + from * dx * (len / 2);
        const sy = y + from * dy * (len / 2);
        const ex = sx - from * dx * len * grow;
        const ey = sy - from * dy * len * grow;
        const g = ctx.createLinearGradient(sx, sy, sx - from * dx * len, sy - from * dy * len);
        g.addColorStop(0, `rgba(${lc},0)`);
        g.addColorStop(0.3, `rgba(${lc},0.85)`);
        g.addColorStop(0.5, `rgba(${lc},1)`);
        g.addColorStop(0.7, `rgba(${lc},0.85)`);
        g.addColorStop(1, `rgba(${lc},0)`);
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = g;
        ctx.shadowColor = `rgba(${lc},0.6)`;
        ctx.globalAlpha = alpha * 0.35;
        ctx.shadowBlur = 34;
        ctx.lineWidth = 7 * thick;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = `rgba(${lc},0.9)`;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2 * thick;
        ctx.stroke();
        ctx.restore();
      }

      if (e > Math.max(fadeAt + 450, reduce ? 0 : 620 + 1100)) {
        cut = null;
        resetLayers();
      }
    };

    const loop = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(now, dt);
      const ambient = motes.length > 0 && !reduce;
      if (visible && (ambient || cut || sparks.length)) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && visible) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    const slash = (px?: number, py?: number, angle?: number, user = false) => {
      if (!W || !H) return;
      const x = px ?? W * (0.3 + Math.random() * 0.4);
      const y = py ?? H * (0.3 + Math.random() * 0.4);
      // a random shallow diagonal unless the drag gave a direction
      const a = angle ?? (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.4);
      const from = angle === undefined ? (Math.random() < 0.5 ? -1 : 1) : -1;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const nx = -dy;
      const ny = dx;
      cut = { t0: performance.now(), x, y, dx, dy, from, len: Math.hypot(W, H) * 1.3 };
      lastAct = performance.now();

      const o = opts.current;
      if (o.sound) {
        if (user && !ac) {
          const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) ac = new AC();
        }
        if (ac) {
          if (ac.state === "suspended" && user) void ac.resume();
          if (ac.state === "running" || user) shing(ac, o.volume);
        }
      }

      if (!reduce) {
        const R = 6000;
        const pt = (u: number, v: number) => `${(x + dx * u + nx * v).toFixed(1)}px ${(y + dy * u + ny * v).toFixed(1)}px`;
        la.style.clipPath = `polygon(${pt(-R, 0)}, ${pt(R, 0)}, ${pt(R, -R)}, ${pt(-R, -R)})`;
        lb.style.clipPath = `polygon(${pt(-R, 0)}, ${pt(R, 0)}, ${pt(R, R)}, ${pt(-R, R)})`;
        lb.style.visibility = "visible";

        const sh = o.shift * -from;
        for (const m of motes) {
          const side = (m.x - x) * nx + (m.y - y) * ny;
          if (Math.abs(side) > 170) continue;
          const push = (1 - Math.abs(side) / 170) * (260 + m.z * 260) * Math.sign(side || 1);
          m.ix += nx * push + dx * sh * 3;
          m.iy += ny * push + dy * sh * 3;
        }
        // sparks along the part of the blade that is on screen
        for (let i = 0, n = 0; i < 60 && n < 18; i++) {
          const u = ((Math.random() - 0.5) * Math.hypot(W, H)) | 0;
          const qx = x + dx * u;
          const qy = y + dy * u;
          if (qx < 0 || qx > W || qy < 0 || qy > H) continue;
          n++;
          const side = Math.random() < 0.5 ? -1 : 1;
          const sp = 120 + Math.random() * 320;
          const along = (80 + Math.random() * 260) * -from;
          sparks.push({ x: qx, y: qy, vx: nx * sp * side + dx * along, vy: ny * sp * side + dy * along, age: 0, life: 0.35 + Math.random() * 0.45 });
        }
      }
      kick();
    };
    slashRef.current = slash;

    // pointer: a tap cuts at a random angle, a drag cuts along the stroke
    let press: { id: number; x: number; y: number; done: boolean } | null = null;
    const local = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      lastAct = performance.now();
      if (opts.current.disabled || e.button > 0 || (e.target as Element).closest?.(SKIP)) return;
      const p = local(e);
      press = { id: e.pointerId, ...p, done: false };
    };
    const onMove = (e: PointerEvent) => {
      lastAct = performance.now();
      if (!press || press.done || e.pointerId !== press.id) return;
      const p = local(e);
      const ddx = p.x - press.x;
      const ddy = p.y - press.y;
      if (Math.hypot(ddx, ddy) < DRAG) return;
      press.done = true;
      slash((press.x + p.x) / 2, (press.y + p.y) / 2, Math.atan2(ddy, ddx), true);
    };
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (!press.done) slash(press.x, press.y, undefined, true);
      press = null;
    };
    const onCancel = () => {
      press = null;
    };
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onCancel);
    root.addEventListener("pointerleave", onCancel);

    const auto = window.setInterval(() => {
      const ms = opts.current.autoSlash;
      if (ms > 0 && visible && !cut && !document.hidden && performance.now() - lastAct > ms) slash();
    }, 250);

    const ro = new ResizeObserver(resize);
    ro.observe(root);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) kick();
    });
    io.observe(root);
    resize();
    kick();

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(auto);
      ro.disconnect();
      io.disconnect();
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onCancel);
      root.removeEventListener("pointerleave", onCancel);
      slashRef.current = () => {};
      resetLayers();
      lb.style.clipPath = "";
      void ac?.close();
    };
  }, [particles]);

  return (
    <div
      ref={rootRef}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        isolation: "isolate",
        userSelect: "none",
        touchAction: "pan-y pinch-zoom",
        cursor: disabled ? undefined : "crosshair",
        ...style,
      }}
    >
      <div ref={aRef} style={{ position: "relative", width: "100%", height: "100%", willChange: "transform" }}>
        {children}
      </div>
      <div
        ref={bRef}
        aria-hidden="true"
        inert
        style={{ position: "absolute", inset: 0, visibility: "hidden", pointerEvents: "none", willChange: "transform" }}
      >
        {children}
      </div>
      <canvas
        ref={cvRef}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 2 }}
      />
    </div>
  );
}
