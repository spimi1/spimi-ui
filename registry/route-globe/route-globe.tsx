"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { LAND_H, LAND_MASK, LAND_W } from "./land-mask";

/**
 * RouteGlobe: a dotted Earth on a 2D canvas with planes flying great-circle routes into a set of
 * hubs. On start the sphere springs open and every land dot shoots out of the centre and bounces
 * onto its spot, in a wave that spreads from the view's centre; then the hubs pop in and the
 * first planes take off. Drag to spin (mouse and pen; touch keeps scrolling the page).
 */

export type LatLon = [lat: number, lon: number];

export type RouteGlobeProps = {
  /** Where routes land. The first one gets a slow pulse ring. */
  hubs?: LatLon[];
  /** Where routes take off; each new flight picks one at random. */
  origins?: LatLon[];
  /** The point the globe rests facing, [lat, lon]. */
  center?: LatLon;
  /** Degrees per second the resting view turns east; 0 keeps a slow sway around `center`. */
  spin?: number;
  /** Points on the whole sphere before the land mask; about 30% of them are land. */
  dots?: number;
  /** Most routes in the air at once. */
  maxRoutes?: number;
  /** Globe radius as a share of the shorter side of the box. */
  radius?: number;
  /** Land dot colour (hex). */
  dotColor?: string;
  /** Route, hub and ring colour (hex). */
  routeColor?: string;
  /** Plane colour (hex); defaults to routeColor. */
  planeColor?: string;
  /** Sphere body colour (hex); the top-left is lit a little. */
  globeColor?: string;
  /** The intro plays when this turns true; keep it false until the globe is on screen. */
  play?: boolean;
  /** Let mouse and pen drags spin the globe. */
  draggable?: boolean;
  className?: string;
  style?: CSSProperties;
};

const DEFAULT_HUBS: LatLon[] = [
  [40.71, -74.0], // New York
  [51.51, -0.13], // London
  [25.2, 55.27], // Dubai
  [1.35, 103.82], // Singapore
  [37.77, -122.42], // San Francisco
];

const DEFAULT_ORIGINS: LatLon[] = [
  [38.72, -9.14], [12.97, 77.59], [52.23, 21.01], [47.5, 19.04], [32.09, 34.78], [-23.55, -46.63],
  [4.71, -74.07], [6.52, 3.38], [52.52, 13.4], [48.86, 2.35], [19.43, -99.13], [-34.6, -58.38],
  [-1.29, 36.82], [41.01, 28.98], [59.33, 18.07], [19.08, 72.88], [35.68, 139.69], [-33.92, 18.42],
  [40.42, -3.7], [45.46, 9.19], [-12.05, -77.04], [64.15, -21.94], [-33.87, 151.21], [37.57, 126.98],
  [30.04, 31.24], [43.65, -79.38], [22.32, 114.17], [55.76, 37.62], [-36.85, 174.76], [14.6, 120.98],
];

const RAD = Math.PI / 180;
const toV = (lat: number, lon: number): [number, number, number] => {
  const p = lat * RAD;
  const l = lon * RAD;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
};

// damped spring step: 0 at x=0, settles at 1 after one visible overshoot
const springOut = (x: number, k = 4, w = 7.5) => (x <= 0 ? 0 : x >= 1.6 ? 1 : 1 - Math.exp(-k * x) * Math.cos(w * x));

function rgb(hex: string): [number, number, number] {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255];
}
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",");

let maskBits: Uint8Array | null = null;
const isLand = (lat: number, lon: number) => {
  if (!maskBits) maskBits = Uint8Array.from(atob(LAND_MASK), (c) => c.charCodeAt(0));
  const r = Math.min(LAND_H - 1, Math.max(0, Math.floor(90 - lat)));
  const c = (((Math.floor(lon + 180) % LAND_W) + LAND_W) % LAND_W) | 0;
  const k = r * LAND_W + c;
  return (maskBits[k >> 3] >> (7 - (k & 7))) & 1;
};

// land points on an even (Fibonacci) sphere, as unit vectors
function landPoints(n: number) {
  const out: number[] = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const lat = Math.asin(y) / RAD;
    const lon = ((((i * g) / RAD) % 360) + 540) % 360 - 180;
    if (isLand(lat, lon)) out.push(...toV(lat, lon));
  }
  return new Float32Array(out);
}

