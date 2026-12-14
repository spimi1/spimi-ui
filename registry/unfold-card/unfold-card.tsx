"use client";

import { animate } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * UnfoldCard: a row of cards, each a centre crop of a wider (or taller) image.
 * Opening one scales the card up out of its slot while its clip opens, so the
 * crop "unfolds" into the whole picture; closing folds it back and flies it
 * home. The open view lives inside the component's own box (or the window).
 */
export type UnfoldItem = {
  src: string;
  alt?: string;
  /** Shown under the open picture. */
  title?: ReactNode;
  /** Second line under the title. */
  meta?: ReactNode;
  /** Full image width / height. Read from the image when left out. */
  ratio?: number;
};

export type UnfoldCardProps = {
  items: UnfoldItem[];
  /** Controlled open index (null = closed). */
  open?: number | null;
  /** Starting open index when uncontrolled. */
  defaultOpen?: number | null;
  /** Called when a card asks to open or the open view asks to close. */
  onOpenChange?: (index: number | null) => void;
  /** Card width / height (the crop). */
  cardAspect?: number;
  /** Card width (any CSS length). */
  cardWidth?: string;
  /** Space between cards in px. */
  gap?: number;
  /** Corner radius in px. */
  radius?: number;
  /** Open over the whole window instead of the component's box. */
  fixed?: boolean;
  /** Backdrop behind the open picture. */
  backdrop?: string;
  /** Text colour of the caption bar. */
  color?: string;
  /** Label of the close button. */
  closeLabel?: string;
  /** Move focus to the close button on open and back to the card on close. */
  manageFocus?: boolean;
  className?: string;
  style?: CSSProperties;
};

type Box = { left: number; top: number; width: number; height: number };

const BAR = 92; // room under the open picture for the caption bar

