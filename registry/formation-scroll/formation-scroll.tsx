"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";

/**
 * FormationScroll: a pinned section where scroll walks through stations. A set of tiles travels with you
 * and changes formation at every station (a row, a spinning ring, a grid, a collapse...). Progress is
 * stair-stepped: each formation holds while you read, then eases into the next. Optional station panels
 * sink past behind the tiles like strata, one per formation.
 */
export type Placement = {
  /** px from the formation centre */
  x: number;
  y: number;
  /** scale, 1 = item size */
  s?: number;
  /** opacity */
  o?: number;
  /** rotation in degrees */
  r?: number;
};

/**
 * Places item i of n. `size` is the item size in px, `p` the overall 0-1 progress (use it for drift
 * or spin), `local` the 0-1 progress through this formation's hold.
 */
export type Formation = (i: number, n: number, size: number, p: number, local: number) => Placement;

export type FormationName = "row" | "column" | "ring" | "grid" | "wave" | "scatter" | "collapse";

export type FormationScrollProps = {
  /** the tiles; strings or any ReactNode */
  items: ReactNode[];
  /** one formation per station: a preset name or your own function; also takes preset names as one
   *  comma-separated string, e.g. "row,ring,grid" */
  formations?: (FormationName | Formation)[] | string;
  /** optional panel per station, stacked and scrolled past behind the tiles */
  stations?: ReactNode[];
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** 0-1 override for the scroll progress */
  progress?: number;
  /** scroll length in viewport heights */
  length?: number;
  /** formation centre inside the stage, in % */
  origin?: [number, number];
  /** item size in px; by default it scales with the stage */
  itemSize?: number;
  /** tile colour: text, glass tint and border are mixed from it, and the indicator uses it */
  color?: string;
  /** style for every tile (the default is a frosted glass square) */
  itemStyle?: CSSProperties;
  /** show a segmented progress bar */
  indicator?: boolean;
  /** called with the station index when it changes */
  onStationChange?: (station: number) => void;
  className?: string;
  style?: CSSProperties;
  /** extra content laid over the stage */
  children?: ReactNode;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const FORMATIONS: Record<FormationName, Formation> = {
  row: (i, n, S) => ({ x: (i - (n - 1) / 2) * S * 1.16, y: 0 }),
  column: (i, n, S) => ({ x: 0, y: (i - (n - 1) / 2) * S * 0.8, s: 0.66 }),
  ring: (i, n, S, p) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + Math.max(0, p - 0.1) * 7;
    const R = S * 1.75 * Math.max(1, n / 6);
    return { x: Math.cos(a) * R, y: Math.sin(a) * R, s: 0.58 };
  },
  grid: (i, n, S) => {
    const cols = Math.ceil(Math.sqrt(n * 1.5));
    const rows = Math.ceil(n / cols);
    const c = i % cols, r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
    return { x: (c - (inRow - 1) / 2) * S * 0.92, y: (r - (rows - 1) / 2) * S * 0.92, s: 0.8, r: 0 };
  },
  wave: (i, n, S, p) => ({ x: (i - (n - 1) / 2) * S * 0.9, y: Math.sin(i * 0.9 + p * 14) * S * 0.6, s: 0.72, r: Math.cos(i * 0.9 + p * 14) * 14 }),
  scatter: (i, n, S, p) => ({
    x: (hash(i) - 0.5) * S * 5.5,
    y: (hash(i + 17) - 0.5) * S * 3.2 - p * S * 0.6,
    s: 0.55 + hash(i + 5) * 0.4,
    r: (hash(i + 9) - 0.5) * 70,
  }),
  collapse: (i, n, S, p) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + Math.max(0, p - 0.1) * 7;
    const R = S * 2.2 * Math.max(1, n / 6);
    return { x: Math.cos(a) * R, y: Math.sin(a) * R, s: 0.13, o: 0 };
  },
};

const mixc = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
const tile = (c: string): CSSProperties => ({
  display: "grid",
  placeItems: "center",
  borderRadius: "18%",
  background: mixc(c, 8),
  border: `1px solid ${mixc(c, 18)}`,
  boxShadow: `inset 0 1px 0 ${mixc(c, 25)}, 0 20px 40px -18px rgba(0,0,0,0.6)`,
  backdropFilter: "blur(10px)",
  WebkitBackdropFilter: "blur(10px)",
  color: c,
  fontFamily: "ui-monospace, var(--font-mono), monospace",
  fontWeight: 500,
});

const parse = (f: FormationScrollProps["formations"]): (FormationName | Formation)[] =>
  typeof f === "string"
    ? (f.split(",").map((s) => s.trim()).filter(Boolean) as FormationName[])
    : f ?? ["row", "ring", "collapse"];

