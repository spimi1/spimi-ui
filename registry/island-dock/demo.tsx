"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { IslandDock, IslandDockPop, type IslandDockItem, type IslandDockProps } from "./island-dock";

const svg = (d: ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);

const ICONS = {
  grid: svg(
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>,
  ),
  note: svg(
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>,
  ),
  bell: svg(
    <>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
    </>,
  ),
  play: svg(<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />),
  prev: svg(<path d="M18 6v12L9 12zM6 6v12" />),
  next: svg(<path d="M6 6v12l9-6zM18 6v12" />),
};

// placeholder content is abstract on purpose: skeleton lines and generated tiles
const line = (w: string | number, o = 0.22, h = 7): CSSProperties => ({
  display: "block",
  width: w,
  height: h,
  borderRadius: h,
  background: `rgba(244,244,247,${o})`,
});

function Bars() {
  return (
    <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12, padding: "0 6px" }}>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          style={{
            width: 2.5,
            height: 12,
            borderRadius: 2,
            background: "#f4f4f7",
            transformOrigin: "bottom",
            animation: `sid-demo-eq 0.9s ${i * 0.13}s ease-in-out infinite alternate`,
          }}
        />
      ))}
    </span>
  );
}

const TILES = [
  "linear-gradient(135deg,#f4f4f7,#8b8b90)",
  "radial-gradient(circle at 30% 30%,#fe8500,#7a3a00)",
  "conic-gradient(from 90deg,#2a2a2e,#6b6b70,#2a2a2e)",
  "linear-gradient(160deg,#1539ff,#0a1a7a)",
  "repeating-linear-gradient(45deg,#3a3a3e 0 5px,#55555a 5px 10px)",
  "radial-gradient(circle at 70% 70%,#d9d9d9,#4a4a4e)",
];

const items: IslandDockItem[] = [
  {
    id: "apps",
    side: "start",
    label: "Apps",
    icon: ICONS.grid,
    panel: (
      <div style={{ display: "grid", gap: 10, padding: "8px 6px 4px" }}>
        {[0, 1].map((r) => (
          <IslandDockPop key={r} style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {TILES.slice(r * 3, r * 3 + 3).map((bg) => (
              <span key={bg} style={{ aspectRatio: "1.25", borderRadius: 14, background: bg }} />
            ))}
          </IslandDockPop>
        ))}
      </div>
    ),
  },
  {
    id: "music",
    label: "Now playing",
    icon: ICONS.note,
    panel: (
      <div style={{ display: "grid", gap: 14, padding: "8px 6px 4px" }}>
        <IslandDockPop style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span
            style={{
              width: 52,
              height: 52,
              flex: "none",
              borderRadius: 14,
              background: "conic-gradient(from 200deg, #2a2a2e, #e8e6e1, #6b6b70, #fe8500, #2a2a2e)",
            }}
          />
          <span style={{ display: "grid", gap: 8, flex: 1 }}>
            <span style={line("62%", 0.85, 8)} />
            <span style={line("40%")} />
          </span>
          <Bars />
        </IslandDockPop>
        <IslandDockPop>
          <span style={{ display: "block", height: 4, borderRadius: 4, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
            <span
              style={{
                display: "block",
                height: "100%",
                background: "#f4f4f7",
                borderRadius: 4,
                transformOrigin: "left",
                animation: "sid-demo-progress 9s linear infinite",
              }}
            />
          </span>
        </IslandDockPop>
        <IslandDockPop style={{ display: "flex", justifyContent: "center", gap: 26, color: "#f4f4f7" }}>
          {[ICONS.prev, ICONS.play, ICONS.next].map((ic, i) => (
            <span key={i} style={{ width: i === 1 ? 26 : 20, height: i === 1 ? 26 : 20, display: "grid" }}>
              {ic}
            </span>
          ))}
        </IslandDockPop>
      </div>
    ),
  },
  {
    id: "inbox",
    label: "Notifications",
    icon: ICONS.bell,
    badge: true,
    panel: (
      <div style={{ display: "grid", gap: 4, padding: "6px 4px 2px" }}>
        {[
          ["58%", "80%"],
          ["44%", "66%"],
          ["52%", "72%"],
        ].map(([a, b], i) => (
          <IslandDockPop key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 8px" }}>
            <span
              style={{
                width: 30,
                height: 30,
                flex: "none",
                borderRadius: 10,
                background: TILES[[1, 3, 0][i]],
              }}
            />
            <span style={{ display: "grid", gap: 7, flex: 1 }}>
              <span style={line(a, 0.8)} />
              <span style={line(b, 0.2, 6)} />
            </span>
          </IslandDockPop>
        ))}
      </div>
    ),
  },
];

// idle choreography: rest -> bar -> each panel -> bar -> rest
const SCRIPT: Array<[open: string | null, expanded: boolean, ms: number]> = [
  [null, false, 1700],
  [null, true, 1100],
  ["music", true, 2600],
  ["inbox", true, 2400],
  ["apps", true, 2400],
  [null, true, 900],
];

const DEFAULTS = {
  title: "Dock",
  tint: "#0e0e11",
  accent: "#fe8500",
  panelWidth: 340,
  radius: 22,
} satisfies Partial<IslandDockProps>;

export default function Demo(props: Partial<IslandDockProps>) {
  const [step, setStep] = useState(0);
  const [user, setUser] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const idle = useRef(0);

  useEffect(() => {
    if (user || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % SCRIPT.length), SCRIPT[step][2]);
    return () => window.clearTimeout(t);
  }, [step, user]);

  // a real visitor takes over; the show resumes after a few idle seconds
  const wake = () => {
    window.clearTimeout(idle.current);
    setPicked(user ? picked : SCRIPT[step][0]);
    setUser(true);
  };
  const sleep = () => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => {
      setUser(false);
      setStep(0);
    }, 5000);
  };
  useEffect(() => () => window.clearTimeout(idle.current), []);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#d9d9d9" }}>
      <style>{`@keyframes sid-demo-eq{from{transform:scaleY(.25)}to{transform:scaleY(1)}}@keyframes sid-demo-progress{from{transform:scaleX(.08)}to{transform:scaleX(1)}}`}</style>
      <div
        style={{
          position: "absolute",
          top: "clamp(12px, calc(50% - 150px), 220px)",
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <div onPointerEnter={wake} onPointerLeave={sleep} onFocus={wake} style={{ pointerEvents: "auto" }}>
          <IslandDock
            items={items}
            rest={<Bars />}
            {...DEFAULTS}
            {...props}
            open={user ? picked : SCRIPT[step][0]}
            onOpenChange={setPicked}
            expanded={!user && SCRIPT[step][1]}
          />
        </div>
      </div>
    </div>
  );
}
