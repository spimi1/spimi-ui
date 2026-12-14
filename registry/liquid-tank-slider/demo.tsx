"use client";

import { useEffect, useRef, useState } from "react";
import { LiquidTankSlider, type LiquidTankSliderProps } from "./liquid-tank-slider";

const DEFAULTS = {
  min: 0,
  max: 100,
  unit: "%",
  label: "Fill level",
  ticks: [25, 50, 75],
  color: "#ff6a1f",
  viscosity: 0.18,
  tilt: 0.55,
  splash: 0.42,
} satisfies Partial<LiquidTankSliderProps>;

// The tank alone; an idle hand pours it up and down until someone takes over.
export default function Demo(props: Partial<LiquidTankSliderProps>) {
  const [v, setV] = useState(35);
  const touched = useRef(-1e9);
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(340);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setH(Math.round(Math.max(170, Math.min(440, el.clientHeight * 0.74)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const seq = [82, 18, 64, 100, 40, 8, 72];
    let i = 0;
    const id = setInterval(() => {
      if (performance.now() - touched.current < 4000) return;
      setV(seq[i++ % seq.length]);
    }, 1700);
    return () => clearInterval(id);
  }, []);

  const change = (n: number) => {
    touched.current = performance.now();
    setV(n);
  };

  return (
    <div
      ref={box}
      style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#d9d9d9" }}
    >
      <LiquidTankSlider
        width={Math.round(h * 0.33)}
        height={h}
        {...DEFAULTS}
        {...props}
        value={v}
        onChange={change}
      />
    </div>
  );
}
