"use client";

import { useEffect, useRef, type CSSProperties } from "react";

/**
 * HairlineWord: a giant word built from horizontal hairlines. The text is
 * rasterised offscreen, every pixel row is turned into thin strokes, and the
 * cursor bends nearby lines away and lights them up. Pure canvas 2D.
 * When nobody is pointing at it, a simulated cursor drifts across the word.
 */
export type HairlineWordProps = {
  /** the word to draw */
  text?: string;
  /** CSS font-family (CSS variables work, they are resolved before drawing) */
  fontFamily?: string;
  fontWeight?: number;
  /** vertical placement of the word in the box */
  align?: "center" | "bottom";
  /** gap between hairlines in px */
  gap?: number;
  /** cursor reach in px */
  radius?: number;
  /** max vertical bend in px */
  lift?: number;
  /** resting line colour (hex) */
  color?: string;
  /** colour lines take near the cursor (hex) */
  glow?: string;
  /** line width in px */
  lineWidth?: number;
  /** drift a simulated cursor when the real one is away */
  autoplay?: boolean;
  className?: string;
  style?: CSSProperties;
};

type Seg = { y: number; x0: number; x1: number; a: number };

const STEP = 12; // polyline resolution while bending

function rgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [200, 200, 200] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function HairlineWord({
  text = "SPIMI",
  fontFamily = "inherit",
  fontWeight = 700,
  align = "center",
  gap = 9,
  radius = 170,
  lift = 22,
  color = "#a5acb4",
  glow = "#ffffff",
  lineWidth = 1,
  autoplay = true,
  className,
  style,
}: HairlineWordProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [r0, g0, b0] = rgb(color);
    const [r1, g1, b1] = rgb(glow);
    let W = 1;
    let H = 1;
    let segs: Seg[] = [];
    const mouse = { x: -9999, y: -9999, at: -1e9 };
    const smooth = { x: -9999, y: -9999 };
    const t0 = performance.now();
    let disposed = false;

    const build = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, root.clientWidth);
      H = Math.max(1, root.clientHeight);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // rasterise offscreen at 1:1 so pixel rows map straight to hairlines
      const os = document.createElement("canvas");
      os.width = W;
      os.height = H;
      const o = os.getContext("2d", { willReadFrequently: true });
      if (!o) return;
      const family = getComputedStyle(canvas).fontFamily || "sans-serif";
      o.font = `${fontWeight} 100px ${family}`;
      const m100 = o.measureText(text);
      const fs = Math.min(H * 1.06, (W * 0.995 * 100) / Math.max(1, m100.width));
      o.font = `${fontWeight} ${fs}px ${family}`;
      o.textAlign = "center";
      o.textBaseline = "alphabetic";
      o.fillStyle = "#fff";
      let base = H - Math.max(6, H * 0.03);
      if (align === "center") {
        const m = o.measureText(text);
        const asc = m.actualBoundingBoxAscent || fs * 0.72;
        const desc = m.actualBoundingBoxDescent || 0;
        base = H / 2 + (asc - desc) / 2;
      }
      o.fillText(text, W / 2, base);
      const data = o.getImageData(0, 0, W, H).data;

      segs = [];
      for (let y = Math.floor(gap / 2); y < H; y += gap) {
        let x0 = -1;
        for (let x = 0; x < W; x++) {
          const on = data[(y * W + x) * 4 + 3] > 110;
          if (on && x0 < 0) x0 = x;
          if ((!on || x === W - 1) && x0 >= 0) {
            const x1 = on && x === W - 1 ? x : x - 1;
            if (x1 - x0 > 3) {
              // deterministic brightness jitter per stroke
              const seed = ((y * 31 + x0 * 17) % 89) / 89;
              segs.push({ y, x0, x1, a: 0.24 + seed * 0.34 });
            }
            x0 = -1;
          }
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = lineWidth;
      const mx = smooth.x;
      const my = smooth.y;
      for (const s of segs) {
        // nearest point of the stroke to the cursor gives one shared glow
        const nx = Math.min(Math.max(mx, s.x0), s.x1);
        const glowK = Math.max(0, 1 - Math.hypot(nx - mx, s.y - my) / radius);
        const alpha = Math.min(1, s.a + glowK * 0.55);
        ctx.strokeStyle = `rgba(${Math.round(r0 + glowK * (r1 - r0))},${Math.round(g0 + glowK * (g1 - g0))},${Math.round(
          b0 + glowK * (b1 - b0),
        )},${alpha})`;
        ctx.beginPath();
        if (glowK <= 0.001) {
          ctx.moveTo(s.x0, s.y + 0.5);
          ctx.lineTo(s.x1, s.y + 0.5);
        } else {
          // bend the polyline near the cursor: lines flee vertically
          const dir = s.y >= my ? 1 : -1;
          for (let px = s.x0; ; px += STEP) {
            const cx = Math.min(px, s.x1);
            const f = Math.max(0, 1 - Math.hypot(cx - mx, s.y - my) / radius);
            const dy = f * f * lift * dir;
            if (cx === s.x0) ctx.moveTo(cx, s.y + 0.5 + dy);
            else ctx.lineTo(cx, s.y + 0.5 + dy);
            if (cx >= s.x1) break;
          }
        }
        ctx.stroke();
      }
    };

    let raf = 0;
    let running = false;
    let lastX = Infinity;
    let lastY = Infinity;
    const loop = (now: number) => {
      // simulated cursor: a slow Lissajous sweep across the word while idle
      const idle = now - mouse.at > 1800;
      let tx = mouse.x;
      let ty = mouse.y;
      if (idle) {
        if (autoplay) {
          const t = (now - t0) / 1000;
          tx = W * (0.5 + 0.42 * Math.sin(t * 0.55));
          ty = H * (0.5 + 0.26 * Math.sin(t * 1.1 + 0.6));
        } else {
          tx = ty = -9999;
        }
      }
      if (smooth.x < -9000) {
        smooth.x = tx;
        smooth.y = ty;
      }
      smooth.x += (tx - smooth.x) * 0.16;
      smooth.y += (ty - smooth.y) * 0.16;
      // skip identical frames (cursor settled far away)
      if (Math.abs(smooth.x - lastX) > 0.05 || Math.abs(smooth.y - lastY) > 0.05) {
        lastX = smooth.x;
        lastY = smooth.y;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (!running && !reduce) {
        running = true;
        raf = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // only a pointer over (or right next to) the word takes over from the autopilot
      if (x > -radius && y > -radius && x < r.width + radius && y < r.height + radius) {
        mouse.x = x;
        mouse.y = y;
        mouse.at = performance.now();
      }
    };

    const rebuild = () => {
      if (disposed) return;
      build();
      lastX = Infinity;
      draw();
    };
    rebuild();
    // fonts load asynchronously: redraw once the real face is in
    document.fonts?.ready.then(rebuild);

    const io = new IntersectionObserver(([en]) => (en.isIntersecting ? start() : stop()));
    io.observe(root);
    const ro = new ResizeObserver(rebuild);
    ro.observe(root);
    addEventListener("pointermove", onMove, { passive: true });

    return () => {
      disposed = true;
      stop();
      io.disconnect();
      ro.disconnect();
      removeEventListener("pointermove", onMove);
    };
  }, [text, fontWeight, align, gap, radius, lift, color, glow, lineWidth, autoplay, fontFamily]);

  return (
    <div
      ref={rootRef}
      className={className}
      role="img"
      aria-label={text}
      style={{ position: "relative", width: "100%", height: "100%", ...style }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", fontFamily }}
      />
    </div>
  );
}