function arcPoints(a: LatLon, b: LatLon, n = 64) {
  const A = toV(a[0], a[1]);
  const B = toV(b[0], b[1]);
  const dot = Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
  const om = Math.acos(dot);
  const so = Math.sin(om) || 1;
  const lift = 0.06 + om * 0.2; // longer flights climb higher
  const out = new Float32Array((n + 1) * 3);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ka = Math.sin((1 - t) * om) / so;
    const kb = Math.sin(t * om) / so;
    const h = 1 + Math.sin(Math.PI * t) * lift;
    out[i * 3] = (A[0] * ka + B[0] * kb) * h;
    out[i * 3 + 1] = (A[1] * ka + B[1] * kb) * h;
    out[i * 3 + 2] = (A[2] * ka + B[2] * kb) * h;
  }
  return out;
}

// a small airliner seen from above, nose pointing +x
const PLANE_D =
  "M12 0c0-.9-.8-1.5-2-1.5H4.2L-1.8-9.5h-2.4L-.6-1.5h-5.1L-8-4.6h-1.8L-8.6 0-9.8 4.6H-8l2.3-3.1h5.1L-4.2 9.5h2.4L4.2 1.5H10c1.2 0 2-.6 2-1.5z";

type Flight = { pts: Float32Array; t0: number; dur: number; hub: number };

