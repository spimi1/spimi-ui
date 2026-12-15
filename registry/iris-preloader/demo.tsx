"use client";

import { useEffect, useRef, useState } from "react";
import { IrisPreloader, type IrisPreloaderProps } from "./iris-preloader";

const DEFAULTS = {
  label: "Loading",
  blades: 9,
  metal: "#55555b",
  rim: "#f2f2f4",
  rotation: 50,
  background: "#0b0b0c",
  minDuration: 1600,
} satisfies IrisPreloaderProps;

// What the iris opens onto: an abstract lit sphere on the dark stage, made in CSS.
function Scene({ open }: { open: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "#111113",
        overflow: "hidden",
        containerType: "size",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: open ? "scale(1)" : "scale(1.12)",
          transition: "transform 1.6s cubic-bezier(.16,1,.3,1)",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,.07) 0 1px, transparent 1px 4.2cqmin)",
            maskImage:
              "radial-gradient(circle at 50% 50%, #000 20%, transparent 72%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "58cqmin",
            height: "58cqmin",
            transform: "translate(-50%,-50%)",
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 44% 38%, #ffffff 0%, #e6e6e9 9%, #a9a9b0 28%, #55555c 52%, #1d1d20 74%, #0e0e10 100%)",
            boxShadow:
              "0 0 18cqmin rgba(255,255,255,.07), inset -3cqmin -4cqmin 8cqmin rgba(0,0,0,.45)",
          }}
        />
      </div>
    </div>
  );
}

// Simulated loading in uneven bursts; the iris opens onto the scene, holds, then replays.
export default function Demo(props: Partial<IrisPreloaderProps>) {
  const [run, setRun] = useState(0);
  const [p, setP] = useState(0);
  const [open, setOpen] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let v = 0;
    const list: number[] = [];
    timers.current = list;
    const step = () => {
      v = Math.min(
        1,
        v + Math.random() * 0.14 + (Math.random() < 0.2 ? 0.18 : 0.02),
      );
      setP(v);
      if (v < 1) list.push(window.setTimeout(step, 140 + Math.random() * 300));
    };
    list.push(window.setTimeout(step, 700));
    return () => list.forEach(clearTimeout);
  }, [run]);

  const replay = () => {
    timers.current.push(
      window.setTimeout(() => {
        setP(0);
        setOpen(false);
        setRun((r) => r + 1);
      }, 1500),
    );
  };

  return (
    <IrisPreloader
      {...DEFAULTS}
      {...props}
      key={run}
      progress={p}
      onReveal={() => setOpen(true)}
      onDone={replay}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#111113",
      }}
    >
      <Scene open={open} />
    </IrisPreloader>
  );
}
