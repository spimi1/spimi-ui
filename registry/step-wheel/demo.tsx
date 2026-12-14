"use client";

import { useEffect, useRef, useState } from "react";
import { StepWheel, type StepWheelProps } from "./step-wheel";

const STEPS = ["Plan", "Team", "Domain", "Theme", "Review", "Launch"];

type DemoProps = Partial<StepWheelProps> & {
  /** spring bounce, forwarded as `spring.bounce` */
  bounce?: number;
};

const DEFAULTS = { rows: 3, angle: 46, dim: 0.35, bounce: 0.18 };

export default function Demo({ bounce, ...props }: DemoProps) {
  const root = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [i, setI] = useState(0);
  const dir = useRef(1);
  const steps = props.steps?.length ? props.steps : STEPS;
  const count = steps.length;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // steps forward to the end, then back: shows the drum turning both ways
  useEffect(() => {
    const t = window.setTimeout(() => {
      setI((v) => {
        if (v + dir.current < 0 || v + dir.current >= count) dir.current *= -1;
        return Math.max(0, Math.min(count - 1, v + dir.current));
      });
    }, 1300);
    return () => window.clearTimeout(t);
  }, [i, count]);

  const fs = Math.max(28, Math.min(96, w / 8));

  return (
    <div
      ref={root}
      style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#111113", color: "#f4f4f7" }}
    >
      <StepWheel
        {...DEFAULTS}
        {...props}
        steps={steps}
        index={i}
        itemHeight={props.itemHeight ?? fs * 1.15}
        spring={{ bounce: bounce ?? DEFAULTS.bounce, duration: 0.55 }}
        style={{ width: "min(90%, 900px)", font: `800 ${fs}px/1 var(--font-display)`, letterSpacing: "-0.045em" }}
      />
    </div>
  );
}