export function UnfoldCard({
  items,
  open: controlled,
  defaultOpen = null,
  onOpenChange,
  cardAspect = 0.75,
  cardWidth = "clamp(110px, 17%, 230px)",
  gap = 16,
  radius = 10,
  fixed = false,
  backdrop = "rgba(20, 20, 22, 0.72)",
  color = "#f4f4f5",
  closeLabel = "Close",
  manageFocus = true,
  className,
  style,
}: UnfoldCardProps) {
  const [inner, setInner] = useState<number | null>(defaultOpen);
  const open = controlled !== undefined ? controlled : inner;
  const request = (i: number | null) => {
    if (controlled === undefined) setInner(i);
    onOpenChange?.(i);
  };

  // keep the last index on screen while it folds back
  const [prev, setPrev] = useState(open);
  const [leaving, setLeaving] = useState<number | null>(null);
  if (open !== prev) {
    setPrev(open);
    setLeaving(open == null ? prev : null);
  }
  const shown = open ?? leaving;

  const layer = useRef<HTMLDivElement>(null);
  const fig = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const thumbs = useRef<(HTMLImageElement | null)[]>([]);
  const anim = useRef<{ p: number; stop: () => void; box: Box | null; idx: number }>({
    p: 0,
    stop: () => {},
    box: null,
    idx: -1,
  });

  useLayoutEffect(() => {
    const L = layer.current;
    const f = fig.current;
    const i = shown;
    if (!L || !f || i == null) return;
    const card = cards.current[i];
    const thumb = thumbs.current[i];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lr = L.getBoundingClientRect();
    const slot = card?.getBoundingClientRect();
    const from: Box = slot
      ? { left: slot.left - lr.left, top: slot.top - lr.top, width: slot.width, height: slot.height }
      : { left: lr.width / 2, top: lr.height / 2, width: 1, height: 1 };

    // resting box: centred, with room for the bar
    const r = items[i]?.ratio ?? (thumb?.naturalWidth ? thumb.naturalWidth / thumb.naturalHeight : 1.6);
    const w = Math.min(lr.width * 0.8, (lr.height - BAR - 32) * r);
    const h = w / r;
    const to: Box = { left: (lr.width - w) / 2, top: Math.max(16, (lr.height - h - BAR) / 2), width: w, height: h };
    Object.assign(f.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${w}px`, height: `${h}px` });
    if (bar.current) Object.assign(bar.current.style, { left: `${to.left}px`, top: `${to.top + h + 18}px`, width: `${w}px` });

    // the card is a centre crop: start scaled to cover the slot, clipped to it, then open
    // the clip while scaling up so the crop unfolds
    const apply = (p: number) => {
      const s0 = Math.max(from.height / h, from.width / w);
      const ix0 = Math.max(0, (w - from.width / s0) / 2);
      const iy0 = Math.max(0, (h - from.height / s0) / 2);
      const s = s0 + (1 - s0) * p;
      const x = (from.left - to.left - ix0 * s0) * (1 - p);
      const y = (from.top - to.top - iy0 * s0) * (1 - p);
      f.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
      f.style.clipPath = `inset(${Math.max(0, iy0 * (1 - p)).toFixed(2)}px ${Math.max(0, ix0 * (1 - p)).toFixed(2)}px round ${(radius / s).toFixed(2)}px)`;
    };
    const fade = (el: HTMLElement | null, o: number, dur: number, delay = 0, y?: number) => {
      if (!el) return { stop() {} };
      if (reduce) {
        el.style.opacity = String(o);
        el.style.transform = "";
        return { stop() {} };
      }
      const o0 = Number(getComputedStyle(el).opacity);
      return animate(o0, o, {
        duration: dur,
        delay,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (v) => {
          el.style.opacity = String(v);
          if (y !== undefined) el.style.transform = `translateY(${(y * (1 - (v - o0) / (o - o0 || 1))).toFixed(2)}px)`;
        },
      });
    };

    anim.current.stop();
    const a = anim.current;
    if (open != null) {
      L.style.pointerEvents = "";
      cards.current.forEach((c, k) => {
        if (c) c.style.visibility = k === i ? "hidden" : "";
      });
      const p0 = a.box && a.idx === i ? a.p : 0;
      a.box = to;
      a.idx = i;
      if (reduce) {
        a.p = 1;
        apply(1);
        fade(shade.current, 1, 0);
        fade(bar.current, 1, 0);
      } else {
        apply(p0);
        const m = animate(p0, 1, {
          type: "spring",
          bounce: 0.16,
          duration: 0.7,
          onUpdate: (v) => {
            a.p = v;
            apply(v);
          },
        });
        const s = fade(shade.current, 1, 0.42);
        const b = fade(bar.current, 1, 0.6, 0.24, 18);
        a.stop = () => (m.stop(), s.stop(), b.stop());
      }
      if (manageFocus) closeBtn.current?.focus({ preventScroll: true });
    } else {
      // closing: fly back to the slot (re-measured, it may have moved)
      const done = () => {
        a.box = null;
        a.p = 0;
        if (card) card.style.visibility = "";
        if (manageFocus) card?.focus({ preventScroll: true });
        setLeaving(null);
      };
      if (reduce) return done();
      L.style.pointerEvents = "none";
      const m = animate(a.p, 0, {
        duration: 0.56,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (v) => {
          a.p = v;
          apply(v);
        },
        onComplete: done,
      });
      const s = fade(shade.current, 0, 0.42, 0.08);
      const b = fade(bar.current, 0, 0.18);
      a.stop = () => (m.stop(), s.stop(), b.stop());
    }
  }, [open, shown, items, radius, manageFocus]);

  useEffect(() => () => anim.current.stop(), []);

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") request(null);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const item = shown != null ? items[shown] : null;

  return (
    <div className={className} style={{ position: "relative", ...style }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "safe center",
          gap,
          height: "100%",
          overflowX: "auto",
          scrollbarWidth: "none",
          padding: "8px 4%",
          boxSizing: "border-box",
        }}
      >
        {items.map((it, i) => (
          <button
            key={i}
            ref={(el) => {
              cards.current[i] = el;
            }}
            type="button"
            aria-label={typeof it.title === "string" ? `Open ${it.title}` : `Open image ${i + 1}`}
            onClick={() => request(i)}
            style={{
              flex: "0 0 auto",
              width: cardWidth,
              aspectRatio: String(cardAspect),
              padding: 0,
              border: 0,
              borderRadius: radius,
              overflow: "hidden",
              background: "#1a1a1c",
              cursor: "zoom-in",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- plain img: the component ships framework-free */}
            <img
              ref={(el) => {
                thumbs.current[i] = el;
              }}
              src={it.src}
              alt={it.alt ?? ""}
              draggable={false}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
            />
          </button>
        ))}
      </div>

      {item && shown != null && (
        <div
          ref={layer}
          role="dialog"
          aria-modal="true"
          aria-label={typeof item.title === "string" ? item.title : item.alt || "Image"}
          style={{ position: fixed ? "fixed" : "absolute", inset: 0, zIndex: 50, overflow: "hidden" }}
        >
          <button
            ref={shade}
            type="button"
            tabIndex={-1}
            aria-label={closeLabel}
            onClick={() => request(null)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              border: 0,
              padding: 0,
              background: backdrop,
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              opacity: 0,
              cursor: "zoom-out",
            }}
          />
          <figure
            ref={fig}
            style={{
              position: "absolute",
              margin: 0,
              transformOrigin: "0 0",
              background: "#141416",
              willChange: "transform, clip-path",
              pointerEvents: "none",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- plain img: the component ships framework-free */}
            <img
              src={item.src}
              alt={item.alt ?? ""}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
            />
          </figure>
          <div
            ref={bar}
            style={{
              position: "absolute",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              opacity: 0,
              color,
            }}
          >
            <div style={{ minWidth: 0 }}>
              {item.title != null && (
                <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{item.title}</div>
              )}
              {item.meta != null && <div style={{ marginTop: 4, fontSize: 13, opacity: 0.65 }}>{item.meta}</div>}
            </div>
            <button
              ref={closeBtn}
              type="button"
              onClick={() => request(null)}
              style={{
                flex: "0 0 auto",
                padding: "10px 16px",
                border: `1px solid ${color}`,
                borderRadius: 999,
                background: "transparent",
                color,
                font: "inherit",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {closeLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
