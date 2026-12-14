"use client";

import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * XrayLens: a scanner lens that follows the pointer on a critically damped spring and shows a hidden
 * layer through a soft-edged circle, framed by a thin ring with crosshair ticks and a live address
 * readout. With no pointer over it (touch, idle, gallery previews) the lens drifts on its own.
 */
export type XrayLensProps = {
  /** the top layer, always visible */
  children?: ReactNode;
  /** the hidden layer shown inside the lens; defaults to a generated memory dump */
  reveal?: ReactNode;
  /** lens radius in px */
  size?: number;
  /** share of the radius that fades out at the edge: 0 = hard edge, 1 = soft all the way to the centre */
  feather?: number;
  /** spring stiffness: higher follows tighter (always critically damped, never overshoots) */
  stiffness?: number;
  /** ring and readout colour */
  ringColor?: string;
  /** show the hex address readout under the ring */
  label?: boolean;
  /** drift on its own when no pointer is over the component */
  drift?: boolean;
  className?: string;
  style?: CSSProperties;
};

export type MemoryDumpProps = {
  /** words scattered between the bytes */
  words?: string[];
  /** words that glow */
  hot?: string[];
  color?: string;
  /** glow colour of hot words */
  glow?: string;
  /** background behind the dump */
  background?: string;
  rows?: number;
  /** seed for the generator, so server and client render the same dump */
  seed?: number;
  style?: CSSProperties;
};

const WORDS = [
  "heap", "stack", "frame", "buffer", "cache", "index", "token", "thread", "mutex", "socket", "vector", "pointer",
  "segment", "allocator", "checksum", "session", "texture", "shader", "glyph", "utf-8", "0xDEADBEEF", "0xCAFEBABE",
  "hello, world", "null", "vtable", "gc root", "page fault", "mmap", "kernel", "inode", "payload", "nonce",
  "hidden", "signal", "found you", "secret",
];
const HOT = ["hidden", "signal", "found you", "secret", "0xDEADBEEF"];

function dump(rows: number, words: string[], hot: string[], seed: number) {
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const hex = (n: number) => Math.floor(rnd() * 16 ** n).toString(16).toUpperCase().padStart(n, "0");
  const hotSet = new Set(hot);
  const out: { addr: string; parts: { bytes: string; word: string; hot: boolean }[] }[] = [];
  let base = 0x41cf33bb0000;
  for (let i = 0; i < rows; i++) {
    base += 0x10 + Math.floor(rnd() * 0x400) * 0x10;
    const parts = [];
    for (let k = 0; k < 4; k++) {
      const word = words[Math.floor(rnd() * words.length)] ?? "";
      parts.push({ bytes: Array.from({ length: 10 }, () => hex(2)).join(" "), word, hot: hotSet.has(word) });
    }
    out.push({ addr: `0x${base.toString(16).toUpperCase()}`, parts });
  }
  return out;
}

