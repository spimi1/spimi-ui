"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { FormationScroll, type FormationScrollProps } from "./formation-scroll";

const DEFAULTS = {
  formations: "row,ring,grid,wave",
  color: "#f2f2f2",
  indicator: true,
} satisfies Partial<FormationScrollProps>;

const g = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const GLYPHS: ReactNode[] = [
  <circle key="a" {...g} cx="12" cy="12" r="6.5" />,
  <path key="b" {...g} d="M12 5.5 19 18H5z" />,
  <rect key="c" {...g} x="6" y="6" width="12" height="12" rx="1" />,
  <path key="d" {...g} d="M12 5v14M5 12h14" />,
  <path key="e" {...g} d="M12 4.5 19.5 12 12 19.5 4.5 12z" />,
  <path key="f" {...g} d="M6 6l12 12M18 6 6 18" />,
];
const ITEMS = GLYPHS.map((glyph, i) => (
  <svg key={i} viewBox="0 0 24 24" aria-hidden="true" style={{ width: "46%", height: "46%" }}>
    {glyph}
  </svg>
));

export default function Demo(props: Partial<FormationScrollProps>) {
  const root = useRef<HTMLDivElement>(null);

  // scrolls itself down and back up; any wheel/touch/key hands the scroll to the visitor for a while
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const PERIOD = 16;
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
          phase = Math.min(1, Math.max(0, el.scrollTop / max)) / 2;
          driving = true;
        }
        phase += dt / PERIOD;
        // linear ping-pong: the component already holds at every station, so stations get equal time
        el.scrollTop = (1 - Math.abs(1 - 2 * (phase % 1))) * max;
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
      style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden", outline: "none", scrollbarWidth: "none", background: "#111113" }}
    >
      <FormationScroll {...DEFAULTS} {...props} items={ITEMS} root={root} origin={[50, 48]} />
    </div>
  );
}
