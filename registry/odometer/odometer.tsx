"use client";

import { useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

/**
 * Odometer: every digit is a 0-9 strip that slides to its value, the rightmost digit
 * first, with a slight overshoot. Only digits that change move. Numbers are compact
 * by default (9,870 then 12.4k); when the shape of the number changes (a new digit,
 * a "k"), the strips are rebuilt and roll up from zero.
 *
 * LikeBurst: wraps an icon; turning `active` on pops it with an elastic scale and
 * throws a ring of sparks, turning it off gives a smaller pop.
 */

const nf = new Intl.NumberFormat("en-US");
const cf = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
/** 9,870 below ten thousand, 12.4k / 3.1m above */
export const compact = (n: number) => (Math.abs(n) < 10000 ? nf.format(n) : cf.format(n).toLowerCase());

const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

export type OdometerProps = {
  value: number;
  /** turns the number into text; digits roll, everything else is static */
  format?: (n: number) => string;
  /** roll duration of one digit, ms */
  duration?: number;
  /** delay between neighbouring digits (right to left), ms */
  stagger?: number;
  /** CSS easing of the roll; the default overshoots a little */
  easing?: string;
  className?: string;
  style?: CSSProperties;
};

export function Odometer({
  value,
  format = compact,
  duration = 1100,
  stagger = 70,
  easing = "cubic-bezier(0.22, 1.3, 0.36, 1)",
  className,
  style,
}: OdometerProps) {
  const box = useRef<HTMLSpanElement>(null);
  const text = format(value);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shape = text.replace(/\d/g, "0");
    if (el.dataset.shape !== shape) {
      el.dataset.shape = shape;
      el.replaceChildren(
        ...[...text].map((c) => {
          const s = document.createElement("span");
          if (!/\d/.test(c)) {
            s.textContent = c;
            return s;
          }
          s.dataset.strip = "";
          s.style.cssText = "display:flex;flex-direction:column;will-change:transform";
          for (let d = 0; d < 10; d++) {
            const i = document.createElement("i");
            i.textContent = String(d);
            i.style.cssText = "display:block;height:1.25em;font-style:normal;text-align:center";
            s.appendChild(i);
          }
          return s;
        }),
      );
      void el.offsetWidth; // commit the zero position so the first roll animates
    }
    const strips = el.querySelectorAll<HTMLElement>("[data-strip]");
    const digits = text.replace(/\D/g, "");
    strips.forEach((s, i) => {
      s.style.transition = reduce ? "none" : `transform ${duration}ms ${easing}`;
      s.style.transitionDelay = `${(strips.length - 1 - i) * stagger}ms`;
      s.style.transform = `translateY(${-Number(digits[i]) * 10}%)`;
    });
  }, [text, duration, stagger, easing]);

  return (
    <span className={className} style={{ position: "relative", display: "inline-flex", ...style }}>
      <span style={srOnly}>{text}</span>
      <span
        ref={box}
        aria-hidden="true"
        style={{
          display: "inline-flex",
          alignItems: "flex-start",
          height: "1.25em",
          lineHeight: "1.25em",
          overflow: "hidden",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "pre",
        }}
      />
    </span>
  );
}

export type LikeBurstHandle = {
  /** throw sparks and pop, regardless of `active` */
  burst: () => void;
};

export type LikeBurstProps = {
  /** the icon */
  children: ReactNode;
  /** on: pop + sparks; off: a smaller pop. The first value does not animate. */
  active?: boolean;
  /** number of sparks */
  sparks?: number;
  /** how far sparks fly, px (plus up to 70% random) */
  distance?: number;
  /** spark size, px */
  size?: number;
  /** spark colour; with the default blend they invert what is under them */
  color?: string;
  /** mix-blend-mode of the sparks */
  blend?: CSSProperties["mixBlendMode"];
  /** imperative handle: `ref.current.burst()` */
  ref?: Ref<LikeBurstHandle>;
  className?: string;
  style?: CSSProperties;
};

const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const elasticOut = (t: number, p: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin(((t - p / 4) * (2 * Math.PI)) / p) + 1;

export function LikeBurst({
  children,
  active,
  sparks = 12,
  distance = 30,
  size = 5,
  color = "#ffffff",
  blend = "difference",
  ref,
  className,
  style,
}: LikeBurstProps) {
  const root = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const prev = useRef(active);
  const fire = useRef<(on: boolean, withSparks: boolean) => void>(() => {});
  const opts = useRef({ sparks, distance, size, color, blend });

  useEffect(() => {
    opts.current = { sparks, distance, size, color, blend };
  });

  useImperativeHandle(ref, () => ({ burst: () => fire.current(true, true) }), []);

  useEffect(() => {
    const host = root.current;
    const ico = icon.current;
    if (!host || !ico) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rafs = new Set<number>();
    const live = new Set<HTMLElement>();
    const run = (dur: number, tick: (t: number) => void, done?: () => void) => {
      const t0 = performance.now();
      const f = (now: number) => {
        const t = Math.min(1, (now - t0) / dur);
        tick(t);
        rafs.delete(id);
        if (t < 1) {
          id = requestAnimationFrame(f);
          rafs.add(id);
        } else done?.();
      };
      let id = requestAnimationFrame(f);
      rafs.add(id);
    };

    fire.current = (on, withSparks) => {
      if (reduce) return;
      const s0 = on ? 0.55 : 0.8;
      run(700, (t) => {
        ico.style.transform = `scale(${(s0 + (1 - s0) * elasticOut(t, 0.4)).toFixed(4)})`;
      });
      if (!withSparks) return;
      const o = opts.current;
      for (let i = 0; i < o.sparks; i++) {
        const s = document.createElement("i");
        s.style.cssText = `position:absolute;left:50%;top:50%;width:${o.size}px;height:${o.size}px;margin:${-o.size / 2}px 0 0 ${-o.size / 2}px;border-radius:50%;background:${o.color};mix-blend-mode:${o.blend};pointer-events:none`;
        host.appendChild(s);
        live.add(s);
        const a = (i / o.sparks) * Math.PI * 2 + Math.random() * 0.4;
        const d = o.distance + Math.random() * o.distance * 0.7;
        run(
          700 + Math.random() * 300,
          (t) => {
            const p = expoOut(t);
            const k = t * t;
            s.style.transform = `translate(${(Math.cos(a) * d * p).toFixed(2)}px,${(Math.sin(a) * d * p).toFixed(2)}px) scale(${(1.2 * (1 - k)).toFixed(3)})`;
            s.style.opacity = String(1 - k);
          },
          () => {
            s.remove();
            live.delete(s);
          },
        );
      }
    };
    return () => {
      rafs.forEach(cancelAnimationFrame);
      live.forEach((s) => s.remove());
      fire.current = () => {};
    };
  }, []);

  useEffect(() => {
    if (active === undefined || active === prev.current) return;
    prev.current = active;
    fire.current(active, active);
  }, [active]);

  return (
    <span ref={root} className={className} style={{ position: "relative", display: "inline-grid", placeItems: "center", ...style }}>
      <span ref={icon} style={{ display: "inline-grid", placeItems: "center", willChange: "transform" }}>
        {children}
      </span>
    </span>
  );
}