export function FormationScroll({
  items,
  formations: formationsProp,
  stations,
  root,
  progress,
  length = 4.2,
  origin = [50, 46],
  itemSize,
  color = "#f2f2f2",
  itemStyle,
  indicator = true,
  onStationChange,
  className,
  style,
  children,
}: FormationScrollProps) {
  const sec = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLDivElement | null)[]>([]);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const formations = parse(formationsProp);
  const prog = useRef(progress);
  const cb = useRef(onStationChange);
  const forms = useRef(formations);
  const M = Math.max(1, formations.length);
  const formKey = formations.map((f) => (typeof f === "string" ? f : "fn")).join(",");

  useEffect(() => {
    prog.current = progress;
    cb.current = onStationChange;
    forms.current = formations;
  });

  useEffect(() => {
    const el = sec.current;
    const st = stage.current;
    if (!el || !st) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = () => root?.current ?? null;
    const vpH = () => box()?.clientHeight ?? innerHeight;
    tiles.current.length = items.length;
    bars.current.length = M;

    const size = () => {
      if (box()) {
        el.style.height = `${length * vpH()}px`;
        st.style.height = `${vpH()}px`;
      }
      last = -1;
      kick();
    };

    // transition j eases from station j to j+1 around (j+1)/M; the gaps between are holds
    const w = 0.66 / M;
    const stair = (p: number) => {
      let q = 0;
      for (let j = 0; j < M - 1; j++) q += ease(clamp01((p - ((j + 1) / M - w / 2)) / w));
      return q;
    };
    const hold = (p: number, k: number) => {
      const a = k === 0 ? 0 : k / M + w / 2;
      const b = k === M - 1 ? 1 : (k + 1) / M - w / 2;
      return clamp01((p - a) / Math.max(1e-3, b - a));
    };
    const fn = (k: number): Formation => {
      const f = forms.current[Math.min(forms.current.length - 1, k)] ?? "row";
      return typeof f === "string" ? FORMATIONS[f] ?? FORMATIONS.row : f;
    };

    let last = -1;
    let shown = -1;
    let raf = 0;
    let visible = false;
    const frame = () => {
      raf = 0;
      if (!visible) return;
      const r = el.getBoundingClientRect();
      const top = r.top - (box()?.getBoundingClientRect().top ?? 0);
      const pc = prog.current;
      const p = typeof pc === "number" ? clamp01(pc) : clamp01(-top / Math.max(1, r.height - vpH()));
      if (Math.abs(p - last) > 0.0004) {
        last = p;
        const q = reduce ? Math.round(stair(p)) : stair(p);
        if (track.current) track.current.style.transform = `translate3d(0,${(-q * 100).toFixed(3)}%,0)`;
        const k = Math.min(M - 1, Math.floor(q));
        const e = q - k;
        const S = itemSize ?? Math.min(st.clientWidth * 0.11, st.clientHeight * 0.13, 120);
        const n = tiles.current.length;
        const fa = fn(k), fb = fn(Math.min(M - 1, k + 1));
        const la = hold(p, k), lb = hold(p, Math.min(M - 1, k + 1));
        tiles.current.forEach((t, i) => {
          if (!t) return;
          const A = fa(i, n, S, p, la);
          const B = e > 0 ? fb(i, n, S, p, lb) : A;
          const mix = (a: number | undefined, b: number | undefined, d: number) => (a ?? d) + ((b ?? d) - (a ?? d)) * e;
          const x = mix(A.x, B.x, 0), y = mix(A.y, B.y, 0);
          const s = mix(A.s, B.s, 1), o = mix(A.o, B.o, 1), rot = mix(A.r, B.r, 0);
          t.style.width = t.style.height = `${S}px`;
          t.style.fontSize = `${S * 0.5}px`;
          t.style.transform = `translate3d(${(x - S / 2).toFixed(1)}px,${(y - S / 2).toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg) scale(${s.toFixed(3)})`;
          t.style.opacity = String(clamp01(o));
        });
        const sNow = Math.round(q);
        bars.current.forEach((b, i) => b && (b.style.opacity = i <= sNow ? "1" : "0.18"));
        if (sNow !== shown) {
          shown = sNow;
          cb.current?.(sNow);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        cancelAnimationFrame(raf);
        raf = 0;
        kick();
      },
      { root: box() },
    );
    io.observe(el);
    const ro = new ResizeObserver(size);
    ro.observe(st);
    const b = box();
    if (b) ro.observe(b);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [root, length, M, formKey, itemSize, items.length]);

  return (
    <section ref={sec} className={className} style={{ position: "relative", height: `${length * 100}svh`, ...style }}>
      <div ref={stage} style={{ position: "sticky", top: 0, height: "100svh", overflow: "hidden" }}>
        {stations && (
          <div ref={track} style={{ position: "absolute", inset: 0, willChange: "transform" }}>
            {stations.map((s, i) => (
              <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${i * 100}%`, height: "100%" }}>
                {s}
              </div>
            ))}
          </div>
        )}
        <div aria-hidden="true" style={{ position: "absolute", left: `${origin[0]}%`, top: `${origin[1]}%`, width: 0, height: 0, pointerEvents: "none" }}>
          {items.map((it, i) => (
            <div
              key={i}
              ref={(n) => {
                tiles.current[i] = n;
              }}
              style={{ position: "absolute", left: 0, top: 0, width: 80, height: 80, willChange: "transform", ...tile(color), ...itemStyle }}
            >
              {it}
            </div>
          ))}
        </div>
        {children}
        {indicator && M > 1 && (
          <div aria-hidden="true" style={{ position: "absolute", left: "clamp(16px, 4%, 48px)", bottom: "6%", display: "flex", gap: 6, width: "min(60%, 360px)", color }}>
            {Array.from({ length: M }, (_, i) => (
              <span
                key={i}
                ref={(n) => {
                  bars.current[i] = n;
                }}
                style={{ flex: 1, height: 3, borderRadius: 3, background: "currentColor", opacity: i ? 0.18 : 1, transition: "opacity .5s" }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
