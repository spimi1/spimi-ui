"use client";

import { useEffect, useRef } from "react";
import { DepthField, type DepthFieldProps } from "./depth-field";

const DEFAULTS = {
  shallow: "#3a3a3f",
  mid: "#18181a",
  deep: "#040404",
  light: "#f2f2f2",
  particles: 1,
} satisfies Partial<DepthFieldProps>;

export default function Demo(props: Partial<DepthFieldProps>) {
  const root = useRef<HTMLDivElement>(null);

  // dives and surfaces on its own (eased, so the particles stretch with the speed);
  // any wheel/touch/key hands the scroll to the visitor until they leave it alone for a while
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const PERIOD = 12;
    // the autopilot turns back before the black bottom, so a preview never sits on a dark frame
    const REACH = 0.55;
    let raf = 0;
    let last = performance.now();
    let idleUntil = last + 700;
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
          // pick up from wherever the visitor left it
          phase = Math.acos(1 - 2 * Math.min(1, Math.max(0, el.scrollTop / (max * REACH)))) / (2 * Math.PI);
          driving = true;
        }
        phase += dt / PERIOD;
        el.scrollTop = (0.5 - 0.5 * Math.cos(2 * Math.PI * phase)) * max * REACH;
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
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#111113" }}>
      <DepthField {...DEFAULTS} {...props} root={root} />
      <div ref={root} tabIndex={0} aria-label="Scroll to dive" style={{ position: "absolute", inset: 0, overflowY: "auto", outline: "none", scrollbarWidth: "none" }}>
        <div style={{ height: "500%" }} />
      </div>
    </div>
  );
}
