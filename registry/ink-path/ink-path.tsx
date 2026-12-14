"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";

/**
 * InkPath: one hand-drawn line that writes itself through your content as you scroll. The path is built
 * from Bézier pieces with continuous tangents: it passes every stop vertically, bends softly between them,
 * and every other segment throws a cursive loop. Scroll progress is mapped through a lookup table that
 * blends page height with arc length, so loops (which go back up) still draw smoothly instead of jumping.
 * A dot rides the tip and each stop lights up when the ink reaches it.
 *
 * Mark stops inside children with `data-ink-stop`; the line passes the centre of a `data-ink-anchor`
 * element inside the stop (or the stop itself). Lit stops get `data-on="true"`.
 */
export type InkPathProps = {
  /** content holding the [data-ink-stop] elements */
  children: ReactNode;
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** ink colour */
  color?: string;
  /** colour of the undrawn path; "none" hides it */
  ghost?: string;
  /** stroke width in px */
  width?: number;
  /** radius of the dot on the tip, 0 hides it */
  head?: number;
  /** throw a cursive loop on every other segment */
  loops?: boolean;
  /** where the line enters at the top, as a share of the width */
  startX?: number;
  /** where the line leaves at the bottom, as a share of the width */
  endX?: number;
  /** reading line: share of the viewport height the tip follows */
  at?: number;
  /** dim stops until the ink reaches them (built-in style); off to style [data-on] yourself */
  dim?: boolean;
  /** called with the number of lit stops whenever it changes */
  onStopChange?: (lit: number) => void;
  className?: string;
  style?: CSSProperties;
};

type Pt = [number, number];

