"use client";

import { animate, useAnimate, useMotionValue } from "motion/react";
import { useEffect, useState } from "react";
import { SmashCounter, type SmashCounterProps } from "./smash-counter";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const DEFAULTS = {
  digits: 3,
  force: 1,
  color: "#111111",
  fontWeight: 800,
  size: "1em",
  fontFamily: "var(--font-display)",
} satisfies Partial<SmashCounterProps>;

// Count up, drop a plain weight on it, smash, clear, loop.
export default function Demo(props: Partial<SmashCounterProps>) {
  const o = { ...DEFAULTS, ...props };
  const digits = Math.max(1, Math.min(6, Math.round(props.digits ?? DEFAULTS.digits) || DEFAULTS.digits));
  const target = Math.min(100, 10 ** digits - 1);
  const count = useMotionValue(0);
  const [smashed, setSmashed] = useState(false);
  const [scope, run] = useAnimate();

  useEffect(() => {
    let alive = true;
    const weight = scope.current as HTMLElement;
    (async () => {
      while (alive) {
        setSmashed(false);
        count.set(0);
        await run(weight, { y: "-8em", opacity: 1, scaleX: 1, scaleY: 1 }, { duration: 0 });
        await animate(count, target, { duration: 2.4, ease: [0.45, 0, 0.2, 1] });
        if (!alive) return;
        await wait(250);
        await run(weight, { y: "0em" }, { duration: 0.42, ease: [0.55, 0, 1, 0.45] });
        if (!alive) return;
        setSmashed(true);
        // the digits are gone: it carries on down to the floor and settles
        await Promise.all([
          run(weight, { y: "0.8em" }, { type: "spring", stiffness: 520, damping: 20 }),
          run(weight, { scaleY: [1, 0.82, 1], scaleX: [1, 1.08, 1] }, { duration: 0.42, times: [0, 0.3, 1] }),
        ]);
        await wait(1500);
        if (!alive) return;
        await run(weight, { y: "-0.4em", opacity: 0 }, { duration: 0.35, ease: "easeIn" });
        setSmashed(false);
        await wait(500);
      }
    })();
    return () => {
      alive = false;
    };
  }, [count, run, scope, target]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        containerType: "size",
        background: "#d9d9d9",
        color: "#111",
      }}
    >
      <div style={{ position: "relative", fontSize: "clamp(56px, min(24cqw, 36cqh), 300px)", marginTop: "0.45em" }}>
        <div
          ref={scope}
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "50%",
            bottom: "calc(100% - 0.155em)",
            width: "1.5em",
            height: "0.46em",
            marginLeft: "-0.75em",
            zIndex: 1,
            transformOrigin: "50% 100%",
          }}
        >
          {/* the impactor: a plain weight, handle + trapezoid body */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "-0.13em",
              width: "0.3em",
              height: "0.2em",
              marginLeft: "-0.15em",
              border: "0.05em solid #1c1c1f",
              borderRadius: "0.15em 0.15em 0 0",
              borderBottom: 0,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              clipPath: "polygon(16% 0, 84% 0, 100% 100%, 0 100%)",
              background: "linear-gradient(180deg, #3a3a40, #121214 70%)",
            }}
          />
        </div>
        <SmashCounter {...o} digits={digits} value={count} smash={smashed} style={{ display: "flex", ...o.style }} />
      </div>
    </div>
  );
}
