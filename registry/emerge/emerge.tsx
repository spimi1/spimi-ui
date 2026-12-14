"use client";

import { useEffect, useId, useRef, type CSSProperties, type ElementType, type ReactNode, type RefObject } from "react";

/**
 * Emerge: text condenses out of liquid. While it rises into view it is seen
 * through moving turbulence (SVG displacement + blur) and sharpens as it reaches
 * reading height. The filter is dropped once the text is clear, so a settled
 * page costs nothing.
 */
export type EmergeProps = {
  /** element to render */
  as?: ElementType;
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** max displacement in px at the bottom of the viewport */
  strength?: number;
  /** max blur in px */
  blur?: number;
  /** how far (0-1 of the viewport height) the text travels before it is sharp */
  distance?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

export function Emerge({
  as: Tag = "h2",
  root,
  strength = 80,
  blur = 5,
  distance = 0.55,
  className,
  style,
  children,
}: EmergeProps) {
  const el = useRef<HTMLElement>(null);
  const disp = useRef<SVGFEDisplacementMapElement>(null);
  const turb = useRef<SVGFETurbulenceElement>(null);
  const id = `emerge-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;

  useEffect(() => {
    const n = el.current;
    if (!n || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = root?.current ?? null;
    let raf = 0;
    let visible = false;
    let last = -1;
    const t0 = performance.now();

    const frame = () => {
      if (!visible) return;
      const vp = box ? box.getBoundingClientRect() : { top: 0, height: innerHeight };
      const top = n.getBoundingClientRect().top - vp.top;
      const e = Math.min(1, Math.max(0, (vp.height * 0.98 - top) / (vp.height * distance)));
      const k = 1 - e * e * (3 - 2 * e);
      if (k < 0.002) {
        if (last !== 0) {
          n.style.filter = "";
          n.style.transform = "";
          n.style.opacity = "";
          last = 0;
        }
      } else {
        last = k;
        disp.current?.setAttribute("scale", (k * strength).toFixed(1));
        turb.current?.setAttribute("seed", String(Math.floor((performance.now() - t0) / 90) % 40));
        n.style.filter = `url(#${id}) blur(${(k * blur).toFixed(2)}px)`;
        n.style.transform = `translate3d(0,${(k * 40).toFixed(1)}px,0)`;
        n.style.opacity = String(1 - k * 0.65);
      }
      raf = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(
      ([en]) => {
        visible = en.isIntersecting;
        cancelAnimationFrame(raf);
        if (visible) raf = requestAnimationFrame(frame);
      },
      { root: box },
    );
    io.observe(n);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [id, root, strength, blur, distance]);

  return (
    <>
      <svg aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }}>
        <filter id={id} x="-10%" y="-20%" width="120%" height="140%">
          <feTurbulence ref={turb} type="fractalNoise" baseFrequency="0.012 0.05" numOctaves={2} seed={1} />
          <feDisplacementMap ref={disp} in="SourceGraphic" scale={0} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <Tag ref={el} className={className} style={{ willChange: "filter, transform", ...style }}>
        {children}
      </Tag>
    </>
  );
}
