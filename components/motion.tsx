"use client";

import { animate, MotionConfig, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { Children, useEffect, useRef, type ReactNode } from "react";

export const EASE = [0.2, 0.8, 0.2, 1] as const;
export const SPRING = { type: "spring", stiffness: 260, damping: 28, mass: 0.9 } as const;

/** Honour prefers-reduced-motion everywhere: transforms are skipped, opacity still fades. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Rises, sharpens and fades in the first time it scrolls into view. */
export function Reveal({
  children,
  delay = 0,
  y = 22,
  blur = 6,
  amount = 0.15,
  className,
  style,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  blur?: number;
  amount?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y, filter: `blur(${blur}px)` }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount, margin: "0px 0px -6% 0px" }}
      transition={{ duration: 0.75, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** Wraps every child in a Reveal, each a beat after the previous one. */
export function RevealEach({ children, step = 0.06, max = 5, y }: { children: ReactNode; step?: number; max?: number; y?: number }) {
  return (
    <>
      {Children.toArray(children).map((c, i) => (
        <Reveal key={i} delay={Math.min(i, max) * step} y={y}>
          {c}
        </Reveal>
      ))}
    </>
  );
}

/** Counts up from 0 the first time it is seen. */
export function CountUp({ value, duration = 1.1 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString("en"));
  useEffect(() => {
    if (!seen) return;
    const c = animate(mv, value, { duration, ease: EASE });
    return () => c.stop();
  }, [seen, value, duration, mv]);
  return <motion.span ref={ref}>{text}</motion.span>;
}
