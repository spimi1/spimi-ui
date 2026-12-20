"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * ScribbleMark: a word with a hand-drawn underline that draws itself in, left to right, when it
 * scrolls into view. The line is a clip-path reveal rather than a dash animation, so it always
 * reaches the end of the word (dashes and non-scaling strokes disagree in Chrome). The stroke
 * keeps the same weight whatever the word's width.
 */
export type ScribbleMarkProps = {
  children: ReactNode;
  /** Line shape. */
  variant?: "zigzag" | "swoosh" | "double";
  /** Line colour. */
  color?: string;
  /** Optional outline under the line, so a pale colour still reads on a pale background. */
  edge?: string;
  /** Stroke width in em of the text. */
  thickness?: number;
  /** Draw time in ms. */
  duration?: number;
  /** Wait before drawing, in ms. */
  delay?: number;
  /** "view" draws when scrolled into view, "mount" right away; a boolean controls it directly. */
  trigger?: "view" | "mount" | boolean;
  className?: string;
  style?: CSSProperties;
};

// drawn by hand in a 300 x 41 box, then stretched to the word
const PATHS = {
  zigzag:
    "M0.6 36L22.2 17.3L51.4 1.3L40.6 17.3L30.8 36L31.8 40L41.3 37.3L66.7 26.7L106.4 20L82.6 36.5L135.9 18.9L111.1 34.9L201.6 13.3L174.6 30.7L244.5 7.5L214.3 28L286.7 3.2L260.3 35.2L299.4 21.3L285.8 34.1",
  swoosh: "M3 31C48 24 101 17 162 14.5C212 12.5 258 13.5 297 17",
  double: "M3 22C70 15 168 12 297 15M26 35C96 29 188 26.5 284 29",
} as const;

const CSS = `
.scm{position:relative;display:inline-block;white-space:nowrap}
.scm-line{position:absolute;left:-.02em;bottom:-.26em;width:calc(100% + .04em);height:.3em;overflow:visible;pointer-events:none;
clip-path:inset(-40% 100% -40% 0);transition:clip-path var(--scm-d,1200ms) cubic-bezier(.55,0,.25,1) var(--scm-w,400ms)}
.scm[data-on] .scm-line{clip-path:inset(-40% -2% -40% -2%)}
.scm-line path{fill:none;stroke-linecap:round;stroke-linejoin:round}
@media (prefers-reduced-motion:reduce){.scm-line{transition:none}}
`;

export function ScribbleMark({
  children,
  variant = "zigzag",
  color = "#e6ff5c",
  edge,
  thickness = 0.06,
  duration = 1200,
  delay = 400,
  trigger = "view",
  className,
  style,
}: ScribbleMarkProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (trigger !== "view") return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [trigger]);

  const on = typeof trigger === "boolean" ? trigger : trigger === "mount" || seen;
  const d = PATHS[variant] ?? PATHS.zigzag;

  return (
    <span
      ref={ref}
      className={`scm${className ? ` ${className}` : ""}`}
      data-on={on ? "" : undefined}
      style={{ ["--scm-d" as string]: `${duration}ms`, ["--scm-w" as string]: `${delay}ms`, ...style }}
    >
      <style href="spimi-scribble-mark" precedence="default">
        {CSS}
      </style>
      {children}
      <svg className="scm-line" viewBox="0 0 300 41" preserveAspectRatio="none" aria-hidden="true">
        {edge && <path d={d} vectorEffect="non-scaling-stroke" style={{ stroke: edge, strokeWidth: `calc(${thickness}em + 3px)` }} />}
        <path d={d} vectorEffect="non-scaling-stroke" style={{ stroke: color, strokeWidth: `${thickness}em` }} />
      </svg>
    </span>
  );
}