export function RouteGlobe({
  hubs = DEFAULT_HUBS,
  origins = DEFAULT_ORIGINS,
  center = [24, -30],
  spin = 0,
  dots = 36000,
  maxRoutes = 7,
  radius = 0.44,
  dotColor = "#efede6",
  routeColor = "#e6ff5c",
  planeColor,
  globeColor = "#16191f",
  play = true,
  draggable = true,
  className,
  style,
}: RouteGlobeProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const startAt = useRef<number | null>(null);
  const kick = useRef<() => void>(() => {});
  // everything the frame loop reads, so changing a colour never rebuilds the scene
  const live = useRef({ hubs, origins, center, spin, maxRoutes, radius, dotColor, routeColor, planeColor, globeColor, draggable });
  useEffect(() => {
    live.current = { hubs, origins, center, spin, maxRoutes, radius, dotColor, routeColor, planeColor, globeColor, draggable };
    kick.current();
  });

  useEffect(() => {
    if (play && startAt.current == null) {
      startAt.current = performance.now();
      kick.current();
    }
  }, [play]);

  useEffect(() => {
    const el = wrap.current;
    const canvas = cvs.current;
    const ctx = canvas?.getContext("2d");
    if (!el || !canvas || !ctx) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const PLANE = new Path2D(PLANE_D);
    const land = landPoints(Math.max(2000, Math.min(120000, Math.round(dots))));
    const count = land.length / 3;

    // intro order: distance from the resting centre, with a little noise so the wave isn't a ring
    const c0 = toV(live.current.center[0], live.current.center[1]);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const d = land[i * 3] * c0[0] + land[i * 3 + 1] * c0[1] + land[i * 3 + 2] * c0[2];
      seeds[i] = Math.acos(Math.min(1, d)) / Math.PI + Math.random() * 0.05;
    }

    let raf = 0;
    let visible = true;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let yaw = live.current.center[1] * RAD + (reduced ? 0 : 1.3); // swings in from the east
    let tilt = live.current.center[0] * RAD;
    let vYaw = 0;
    let drag: { x: number; y: number; yaw: number; tilt: number } | null = null;
    let lastDrag = -1e9;
    let spun = 0;
    let lastNow = 0;
    const flights: Flight[] = [];
    let nextFlight = 0;

    const spawn = (now: number) => {
      const L = live.current;
      if (!L.hubs.length || !L.origins.length) return;
      const hub = Math.floor(Math.random() * L.hubs.length);
      const o = L.origins[Math.floor(Math.random() * L.origins.length)];
      flights.push({ pts: arcPoints(o, L.hubs[hub]), t0: now, dur: 3400 + Math.random() * 1600, hub });
    };

    const resize = () => {
      const r = el.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width * dpr));
      H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W;
      canvas.height = H;
      run();
    };

    const draw = (now: number) => {
      raf = 0;
      ctx.clearRect(0, 0, W, H);
      if (startAt.current == null) return;
      const L = live.current;
      const born = reduced ? -1e6 : startAt.current;
      const t = (now - born) / 1000;
      const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      const R0 = Math.min(W, H) * L.radius;
      const R = R0 * springOut(t / 0.85, 4.2, 7);
      const cx = W / 2;
      const cy = H / 2;

      const dotRgb = L.dotColor;
      const route = rgb(L.routeColor).join(",");
      const body = rgb(L.globeColor);

      // spin: drag inertia, then ease back to the resting view (which may turn slowly)
      if (!drag && !reduced) {
        spun += L.spin * RAD * dt;
        const aim = L.center[1] * RAD + spun + (L.spin ? 0 : Math.sin(now / 9000) * 0.18);
        yaw += vYaw;
        vYaw *= 0.94;
        if (now - lastDrag > 2500) yaw += (aim - yaw) * (t < 3 ? 0.03 : L.spin ? 0.06 : 0.012);
        tilt += (L.center[0] * RAD - tilt) * 0.03;
      }

      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const p = [0, 0, 0];
      // rotate so (center lat, yaw) faces the viewer: around Y by yaw, then around X by tilt
      const proj = (x: number, y: number, z: number) => {
        const x1 = x * cyw - z * syw;
        const z1 = x * syw + z * cyw;
        p[0] = cx + x1 * R;
        p[1] = cy - (y * ct - z1 * st) * R;
        p[2] = y * st + z1 * ct;
      };

      // sphere body, lit from the top left, and a thin rim
      const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, Math.max(1, R));
      g.addColorStop(0, `rgba(${mix(body, [255, 255, 255], 0.07)},0.92)`);
      g.addColorStop(1, `rgba(${mix(body, [0, 0, 0], 0.3)},0.86)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0, R), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgb(dotRgb).join(",")},0.14)`;
      ctx.lineWidth = dpr;
      ctx.stroke();

      if (R >= 1) {
        // land dots in four depth bands: nearer is brighter
        const s = 1.7 * dpr;
        const bands: number[][] = [[], [], [], []];
        const intro = t < 2.4;
        for (let i = 0; i < count; i++) {
          let e = 1;
          if (intro) {
            e = springOut((t - 0.12 - seeds[i] * 0.6) / 0.9, 3.6, 7.8);
            if (e <= 0) continue;
          }
          proj(land[i * 3], land[i * 3 + 1], land[i * 3 + 2]);
          if (p[2] <= 0.02) continue;
          if (e !== 1) {
            const f = e * (R0 / R);
            p[0] = cx + (p[0] - cx) * f;
            p[1] = cy + (p[1] - cy) * f;
          }
          bands[p[2] > 0.75 ? 3 : p[2] > 0.5 ? 2 : p[2] > 0.25 ? 1 : 0].push(p[0], p[1]);
        }
        const dc = rgb(dotRgb).join(",");
        const alpha = [0.16, 0.3, 0.46, 0.62];
        for (let b = 0; b < 4; b++) {
          ctx.fillStyle = `rgba(${dc},${alpha[b]})`;
          const arr = bands[b];
          for (let i = 0; i < arr.length; i += 2) ctx.fillRect(arr[i] - s / 2, arr[i + 1] - s / 2, s, s);
        }

        // flights start once the land has settled
        if (reduced) {
          if (!flights.length)
            for (let i = 0; i < Math.min(L.maxRoutes, L.origins.length); i++) {
              const hub = i % Math.max(1, L.hubs.length);
              if (L.hubs[hub]) flights.push({ pts: arcPoints(L.origins[i], L.hubs[hub]), t0: -1e9, dur: 1, hub });
            }
        } else if (t > 1.5 && now > nextFlight && flights.length < L.maxRoutes) {
          spawn(now);
          nextFlight = now + 700 + Math.random() * 900;
        }

        ctx.lineCap = "round";
        for (let a = flights.length - 1; a >= 0; a--) {
          const f = flights[a];
          const k = reduced ? 1 : (now - f.t0) / f.dur;
          if (k > 1.9) {
            flights.splice(a, 1);
            continue;
          }
          const n = f.pts.length / 3 - 1;
          const head = Math.min(1, k);
          const tail = reduced ? 0 : Math.max(0, Math.min(1, (k - 0.55) / 1.1));
          const i0 = Math.floor(tail * n);
          const i1 = Math.floor(head * n);
          let px = 0;
          let py = 0;
          let dx = 1;
          let dy = 0;
          let has = false;
          for (let i = i0; i <= i1; i++) {
            proj(f.pts[i * 3], f.pts[i * 3 + 1], f.pts[i * 3 + 2]);
            if (p[2] < -0.05) {
              has = false;
              continue;
            }
            if (has) {
              dx = p[0] - px;
              dy = p[1] - py;
              const fade = (i - i0) / Math.max(1, i1 - i0);
              ctx.strokeStyle = `rgba(${route},${(0.75 * (0.15 + 0.85 * fade)).toFixed(3)})`;
              ctx.lineWidth = 1.3 * dpr;
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(p[0], p[1]);
              ctx.stroke();
            }
            px = p[0];
            py = p[1];
            has = true;
          }
          // the plane at the tip, turned along the path, a little larger nearer the viewer
          if (head < 1 && has) {
            const sc = dpr * (0.75 + 0.35 * Math.max(0, p[2]));
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(Math.atan2(dy, dx));
            ctx.scale(sc, sc);
            ctx.shadowColor = "rgba(0,0,0,0.45)";
            ctx.shadowBlur = 6 * dpr;
            ctx.fillStyle = L.planeColor ?? L.routeColor;
            ctx.fill(PLANE);
            ctx.restore();
          }
          // landing ring
          const hub = L.hubs[f.hub];
          if (k >= 1 && !reduced && hub) {
            const q = Math.min(1, (k - 1) / 0.6);
            proj(...toV(hub[0], hub[1]));
            if (p[2] > 0) {
              ctx.strokeStyle = `rgba(${route},${(1 - q) * 0.9})`;
              ctx.lineWidth = 1.5 * dpr;
              ctx.beginPath();
              ctx.arc(p[0], p[1], (4 + q * 18) * dpr, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }

        // hubs pop in after the land
        L.hubs.forEach((h, i) => {
          proj(...toV(h[0], h[1]));
          if (p[2] <= 0) return;
          const pop = springOut((t - 1 - i * 0.08) / 0.6, 3.4, 9);
          if (pop <= 0) return;
          ctx.fillStyle = L.routeColor;
          ctx.beginPath();
          ctx.arc(p[0], p[1], (i === 0 ? 4.5 : 3) * dpr * pop, 0, Math.PI * 2);
          ctx.fill();
          if (i === 0 && !reduced) {
            const q = ((now - born) / 2200) % 1;
            ctx.strokeStyle = `rgba(${route},${0.7 * (1 - q)})`;
            ctx.lineWidth = 1.2 * dpr;
            ctx.beginPath();
            ctx.arc(p[0], p[1], (5 + q * 22) * dpr, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }

      if (!reduced && visible && !document.hidden) raf = requestAnimationFrame(draw);
    };

    function run() {
      if (!raf) raf = requestAnimationFrame(draw);
    }
    kick.current = run;

    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !live.current.draggable) return;
      drag = { x: e.clientX, y: e.clientY, yaw, tilt };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const R = (Math.min(W, H) * live.current.radius) / dpr;
      const ny = drag.yaw - ((e.clientX - drag.x) / R) * 0.9;
      vYaw = ny - yaw;
      yaw = ny;
      tilt = Math.max(-60 * RAD, Math.min(70 * RAD, drag.tilt + ((e.clientY - drag.y) / R) * 0.6));
      // the resting view follows wherever the user left it, so spin carries on from there
      spun = yaw - live.current.center[1] * RAD;
      run();
    };
    const up = () => {
      if (!drag) return;
      drag = null;
      lastDrag = performance.now();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) run();
    });
    io.observe(el);
    const vis = () => !document.hidden && run();
    document.addEventListener("visibilitychange", vis);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    resize();

    return () => {
      cancelAnimationFrame(raf);
      kick.current = () => {};
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [dots]);

  return (
    <div
      ref={wrap}
      className={className}
      aria-hidden="true"
      style={{ position: "relative", width: "100%", height: "100%", cursor: draggable ? "grab" : undefined, ...style }}
    >
      <canvas ref={cvs} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}
