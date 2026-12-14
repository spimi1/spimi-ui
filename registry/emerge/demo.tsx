"use client";

import { useEffect, useRef } from "react";
import { Emerge, type EmergeProps } from "./emerge";

type DemoProps = Partial<EmergeProps> & {
  /** comma-separated lines */
  lines?: string;
};

const LINES = "Below the surface, Out of the haze, Into focus, Clear.";
const DEFAULTS = { strength: 80, blur: 5, distance: 0.55 } satisfies Partial<EmergeProps>;

// Its own scroll container that drifts up and down by itself; any real input takes over for a while.
export default function Demo({ lines = LINES, children, ...props }: DemoProps) {
  const root = useRef<HTMLDivElement>(null);
  const list = lines
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    let pos = el.scrollTop;
    let dir = 1;
    let pausedUntil = 0;
    let visible = true;
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now > pausedUntil) {
        const max = el.scrollHeight - el.clientHeight;
        pos += dir * dt * el.clientHeight * 0.12;
        if (pos >= max) {
          pos = max;
          dir = -1;
        } else if (pos <= 0) {
          pos = 0;
          dir = 1;
        }
        el.scrollTop = pos;
      } else {
        pos = el.scrollTop;
      }
      if (visible) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const pause = () => {
      pausedUntil = performance.now() + 4000;
    };
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    });
    io.observe(el);
    const opts = { passive: true } as const;
    el.addEventListener("wheel", pause, opts);
    el.addEventListener("touchstart", pause, opts);
    el.addEventListener("pointerdown", pause, opts);
    el.addEventListener("keydown", pause);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      el.removeEventListener("wheel", pause);
      el.removeEventListener("touchstart", pause);
      el.removeEventListener("pointerdown", pause);
      el.removeEventListener("keydown", pause);
    };
  }, []);

  return (
    <div
      ref={root}
      tabIndex={0}
      style={{ position: "absolute", inset: 0, overflowY: "auto", background: "#d9d9d9", color: "#111113", outline: "none", scrollbarWidth: "none", containerType: "size" }}
    >
      <div style={{ padding: "40cqh 6% 40cqh", display: "grid", gap: "20cqh", textAlign: "center" }}>
        {(list.length ? list : [children ?? "Below the surface"]).map((t, i) => (
          <Emerge
            key={i}
            {...DEFAULTS}
            {...props}
            root={root}
            style={{ margin: 0, font: "800 clamp(34px, 9cqw, 120px)/0.95 var(--font-display)", letterSpacing: "-0.04em" }}
          >
            {t}
          </Emerge>
        ))}
      </div>
    </div>
  );
}
