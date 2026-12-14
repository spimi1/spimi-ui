"use client";

import { useRef, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";

/**
 * WaveFlood: a scroll-driven section transition. Three layered wave crests
 * (pale, mid, full colour) flood in one after another from the bottom, left or
 * right as the block passes through the viewport, so one section's colour
 * rises into the next instead of meeting it at a hard edge. The two front
 * crests drift sideways slowly, so the water never looks frozen.
 */
export type WaveFloodProps = {
  /** colour of the section above (what the flood covers) */
  base: string;
  /** colour of the section below (what the flood becomes) */
  color: string;
  /** colour the two paler leading crests are mixed from; defaults to `color` */
  tide?: string;
  /** side the water comes from */
  from?: "bottom" | "left" | "right";
  /** block height: number = px, or any CSS length (e.g. "54vh") */
  height?: number | string;
  /** transparent instead of `base`, so the waves cover whatever is behind */
  transparentBase?: boolean;
  /** slow sideways drift of the front crests */
  drift?: boolean;
  /** scroll container; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** drive it yourself (0 = block enters at the bottom, 1 = leaves at the top) */
  progress?: MotionValue<number>;
  className?: string;
  style?: CSSProperties;
};

// one crest, drawn wide (horizontal) and tall (vertical) so neither gets stretched
const CREST_H =
  "M0,224 C120,176 260,110 430,134 C610,160 700,84 880,86 C1060,88 1150,182 1300,172 C1365,168 1415,142 1440,126 L1440,320 L0,320 Z";
const CREST_V =
  "M224,0 C176,120 110,260 134,430 C160,610 84,700 86,880 C88,1060 182,1150 172,1300 C168,1365 142,1415 126,1440 L0,1440 L0,0 Z";

const CSS = `@keyframes swf-drift{0%,100%{transform:translateX(-2.5%)}50%{transform:translateX(2.5%)}}
.swf-drift{animation:swf-drift 9s ease-in-out infinite}
.swf-drift-v{animation:swf-drift-v 9s ease-in-out infinite}
@keyframes swf-drift-v{0%,100%{translate:0 -2.5%}50%{translate:0 2.5%}}
@media (prefers-reduced-motion:reduce){.swf-drift,.swf-drift-v{animation:none}}`;

const noopSubscribe = () => () => {};

const mixWhite = (c: string, amount: number) => `color-mix(in oklab, ${c}, white ${amount}%)`;

function WaveLayer({
  progress,
  range,
  color,
  from,
  drift,
}: {
  progress: MotionValue<number>;
  range: [number, number];
  color: string;
  from: "bottom" | "left" | "right";
  drift: boolean;
}) {
  const travel = useTransform(progress, range, ["108%", "0%"]);
  const reverse = useTransform(travel, (v) => `-${v}`);
  const fill: CSSProperties = { position: "absolute", inset: 0, background: color };

  if (from === "bottom") {
    return (
      <motion.div style={{ y: travel, position: "absolute", left: 0, right: 0, bottom: 0, height: "100%", willChange: "transform" }}>
        <div className={drift ? "swf-drift" : undefined} style={{ position: "absolute", top: "-22%", left: "-5%", height: "23%", width: "110%" }}>
          <svg viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden="true" style={{ display: "block", width: "100%", height: "100%" }}>
            <path d={CREST_H} fill={color} />
          </svg>
        </div>
        <div style={fill} />
      </motion.div>
    );
  }

  const left = from === "left";
  return (
    <motion.div
      style={{ x: left ? reverse : travel, position: "absolute", top: 0, bottom: 0, width: "100%", willChange: "transform", ...(left ? { left: 0 } : { right: 0 }) }}
    >
      <div
        className={drift ? "swf-drift-v" : undefined}
        style={{
          position: "absolute",
          top: "-5%",
          height: "110%",
          width: "23%",
          ...(left ? { right: "-22%" } : { left: "-22%" }),
        }}
      >
        <svg viewBox="0 0 320 1440" preserveAspectRatio="none" aria-hidden="true" style={{ display: "block", width: "100%", height: "100%" }}>
          {/* the solid side of the crest must touch the layer: as drawn for "left", mirrored for "right" */}
          <path d={CREST_V} fill={color} transform={left ? undefined : "translate(320 0) scale(-1 1)"} />
        </svg>
      </div>
      <div style={fill} />
    </motion.div>
  );
}

export function WaveFlood({
  base,
  color,
  tide,
  from = "bottom",
  height = "54vh",
  transparentBase = false,
  drift = true,
  root,
  progress,
  className,
  style,
}: WaveFloodProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  // reduced motion is only known on the client; render the animated markup on the server
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const { scrollYProgress } = useScroll({ target: ref, container: root, offset: ["start end", "end start"] });
  const p = progress ?? scrollYProgress;
  const h = typeof height === "number" ? `${height}px` : height;
  const t = tide ?? color;

  if (hydrated && reduce) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={className}
        style={{ position: "relative", height: h, background: `linear-gradient(to bottom, ${transparentBase ? "transparent" : base}, ${color})`, ...style }}
      />
    );
  }

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={className}
      style={{ position: "relative", overflow: "hidden", height: h, background: transparentBase ? "transparent" : base, ...style }}
    >
      <style href="spimi-wave-flood" precedence="default">
        {CSS}
      </style>
      {/* staggered ranges: pale crest first, full colour last, each one overtaking the previous */}
      <WaveLayer progress={p} range={[0.02, 0.5]} color={mixWhite(t, 58)} from={from} drift={false} />
      <WaveLayer progress={p} range={[0.14, 0.68]} color={mixWhite(t, 25)} from={from} drift={drift} />
      <WaveLayer progress={p} range={[0.3, 0.84]} color={color} from={from} drift={drift} />
    </div>
  );
}
