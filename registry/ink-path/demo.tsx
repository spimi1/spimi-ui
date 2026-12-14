"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { InkPath, type InkPathProps } from "./ink-path";

const DEFAULTS = {
  color: "#141414",
  width: 14,
  head: 13,
  loops: true,
  startX: 0.86,
} satisfies Partial<InkPathProps>;

const BG = "#d9d9d9";
const g = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const GLYPHS: ReactNode[] = [
  <circle key="a" {...g} cx="12" cy="12" r="6.5" />,
  <path key="b" {...g} d="M12 5.5 19 18H5z" />,
  <rect key="c" {...g} x="6" y="6" width="12" height="12" rx="1.5" />,
  <path key="d" {...g} d="M12 3l2.6 5.6L20 10l-4 4.2.9 6.3L12 17.8 7.1 20.5 8 14.2 4 10l5.4-1.4z" />,
  <path key="e" {...g} d="M5 12l5 5L20 7" />,
];
const TILT = [-8, 6, -5, 8, -6];

export default function Demo(props: Partial<InkPathProps>) {
  const root = useRef<HTMLDivElement>(null);
  const ink = props.color ?? DEFAULTS.color;

  // scrolls itself down and back up; any wheel/touch/key hands the scroll to the visitor for a while
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const PERIOD = 18;
    let raf = 0;
    let last = performance.now();
    let idleUntil = last + 900;
    let phase = 0;
    let driving = false;
    let visible = true;
    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const max = el.scrollHeight - el.clientHeight;
      if (now >= idleUntil && max > 0) {
        if (!driving) {
          phase = Math.acos(1 - 2 * Math.min(1, Math.max(0, el.scrollTop / max))) / (2 * Math.PI);
          driving = true;
        }
        phase += dt / PERIOD;
        el.scrollTop = (0.5 - 0.5 * Math.cos(2 * Math.PI * phase)) * max;
      }
      if (visible) raf = requestAnimationFrame(step);
    };
    const hold = () => {
      driving = false;
      idleUntil = performance.now() + 4000;
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    });
    io.observe(el);
    const evs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    evs.forEach((ev) => el.addEventListener(ev, hold, { passive: true }));
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      evs.forEach((ev) => el.removeEventListener(ev, hold));
    };
  }, []);

  return (
    <div
      ref={root}
      tabIndex={0}
      style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden", outline: "none", scrollbarWidth: "none", containerType: "size", background: BG }}
    >
      <InkPath {...DEFAULTS} {...props} root={root} style={{ padding: "30cqh 0 46cqh" }}>
        <div style={{ display: "grid", gap: "44cqh" }}>
          {GLYPHS.map((glyph, i) => (
            <div
              key={i}
              data-ink-stop
              style={{
                justifySelf: i % 2 ? "start" : "end",
                margin: i % 2 ? "0 0 0 16%" : "0 16% 0 0",
                display: "grid",
                placeItems: "center",
                width: "clamp(40px, 15cqh, 92px)",
                aspectRatio: "1",
                borderRadius: "22%",
                background: ink,
                color: BG,
                rotate: `${TILT[i]}deg`,
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "54%", height: "54%" }}>
                {glyph}
              </svg>
            </div>
          ))}
        </div>
      </InkPath>
    </div>
  );
}