/** A plausible, harmless hex dump: address, then byte runs and strings. Deterministic per seed. */
export function MemoryDump({
  words = WORDS,
  hot = HOT,
  color = "#d8d8dc",
  glow = "#ffffff",
  background = "#060606",
  rows = 70,
  seed = 7,
  style,
}: MemoryDumpProps) {
  const lines = useMemo(() => dump(rows, words, hot, seed), [words, hot, rows, seed]);

  return (
    <div style={{ position: "absolute", inset: -12, overflow: "hidden", background, color, font: "500 11px/1.5 ui-monospace, var(--font-mono), monospace", ...style }}>
      {lines.map((l, i) => (
        <div key={i} style={{ whiteSpace: "nowrap" }}>
          <span style={{ opacity: 0.45 }}>{l.addr}</span>
          {l.parts.map((p, k) => (
            <span key={k}>
              {"  "}
              <span style={{ opacity: 0.55 }}>{p.bytes}</span>
              {"  "}
              <span style={p.hot ? { color: "#fff", textShadow: `0 0 8px ${glow}, 0 0 22px ${glow}` } : undefined}>{p.word}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

const tick = (ring: string, vertical: boolean): CSSProperties => {
  const dir = vertical ? "180deg" : "90deg";
  const mask = `linear-gradient(${dir}, #000 0 9px, transparent 9px calc(100% - 9px), #000 calc(100% - 9px))`;
  return vertical
    ? { position: "absolute", left: "50%", top: -9, width: 1, height: "calc(100% + 18px)", background: ring, maskImage: mask, WebkitMaskImage: mask }
    : { position: "absolute", top: "50%", left: -9, height: 1, width: "calc(100% + 18px)", background: ring, maskImage: mask, WebkitMaskImage: mask };
};

export function XrayLens({
  children,
  reveal,
  size = 170,
  feather = 0.55,
  stiffness = 140,
  ringColor = "rgba(236,236,240,0.4)",
  label = true,
  drift = true,
  className,
  style,
}: XrayLensProps) {
  const root = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  // read every frame, so tuning them never resets the lens position
  const live = useRef({ stiffness, drift });
  useEffect(() => {
    live.current = { stiffness, drift };
  });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r0 = el.getBoundingClientRect();
    let tx = r0.width * 0.68, ty = r0.height * 0.42;
    let x = tx, y = ty, vx = 0, vy = 0;
    let raf = 0, last = performance.now(), inside = false, lastMove = -1e9;
    const set = () => {
      el.style.setProperty("--lx", `${x.toFixed(1)}px`);
      el.style.setProperty("--ly", `${y.toFixed(1)}px`);
      if (readout.current) readout.current.textContent = `0x${(0x7ff600000000 + Math.floor(x * 4096 + y * 64)).toString(16).toUpperCase()}`;
    };
    // only a pointer actually over the component steers the lens
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && e.pointerType !== "touch";
      if (!inside) return;
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      lastMove = performance.now();
    };
    const onLeave = () => (inside = false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { stiffness: k, drift: wander } = live.current;
      if (wander && (!inside || now - lastMove > 4000)) {
        const r = el.getBoundingClientRect();
        const t = now / 1000;
        tx = r.width * (0.5 + 0.32 * Math.sin(t * 0.37));
        ty = r.height * (0.5 + 0.28 * Math.sin(t * 0.53 + 1));
      }
      // critically damped spring: follows without lag spikes, never overshoots
      const c = 2 * Math.sqrt(k);
      vx += (k * (tx - x) - c * vx) * dt;
      vy += (k * (ty - y) - c * vy) * dt;
      x += vx * dt;
      y += vy * dt;
      set();
      raf = requestAnimationFrame(step);
    };
    set();
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (e.isIntersecting && !reduce) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const solid = (1 - Math.min(1, Math.max(0, feather))) * 100;
  const mask = `radial-gradient(circle var(--lens) at var(--lx, 68%) var(--ly, 42%), #000 0, #000 ${solid.toFixed(1)}%, transparent 100%)`;

  return (
    <div
      ref={root}
      className={className}
      style={{ position: "relative", overflow: "hidden", ["--lens" as string]: `${size}px`, ...style }}
    >
      {children}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", maskImage: mask, WebkitMaskImage: mask }}>
        {reveal ?? <MemoryDump />}
      </div>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "var(--lx, 68%)",
          top: "var(--ly, 42%)",
          width: size * 1.5,
          height: size * 1.5,
          translate: "-50% -50%",
          borderRadius: "50%",
          border: `1px solid ${ringColor}`,
          boxShadow: "inset 0 0 50px rgba(255,255,255,0.06), 0 0 0 1px rgba(0,0,0,0.4)",
          pointerEvents: "none",
        }}
      >
        <span style={tick(ringColor, true)} />
        <span style={tick(ringColor, false)} />
        {label && (
          <span
            ref={readout}
            style={{ position: "absolute", left: "50%", top: "calc(100% + 12px)", translate: "-50% 0", font: "500 10px ui-monospace, var(--font-mono), monospace", letterSpacing: "0.08em", color: ringColor, whiteSpace: "nowrap" }}
          />
        )}
      </div>
    </div>
  );
}