function buildPath(anchors: Pt[], w: number, h: number, startX: number, endX: number, loops: boolean) {
  const f = (n: number) => n.toFixed(1);
  const c = (c1: Pt, c2: Pt, p: Pt) => ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p[0])} ${f(p[1])}`;
  // circle-from-cubics constant
  const K = 0.5523;
  const start: Pt = [w * startX, -20];
  const end: Pt = [w * endX, h + 20];
  if (!anchors.length) return `M${f(start[0])} ${f(start[1])}` + c([start[0], h * 0.4], [end[0], h * 0.6], end);
  const first = anchors[0];
  const d0 = Math.max(120, (first[1] - start[1]) * 0.55);
  let d = `M${f(start[0])} ${f(start[1])}` + c([start[0], start[1] + d0], [first[0], first[1] - d0], first);
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const dy = b[1] - a[1];
    const dir = Math.sign(b[0] - a[0]) || 1;
    if (loops && i % 2 === 0) {
      // swing to a point below, loop up and over against the direction of travel, then carry on
      const r = Math.min(90, Math.max(42, dy * 0.13));
      const m: Pt = [(a[0] + b[0]) / 2 - dir * r * 0.35, a[1] + dy * 0.5];
      const span = Math.abs(m[0] - a[0]);
      d += c([a[0], a[1] + dy * 0.3], [m[0] - dir * span * 0.45, m[1]], m);
      const right: Pt = [m[0] + dir * r, m[1] - r];
      const top: Pt = [m[0], m[1] - 2.2 * r];
      const left: Pt = [m[0] - dir * r, m[1] - r];
      const out: Pt = [m[0] + dir * r * 0.75, m[1]];
      d += c([m[0] + dir * K * r, m[1]], [right[0], right[1] + K * r], right);
      d += c([right[0], right[1] - K * r * 1.1], [top[0] + dir * K * r, top[1]], top);
      d += c([top[0] - dir * K * r, top[1]], [left[0], left[1] - K * r * 1.1], left);
      d += c([left[0], left[1] + K * r], [out[0] - dir * K * r * 1.2, out[1]], out);
      const rest = Math.abs(b[0] - out[0]);
      d += c([out[0] + dir * rest * 0.55, out[1]], [b[0], b[1] - dy * 0.32], b);
    } else {
      d += c([a[0], a[1] + dy * 0.5], [b[0], b[1] - dy * 0.5], b);
    }
  }
  const last = anchors[anchors.length - 1];
  const dl = Math.max(120, (end[1] - last[1]) * 0.5);
  d += c([last[0], last[1] + dl], [end[0], end[1] - dl], end);
  return d;
}

const CSS = `.spx-ink-dim [data-ink-stop]{opacity:.2;transform:scale(.94);transition:opacity .6s cubic-bezier(.22,1,.36,1),transform .8s cubic-bezier(.34,1.4,.64,1)}
.spx-ink-dim [data-ink-stop][data-on="true"]{opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){.spx-ink-dim [data-ink-stop]{opacity:1;transform:none}}`;

export function InkPath({
  children,
  root,
  color = "#141414",
  ghost = "rgba(20,20,20,0.12)",
  width = 14,
  head = 13,
  loops = true,
  startX = 0.86,
  endX = 0.5,
  at = 0.62,
  dim = true,
  onStopChange,
  className,
  style,
}: InkPathProps) {
  const sec = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const ghostRef = useRef<SVGPathElement>(null);
  const ink = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const cb = useRef(onStopChange);

  useEffect(() => {
    cb.current = onStopChange;
  }, [onStopChange]);

  useEffect(() => {
    const el = sec.current;
    const sv = svg.current;
    const g = ghostRef.current;
    const p = ink.current;
    const tip = dot.current;
    if (!el || !sv || !g || !p || !tip) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stops: HTMLElement[] = [];
    let total = 1;
    let lut: { l: number; x: number; y: number; g: number }[] = [];
    let stopLen: number[] = [];

    const build = () => {
      stops = Array.from(el.querySelectorAll<HTMLElement>("[data-ink-stop]"));
      const box = el.getBoundingClientRect();
      const w = el.clientWidth;
      const h = el.scrollHeight;
      sv.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const anchors: Pt[] = stops.map((st) => {
        const r = (st.querySelector("[data-ink-anchor]") ?? st).getBoundingClientRect();
        return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
      });
      const d = buildPath(anchors, w, h, startX, endX, loops);
      g.setAttribute("d", d);
      p.setAttribute("d", d);
      total = Math.max(1, p.getTotalLength());
      p.style.strokeDasharray = `${total}`;
      lut = [];
      const n = 900;
      let cm = -Infinity;
      for (let i = 0; i <= n; i++) {
        const l = (total * i) / n;
        const q = p.getPointAtLength(l);
        cm = Math.max(cm, q.y);
        // progress blends the running max height with arc length, so loops draw smoothly
        lut.push({ l, x: q.x, y: q.y, g: 0.6 * cm + 0.4 * (l / total) * h });
      }
      stopLen = anchors.map(([ax, ay]) => {
        let best = 0;
        let bd = Infinity;
        for (const s of lut) {
          const dd = (s.x - ax) ** 2 + (s.y - ay) ** 2;
          if (dd < bd) {
            bd = dd;
            best = s.l;
          }
        }
        return best;
      });
    };

    let shown = -1;
    let raf = 0;
    const frame = () => {
      raf = 0;
      if (!lut.length) return;
      const box = root?.current ?? null;
      const vpTop = box ? box.getBoundingClientRect().top : 0;
      const vpH = box ? box.clientHeight : innerHeight;
      const target = vpTop + vpH * at - el.getBoundingClientRect().top;
      let len = total;
      if (!reduce) {
        len = 0;
        for (let i = 0; i < lut.length; i++) {
          const s1 = lut[i];
          if (s1.g >= target) {
            const s0 = lut[Math.max(0, i - 1)];
            const k = s1.g === s0.g ? 1 : (target - s0.g) / (s1.g - s0.g);
            len = s0.l + (s1.l - s0.l) * Math.min(1, Math.max(0, k));
            break;
          }
          len = s1.l;
        }
      }
      p.style.strokeDashoffset = `${total - len}`;
      const pt = lut[Math.min(lut.length - 1, Math.round((len / total) * (lut.length - 1)))];
      tip.setAttribute("cx", pt.x.toFixed(1));
      tip.setAttribute("cy", pt.y.toFixed(1));
      tip.style.opacity = len > 4 && len < total - 4 ? "1" : "0";
      let on = 0;
      stopLen.forEach((sl, i) => {
        const v = len >= sl - 10;
        if (v) on = i + 1;
        const st = stops[i];
        if (st && st.dataset.on !== String(v)) st.dataset.on = String(v);
      });
      if (on !== shown) {
        shown = on;
        cb.current?.(on);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const rebuild = () => {
      build();
      frame();
    };
    const ro = new ResizeObserver(rebuild);
    ro.observe(el);
    let dead = false;
    document.fonts?.ready.then(() => !dead && rebuild());
    const target = root?.current ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      dead = true;
      ro.disconnect();
      target.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [root, loops, startX, endX, at]);

  return (
    <div ref={sec} className={[dim ? "spx-ink-dim" : "", className].filter(Boolean).join(" ") || undefined} style={{ position: "relative", ...style }}>
      {dim && <style>{CSS}</style>}
      <svg ref={svg} aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
        <path ref={ghostRef} fill="none" stroke={ghost} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        <path ref={ink} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        <circle ref={dot} r={head} fill={color} style={{ opacity: 0 }} />
      </svg>
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
    </div>
  );
}
