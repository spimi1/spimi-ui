"use client";

import { useEffect, useRef, useState } from "react";
import { DitherPreloader, type DitherPreloaderProps } from "./dither-preloader";

const DEFAULTS = {
  label: "Loading",
  ink: "#121214",
  paper: "#ececed",
  cell: 7,
  direction: "up",
  minDuration: 1600,
} satisfies DitherPreloaderProps;

// Abstract stage underneath: a silver sphere on a fine dot grid, springing in on reveal.
function Stage({ on }: { on: boolean }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        background:
          "radial-gradient(circle, rgba(17,17,19,.16) 1px, transparent 1.4px) 0 0/14px 14px, radial-gradient(120% 90% at 50% 40%, #e4e4e5 0%, #d9d9d9 55%, #c9c9cb 100%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          height: "64%",
          aspectRatio: "1",
          borderRadius: "50%",
          translate: "-50% -54%",
          scale: on ? "1" : "0.86",
          transition: "scale 1.3s cubic-bezier(.3,1.5,.5,1)",
          background:
            "radial-gradient(circle at 34% 28%, #fff 0%, #f1f1f2 9%, #b9b9bd 34%, #6d6d72 62%, #2a2a2d 86%, #161618 100%)",
          boxShadow: "0 40px 60px -30px rgba(17,17,19,.55), inset -10px -14px 30px rgba(0,0,0,.25)",
        }}
      />
    </div>
  );
}

// Simulated loading in uneven bursts; the paper dissolves onto the stage, holds, then it replays.
export default function Demo(props: Partial<DitherPreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const [on, setOn] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(1, v + Math.random() * 0.14 + (Math.random() < 0.2 ? 0.18 : 0.02));
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 140 + Math.random() * 280));
    };
    list.push(window.setTimeout(step, 600));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setOn(false);
        setRun((r) => r + 1);
      }, 1600),
    );
  };

  return (
    <DitherPreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onReveal={() => setOn(true)}
      onDone={replay}
      style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#d9d9d9" }}
    >
      <Stage on={on} />
    </DitherPreloader>
  );
}
