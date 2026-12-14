"use client";

import { Fragment, useEffect, useMemo, useRef, type CSSProperties, type ElementType, type ReactNode, type RefObject } from "react";

/**
 * StickerStatement: a pinned manifesto that inks itself word by word as you scroll. `[word|n]` in the
 * text pins sticker n to that word; when the ink reaches the word the sticker pops in with a back-ease
 * overshoot while untwisting into its tilt. Optional hand-drawn swirls draw themselves at the sides.
 */
export type StickerStatementProps = {
  /** the statement; `[word|n]` (or `[two words|n]`) pins sticker n to that word */
  text: string;
  /** sticker contents, indexed by n; they inherit 0.34em of the statement size */
  stickers?: ReactNode[];
  /** resting tilt of each sticker in degrees */
  tilts?: number[];
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** 0-1 override for the scroll progress */
  progress?: number;
  /** pin the statement while it plays */
  pin?: boolean;
  /** scroll length when pinned, in viewport heights */
  length?: number;
  /** word colour before it is inked */
  from?: string;
  /** word colour once inked */
  to?: string;
  /** colour of two swirls drawn at the sides; omit for none */
  swirl?: string;
  as?: ElementType;
  /** style of the statement text (size, weight, max width) */
  textStyle?: CSSProperties;
  className?: string;
  style?: CSSProperties;
};

const TILTS = [-7, 5, -4, 7, -5, 6];
const SPAN = 1000;
const SWIRL = "M150 20c90 40 130 150 70 230-50 66-160 60-170-10-9-62 70-96 120-60 70 50 60 170-10 230-40 34-90 60-140 80";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** back ease-out with a strong overshoot (2) */
const outBack = (t: number) => {
  const u = 1 - t;
  return 1 - (3 * u * u * u - 2 * u * u);
};

type Token = { w: string; n?: number };

function parse(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/\[([^\]|]+)\|(\d+)\]|\S+/g)) out.push(m[1] ? { w: m[1], n: Number(m[2]) } : { w: m[0] });
  return out;
}

