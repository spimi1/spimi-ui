"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { StickerStatement, type StickerStatementProps } from "./sticker-statement";

const DEFAULTS = {
  text: "Every word inks in [on cue|0] and some get a [sticker|1] that [pops|2] into [place.|3]",
  from: "#c4c4c4",
  to: "#141414",
  swirl: "#fe8500",
} satisfies Partial<StickerStatementProps>;

const pill = (bg: string, fg: string): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "0.4em",
  height: "1.9em",
  padding: "0 0.9em",
  borderRadius: 999,
  background: bg,
  color: fg,
  fontWeight: 500,
  boxShadow: "0 0.3em 0.8em rgba(0,0,0,0.18)",
});

function Burst({ children }: { children: ReactNode }) {
  const pts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 ? 40 : 50;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
  return (
    <span style={{ position: "relative", display: "inline-grid", placeItems: "center", width: "2.8em", height: "2.8em", color: "#141414", fontWeight: 600 }}>
      <svg viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 0.25em 0.5em rgba(0,0,0,0.2))" }}>
        <polygon points={pts} fill="#f4f4f2" stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <span style={{ position: "relative" }}>{children}</span>
    </span>
  );
}

const Dot = ({ c }: { c: string }) => (
  <svg viewBox="0 0 10 10" style={{ width: "0.7em", height: "0.7em" }}>
    <circle cx="5" cy="5" r="4" fill={c} />
  </svg>
);

const STICKERS: ReactNode[] = [
  <span key="0" style={pill("#141414", "#f4f4f2")}>
    <Dot c="#fe8500" /> now
  </span>,
  <Burst key="1">new</Burst>,
  <span key="2" style={{ ...pill("#f4f4f2", "#141414"), border: "0.12em solid #141414" }}>
    <svg viewBox="0 0 20 10" style={{ width: "1.2em", height: "0.6em" }}>
      <path d="M1 5h16m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    pop
  </span>,
  <span key="3" style={pill("#fe8500", "#141414")}>done</span>,
];

export default function Demo(props: Partial<StickerStatementProps>) {
  const root = useRef<HTMLDivElement>(null);

  // the demo scrolls itself (ping-pong) until someone scrolls or touches it
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let stop = false;
    const t0 = performance.now();
    const end = () => (stop = true);
    const step = (now: number) => {
      if (stop) return;
      const t = ((now - t0) / 1000) * 0.09;
      const k = 0.5 - 0.5 * Math.cos(Math.PI * 2 * t);
      el.scrollTop = k * (el.scrollHeight - el.clientHeight) * 0.92;
      raf = requestAnimationFrame(step);
    };
    const start = setTimeout(() => (raf = requestAnimationFrame(step)), 600);
    const opts = { passive: true, once: true } as const;
    el.addEventListener("wheel", end, opts);
    el.addEventListener("touchstart", end, opts);
    el.addEventListener("pointerdown", end, opts);
    el.addEventListener("keydown", end, opts);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(raf);
      el.removeEventListener("wheel", end);
      el.removeEventListener("touchstart", end);
      el.removeEventListener("pointerdown", end);
      el.removeEventListener("keydown", end);
    };
  }, []);

  return (
    <div
      ref={root}
      tabIndex={0}
      style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden", background: "#d9d9d9", color: "#141414", outline: "none", scrollbarWidth: "none", containerType: "inline-size" }}
    >
      <StickerStatement
        stickers={STICKERS}
        {...DEFAULTS}
        {...props}
        root={root}
        textStyle={{ fontFamily: "var(--font-display)", fontSize: "clamp(22px, 6cqw, 72px)", lineHeight: 1.5 }}
      />
    </div>
  );
}
