"use client";

import { useEffect, useRef, type CSSProperties, type RefObject } from "react";

/**
 * DepthGauge: a flask graduation printed on the edge of the page. Fine ticks every 2%, long ticks every
 * 10%; a glowing level marker sinks with the scroll and names the section that owns the middle of the
 * screen. Each stop gets a short tick at its real position that scrolls to it. Pairs with DepthField.
 */
export type DepthGaugeStop = {
  /** name shown next to the marker */
  label: string;
  /** CSS selector of the section (looked up inside `root`); omit for the very top */
  target?: string;
};

export type DepthGaugeProps = {
  /** sections in scroll order */
  stops: DepthGaugeStop[];
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** reading at the bottom of the page */
  max?: number;
  /** unit printed after the reading */
  unit?: string;
  /** marker colour */
  color?: string;
  /** colour of the scale and labels */
  ink?: string;
  /** share of the viewport scrolled before the reading appears (keeps a hero clean) */
  showAfter?: number;
  className?: string;
  style?: CSSProperties;
};

export function DepthGauge({
  stops,
  root,
  max = 500,
  unit = "ml",
  color = "#ffffff",
  ink = "rgba(255,255,255,0.9)",
  showAfter = 0.6,
  className,
  style,
}: DepthGaugeProps) {
  const marker = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const ticks = useRef<(HTMLButtonElement | null)[]>([]);
  const offsets = useRef<number[]>([]);
  const stopsKey = stops.map((s) => `${s.label}\u0000${s.target ?? ""}`).join("\u0001");

  useEffect(() => {
    const box = () => root?.current ?? null;
    const scrollTop = () => box()?.scrollTop ?? scrollY;
    const vpH = () => box()?.clientHeight ?? innerHeight;
    const maxScroll = () => {
      const b = box();
      return Math.max(1, b ? b.scrollHeight - b.clientHeight : document.documentElement.scrollHeight - innerHeight);
    };
    const find = (sel: string) => (box() ?? document).querySelector<HTMLElement>(sel);
    const measure = () => {
      const b = box();
      const top = b ? b.getBoundingClientRect().top - b.scrollTop : -scrollY;
      offsets.current = stops.map((s) => {
        const el = s.target ? find(s.target) : null;
        return el ? el.getBoundingClientRect().top - top : 0;
      });
      offsets.current.forEach((o, i) => {
        const t = ticks.current[i];
        if (!t) return;
        t.style.top = `${Math.min(1, o / maxScroll()) * 100}%`;
        t.style.visibility = "visible";
      });
    };
    const ro = new ResizeObserver(measure);
    const b = box();
    ro.observe(b?.firstElementChild ?? document.body);
    if (b) ro.observe(b);

    let raf = 0;
    let shown = -1;
    const tick = () => {
      const y = scrollTop();
      const p = Math.min(1, y / maxScroll());
      if (marker.current) marker.current.style.top = `${(p * 100).toFixed(3)}%`;
      if (readout.current) readout.current.textContent = String(Math.round(p * max)).padStart(String(max).length, "0");
      if (info.current) info.current.style.opacity = y > vpH() * showAfter ? "1" : "0";
      // the section that owns the middle of the screen is the one named at the marker
      const mid = y + vpH() * 0.5;
      let a = 0;
      offsets.current.forEach((t, i) => mid >= t && (a = i));
      if (a !== shown && name.current) {
        shown = a;
        name.current.textContent = stops[a]?.label ?? "";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
    // stopsKey stands in for `stops` so inline arrays don't restart the loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, root, max, showAfter]);

  const go = (i: number) => {
    const b = root?.current ?? null;
    const top = offsets.current[i] ?? 0;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (b) b.scrollTo({ top, behavior });
    else window.scrollTo({ top, behavior });
  };

  const line = (alpha: number, step: string) =>
    `repeating-linear-gradient(to bottom, color-mix(in srgb, ${ink} ${alpha}%, transparent) 0 1px, transparent 1px ${step})`;

  return (
    <nav
      aria-label="Page depth"
      className={className}
      style={{ position: "absolute", top: "14%", bottom: "8%", left: 0, width: 150, pointerEvents: "none", color: ink, ...style }}
    >
      <div style={{ position: "relative", height: "100%" }}>
        <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: 16, width: 12, background: line(32, "2%") }} />
        <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: 16, width: 24, background: line(62, "10%") }} />
        {stops.map((s, i) => (
          <button
            key={`${s.label}-${i}`}
            type="button"
            ref={(el) => {
              ticks.current[i] = el;
            }}
            onClick={() => go(i)}
            aria-label={`Go to ${s.label}`}
            className="spx-gauge-tick"
            style={{ position: "absolute", left: 0, top: 0, width: 48, height: 24, padding: 0, border: 0, background: "none", cursor: "pointer", pointerEvents: "auto", translate: "0 -50%", visibility: "hidden" }}
          >
            <span aria-hidden="true" style={{ position: "absolute", top: "50%", left: 16, height: 2, translate: "0 -50%", background: ink, opacity: 0.8 }} />
          </button>
        ))}
        <div ref={marker} style={{ position: "absolute", top: 0, left: 8, display: "flex", alignItems: "center", gap: 10, translate: "0 -50%", willChange: "top" }}>
          <span style={{ width: 40, height: 2, borderRadius: 2, background: color, boxShadow: `0 0 14px 2px color-mix(in srgb, ${color} 60%, transparent)` }} />
          <div ref={info} style={{ opacity: 0, display: "flex", flexDirection: "column", width: 92, lineHeight: 1.25, transition: "opacity .5s" }}>
            <span style={{ font: "500 11px/1.3 ui-monospace, var(--font-mono), monospace" }}>
              <span ref={readout}>{"0".padStart(String(max).length, "0")}</span> {unit}
            </span>
            <span ref={name} style={{ fontSize: 12, opacity: 0.6 }}>
              {stops[0]?.label}
            </span>
          </div>
        </div>
      </div>
      <style>{`.spx-gauge-tick>span{width:28px;transition:width .5s cubic-bezier(.34,1.56,.64,1)}.spx-gauge-tick:hover>span,.spx-gauge-tick:focus-visible>span{width:40px}`}</style>
    </nav>
  );
}