export function StickerStatement({
  text,
  stickers = [],
  tilts = TILTS,
  root,
  progress,
  pin = true,
  length = 2.6,
  from = "rgba(20,20,20,0.16)",
  to = "#141414",
  swirl,
  as: Tag = "p",
  textStyle,
  className,
  style,
}: StickerStatementProps) {
  const sec = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const prog = useRef<number | undefined>(progress);
  const tokens = useMemo(() => parse(text), [text]);
  const tiltOf = (n: number) => tilts[n % tilts.length] ?? 0;
  const tiltKey = tilts.join(",");

  useEffect(() => {
    prog.current = progress;
  }, [progress]);

  useEffect(() => {
    const el = sec.current;
    const st = stage.current;
    if (!el || !st) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const words = [...el.querySelectorAll<HTMLElement>("[data-w]")];
    const swirls = [...el.querySelectorAll<SVGPathElement>("[data-swirl]")];
    const box = () => root?.current ?? null;
    const vpH = () => box()?.clientHeight ?? innerHeight;
    const pinned = pin && !reduce;

    // inside a scroll container the pin is sized from the container, not the window
    const size = () => {
      if (!pinned) {
        el.style.height = "auto";
        st.style.position = "relative";
        st.style.height = "auto";
        return;
      }
      if (box()) {
        el.style.height = `${length * vpH()}px`;
        st.style.height = `${vpH()}px`;
      }
    };
    size();
    const ro = new ResizeObserver(size);
    const b = box();
    if (b) ro.observe(b);

    const target = () => {
      const p = prog.current;
      if (typeof p === "number") return clamp01(p);
      if (reduce) return 1;
      const r = el.getBoundingClientRect();
      const top = r.top - (box()?.getBoundingClientRect().top ?? 0);
      const h = vpH();
      return pinned ? clamp01(-top / Math.max(1, r.height - h)) : clamp01((h * 0.9 - top) / (r.height + h * 0.5));
    };

    let cur = -1;
    let raf = 0;
    let last = performance.now();
    const apply = (p: number) => {
      const T = p * (SPAN + 1);
      words.forEach((w, i) => {
        const pos = (i / words.length) * SPAN * 0.86;
        const k = clamp01((T - pos) / 120);
        w.style.color = k <= 0 ? from : k >= 1 ? to : `color-mix(in srgb, ${to} ${(k * 100).toFixed(1)}%, ${from})`;
        const s = w.querySelector<HTMLElement>("[data-sticker]");
        if (s) {
          const r = Number(s.dataset.r) || 0;
          const q = outBack(clamp01((T - pos - 40) / 70));
          const sc = Math.max(0, q);
          s.style.transform = `translateX(-50%) rotate(${(r - 25 * (1 - q)).toFixed(2)}deg) scale(${sc.toFixed(3)})`;
          s.style.visibility = sc > 0.001 ? "visible" : "hidden";
        }
      });
      const sw = clamp01(p / 0.35);
      swirls.forEach((s) => (s.style.strokeDashoffset = String(1500 * (1 - (1 - (1 - sw) ** 3)))));
    };
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = target();
      // a short lerp so the timeline trails the scroll softly
      const next = cur < 0 || reduce ? t : cur + (t - cur) * (1 - Math.exp(-dt * 10));
      if (Math.abs(next - cur) > 1e-4) {
        cur = Math.abs(next - t) < 1e-4 ? t : next;
        apply(cur);
      }
      if (cur !== t) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    kick();
    const scroller = box() ?? window;
    scroller.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    // a controlled `progress` has no scroll event: poll it cheaply while on screen
    let poll = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        clearInterval(poll);
        if (e.isIntersecting && typeof prog.current === "number") poll = window.setInterval(kick, 50);
        kick();
      },
      { root: b },
    );
    io.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(poll);
      ro.disconnect();
      io.disconnect();
      scroller.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
    };
  }, [tokens, root, pin, length, from, to, tiltKey, swirl]);

  const swirlStyle = (side: "l" | "r"): CSSProperties => ({
    position: "absolute",
    zIndex: 0,
    top: side === "l" ? "18%" : "12%",
    [side === "l" ? "left" : "right"]: "-6%",
    width: "clamp(70px, 22%, 340px)",
    height: "auto",
    overflow: "visible",
    transform: side === "r" ? "scaleX(-1)" : undefined,
    pointerEvents: "none",
  });

  return (
    <section ref={sec} className={className} style={{ position: "relative", height: pin ? `${length * 100}svh` : "auto", ...style }}>
      <div
        ref={stage}
        style={{
          position: pin ? "sticky" : "relative",
          top: 0,
          height: pin ? "100svh" : "auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 clamp(16px, 4%, 48px)",
          overflow: "hidden",
        }}
      >
        {swirl &&
          (["l", "r"] as const).map((s) => (
            <svg key={s} viewBox="0 0 300 520" aria-hidden="true" style={swirlStyle(s)}>
              <path data-swirl="" d={SWIRL} fill="none" stroke={swirl} strokeWidth={26} strokeLinecap="round" strokeDasharray={1500} strokeDashoffset={1500} />
            </svg>
          ))}
        <Tag
          style={{
            position: "relative",
            zIndex: 1,
            margin: 0,
            maxWidth: "21ch",
            fontSize: "clamp(28px, 4.5vw, 76px)",
            lineHeight: 1.08,
            fontWeight: 500,
            letterSpacing: "-0.035em",
            textAlign: "center",
            textWrap: "balance",
            ...textStyle,
          }}
        >
          {tokens.map((tk, i) => (
            <Fragment key={i}>
              <span data-w="" style={{ position: "relative", color: from }}>
                {tk.w}
                {tk.n !== undefined && stickers[tk.n] != null && (
                  <span
                    data-sticker=""
                    data-r={tiltOf(tk.n)}
                    style={{
                      position: "absolute",
                      left: "50%",
                      bottom: "calc(100% - 0.28em)",
                      zIndex: 2,
                      fontSize: "0.34em",
                      lineHeight: 1,
                      letterSpacing: "-0.01em",
                      whiteSpace: "nowrap",
                      transformOrigin: "50% 80%",
                      transform: `translateX(-50%) rotate(${tiltOf(tk.n) - 25}deg) scale(0)`,
                      visibility: "hidden",
                      pointerEvents: "none",
                    }}
                  >
                    {stickers[tk.n]}
                  </span>
                )}
              </span>{" "}
            </Fragment>
          ))}
        </Tag>
      </div>
    </section>
  );
}
