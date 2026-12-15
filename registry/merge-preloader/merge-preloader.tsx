"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * MergePreloader: liquid-metal droplets orbit the centre and are pulled into one
 * mercury blob as the load progresses (metaballs, smooth-min SDF, one fullscreen
 * shader). At 100% the drop swells with a spring until it floods the frame, then
 * a hole opens in its middle and the metal runs off the edges as a wobbling ring,
 * revealing what is underneath.
 */
export type MergePreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over `tasks`. */
  progress?: number;
  /** Promises to wait for; progress is the share of them that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires when the hole starts to open (start entrance animations underneath here). */
  onReveal?: () => void;
  /** Fires once the ring is gone and the overlay has unmounted. */
  onDone?: () => void;
  /** Shortest load in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = wait forever). */
  timeout?: number;
  /** Text next to the counter and for screen readers. */
  label?: string;
  /** Number of orbiting droplets, 3–8. */
  droplets?: number;
  /** Metal tint multiplied into the reflections. Neutral silver by default. */
  tint?: string;
  /** How gooey the merge is, 0–1: higher stretches longer bridges and slows the droplets. */
  viscosity?: number;
  /** Overlay background until the hole opens. */
  background?: string;
  /** Cover the whole window (position: fixed) instead of the component's own box. */
  fixed?: boolean;
  /** Content revealed underneath. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.mgp{position:absolute;inset:0;z-index:20;overflow:hidden;container-type:size;background:var(--mgp-bg);transition:opacity .22s}
.mgp[data-fixed]{position:fixed;z-index:200}
.mgp[data-open]{background:transparent}
.mgp canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .5s ease-out}
.mgp[data-gl] canvas{opacity:1}
.mgp-n{position:absolute;left:0;right:0;top:calc(50% + 37cqmin);display:flex;justify-content:center;gap:10px;color:var(--mgp-fg);
  font:500 11px/1 ui-monospace,"SF Mono","Cascadia Mono",Consolas,monospace;letter-spacing:.16em;text-transform:uppercase;
  font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;transition:opacity .25s,transform .45s cubic-bezier(.3,0,.2,1)}
.mgp-n span{opacity:.55}
.mgp-n b{font-weight:500;min-width:4ch;text-align:right}
.mgp[data-out] .mgp-n{opacity:0;transform:translateY(6px)}
`;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// Everything is in units of the box's short side, origin at the centre, y up.
const FRAG = `precision highp float;
uniform vec2 uRes;
uniform float uPx, uTime, uCount, uCore, uK, uBevel, uWob, uHole, uHoleWob, uBgA, uRipple, uShadow;
uniform vec3 uDrops[8];
uniform vec3 uBg, uTint;

float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }

// x: the real distance (edge, coverage); y: a fatter blend used only for shading,
// so pockets between merging drops bulge up like surface tension instead of sinking
// z: the local feature radius (distance-weighted), so a small drop domes as fully as the big one
vec3 field(vec2 p){
  float d = length(p) - uCore;
  float f = d;
  float kf = uK + .09;
  float w = exp(-max(d, -.05) * 40.);
  float ws = w, rs = w * uCore;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uCount) break;
    vec3 c = uDrops[i];
    float di = length(p - c.xy) - c.z;
    d = smin(d, di, uK);
    f = smin(f, di, kf);
    w = exp(-max(di, -.05) * 40.) * step(.002, c.z);
    ws += w;
    rs += w * c.z;
  }
  // slow bulges around the centre, faded out at the middle where the angle is undefined
  float r = length(p);
  float a = atan(p.y, p.x);
  float wb = sin(3. * a + uTime * 1.7) * .55 + sin(5. * a - uTime * 2.3 + 1.3) * .3 + sin(2. * a + uTime * 1.1) * .4;
  vec2 o = vec2(d, f) + uWob * wb * r / (r + .06);
  if (uHole > 0.) {
    float hw = sin(3. * a - uTime * 3.1) * .6 + sin(5. * a + uTime * 4.3 + 2.) * .3 + sin(2. * a + 1.) * .5;
    float dh = r - uHole - uHoleWob * hw;
    o = vec2(smax(o.x, -dh, .05), smax(o.y, -dh, .05));
  }
  return vec3(o, rs / ws);
}

// a grey photo studio: dark floor, soft horizon, two softboxes and a strip light
float box(vec2 q, vec2 c, vec2 s, float soft){
  vec2 e = abs(q - c) - s;
  return 1. - smoothstep(-soft, soft, max(e.x, e.y));
}
vec3 env(vec3 r){
  float az = atan(r.x, r.z) + sin(uTime * .21) * .3;
  // horizon sits below eye level, so flat metal mirrors bright sky, not a hard split
  float el = asin(clamp(r.y, -1., 1.)) + .32;
  vec2 q = vec2(az, el);
  // bright studio sky over a dark floor, split by a crisp horizon
  float sky = mix(.55, 1., smoothstep(.0, 1.3, el));
  float floorv = .025 + .3 * smoothstep(-.3, -1.5, el) * (.6 + .4 * sin(az * 2. + 1.));
  float v = mix(floorv, sky, smoothstep(-.03, .03, el));
  v -= .12 * exp(-abs(el - .05) * 18.);
  // the darker studio wall behind the camera: domes get a soft centre-to-rim gradient
  v *= mix(.55, 1., smoothstep(.15, 1.25, length((q - vec2(.12, .42)) * vec2(.8, 1.))));
  // the backdrop behind the drop lights its rim
  v = mix(v, .7 + .2 * r.y, smoothstep(1.9, 2.8, abs(az)) * step(-.4, el));
  v += 2.8 * box(q, vec2(-.95, 1.1), vec2(.32, .2), .05);
  v += .9 * box(q, vec2(-.7, .7), vec2(.4, .2), .1);
  v += 1.4 * box(q, vec2(1.35, .25), vec2(.07, .6), .03);
  v += .5 * box(q, vec2(.2, -.55), vec2(1.1, .04), .05);
  v += 1.5 * box(q, vec2(.45, 1.12), vec2(.75, .05), .03);
  return vec3(v);
}

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main(){
  vec2 p = (gl_FragCoord.xy - .5 * uRes) * uPx;
  vec3 fd = field(p);
  float d = fd.x;
  vec4 bg = vec4(uBg * uBgA, uBgA);
  // faint light the metal throws onto the backdrop
  bg.rgb += uTint * .05 * exp(-max(d, 0.) * 9.) * uBgA;

  float a = clamp(.5 - d / uPx, 0., 1.);
  vec3 col = vec3(0.);
  if (d < 2. * uPx) {
    float e = uPx * 1.5;
    vec2 fx1 = field(p + vec2(e, 0.)).xy, fx0 = field(p - vec2(e, 0.)).xy;
    vec2 fy1 = field(p + vec2(0., e)).xy, fy0 = field(p - vec2(0., e)).xy;
    vec2 gt = vec2(fx1.x - fx0.x, fy1.x - fy0.x);
    // smooth-min breaks |grad| = 1 inside the pockets it fills: treat those as interior too
    float pocket = smoothstep(.9, .55, length(gt) / (2. * e)) * smoothstep(0., .02, -d);
    vec2 g = mix(gt, vec2(fx1.y - fx0.y, fy1.y - fy0.y), pocket);
    g /= max(length(g), 1e-5);
    // quarter-circle profile: vertical wall at the edge, flat on top past the bevel
    float bev = uBevel > .05 ? uBevel : max(fd.z * .98, uBevel);
    float s = max(clamp(-d / bev, 0., 1.), clamp(-fd.y / (bev * 1.7 + .05), 0., 1.) * pocket);
    float q = 1. - s;
    vec3 n = vec3(g * q * .98, sqrt(max(1. - q * q * .96, 0.)));
    if (uRipple > 0.) {
      // slow, crossing swells on the flooded sheet
      vec2 rp = vec2(sin(p.x * 3.1 + p.y * 1.7 + uTime * 1.9) + .5 * sin(p.y * 5.3 - uTime * 2.4),
                     sin(p.y * 2.7 - p.x * 2.2 - uTime * 1.6) + .5 * sin(p.x * 4.7 + uTime * 2.2));
      n.xy += rp * uRipple * .075 * s;
      n = normalize(n);
    }
    vec3 v = vec3(0., 0., 1.);
    vec3 r = reflect(-v, n);
    vec3 c = env(r) * uTint;
    float f = pow(1. - n.z, 5.);
    // a touch of fresnel at the lip, a soft occlusion where the profile turns down
    c *= mix(1., .78, smoothstep(.55, .95, q));
    c += uTint * f * .6;
    vec3 L1 = normalize(vec3(-.45, .62, .64));
    vec3 L2 = normalize(vec3(.7, -.3, .65));
    c += pow(max(dot(n, normalize(L1 + v)), 0.), 140.) * 3.;
    c += pow(max(dot(n, normalize(L2 + v)), 0.), 70.) * .35;
    col = c / (1. + c * .35) * 1.12;
  }
  vec4 o = vec4(col, 1.) * a + bg * (1. - a);
  // once the backdrop is gone, the ring casts a soft shadow onto what it reveals
  if (uShadow > 0.) o.a = max(o.a, (1. - a) * uShadow * exp(-max(d, 0.) / .045));
  o.rgb += (hash(gl_FragCoord.xy) - .5) / 255.;
  gl_FragColor = vec4(min(o.rgb, vec3(o.a)), o.a);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const outQuint = (t: number) => 1 - (1 - t) ** 5;
const inQuad = (t: number) => t * t;
const inOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

// timeline, ms
const GATHER = 200;
const SQUASH = 150;
const HOLE = 860;

// deterministic per-droplet orbit shapes
const DROPS = Array.from({ length: 8 }, (_, i) => {
  const h = (k: number) => {
    const x = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    a: 0.2 + h(1) * 0.1,
    b: 0.55 + h(2) * 0.3,
    rot: h(3) * Math.PI,
    w: (0.55 + h(4) * 0.45) * (i % 4 === 3 ? -1 : 1),
    jit: (h(5) - 0.5) * 0.6,
    r: 0.036 + h(6) * 0.022,
    k: 34 + h(7) * 30,
  };
});

function parseColor(ctx: CanvasRenderingContext2D | null, c: string, fb: [number, number, number]) {
  if (!ctx) return fb;
  ctx.fillStyle = "#000";
  ctx.fillStyle = c;
  const s = String(ctx.fillStyle);
  if (s[0] === "#") {
    const n = parseInt(s.slice(1, 7), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as [number, number, number];
  }
  const m = s.match(/[\d.]+/g);
  return m ? ([+m[0] / 255, +m[1] / 255, +m[2] / 255] as [number, number, number]) : fb;
}

export function MergePreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1600,
  timeout = 10000,
  label = "Loading",
  droplets = 6,
  tint = "#d6d6d6",
  viscosity = 0.5,
  background = "#0b0b0c",
  fixed = false,
  children,
  className,
  style,
}: MergePreloaderProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // live props for the animation loop, which is set up once
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout, droplets, tint, viscosity, background });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout, droplets, tint, viscosity, background };
  });

  useEffect(() => {
    if (!tasks) {
      work.current = { done: 0, total: 0, active: false };
      return;
    }
    const st = { done: 0, total: tasks.length, active: true };
    work.current = st;
    let on = true;
    for (const p of tasks)
      Promise.resolve(p)
        .catch(() => {})
        .then(() => {
          if (on) st.done++;
        });
    return () => {
      on = false;
    };
  }, [tasks]);

  useEffect(() => {
    const el = overlay.current;
    if (!el) return;
    // the canvas lives and dies with this effect, so a lost context is never reused
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    el.prepend(canvas);
    const num = el.querySelector<HTMLElement>(".mgp-n b")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    let finished = false;
    let shown = 0;
    let lastPct = -1;

    const target = () => {
      const o = live.current;
      if (o.timeout > 0 && performance.now() - t0 > o.timeout) return 1;
      if (typeof o.progress === "number") return clamp01(o.progress);
      const w = work.current;
      return w.active ? (w.total ? w.done / w.total : 1) : 1;
    };
    const advance = (now: number, dt: number) => {
      const goal = clamp01(Math.min(target(), (now - t0) / live.current.minDuration));
      shown = Math.max(shown, shown + (goal - shown) * (1 - Math.exp(-dt / 0.16)));
      if (goal >= 1 && shown > 0.996) shown = 1;
      const pct = Math.round(shown * 100);
      if (pct !== lastPct) {
        lastPct = pct;
        num.textContent = `${pct}%`;
        el.setAttribute("aria-valuenow", String(pct));
      }
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      live.current.onDone?.();
      setDone(true);
    };

    let vw = el.clientWidth || 1;
    let vh = el.clientHeight || 1;

    const gl = reduce
      ? null
      : canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });

    // reduced motion (or no WebGL): just the counter, then a short fade
    if (!gl) {
      canvas.remove();
      let last = t0;
      const wait = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        advance(now, dt);
        if (shown < 1) return void (raf = requestAnimationFrame(wait));
        live.current.onReveal?.();
        el.style.opacity = "0";
        window.setTimeout(finish, 240);
      };
      raf = requestAnimationFrame(wait);
      return () => {
        cancelAnimationFrame(raf);
        delete el.dataset.out;
        el.style.opacity = "";
      };
    }

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = {
      res: U("uRes"), px: U("uPx"), time: U("uTime"), count: U("uCount"), core: U("uCore"), k: U("uK"),
      bevel: U("uBevel"), wob: U("uWob"), hole: U("uHole"), holeWob: U("uHoleWob"), bgA: U("uBgA"),
      ripple: U("uRipple"), shadow: U("uShadow"), drops: U("uDrops"), bg: U("uBg"), tint: U("uTint"),
    };

    const cctx = document.createElement("canvas").getContext("2d");
    let tintKey = "";
    let bgKey = "";

    let dpr = 1;
    const resize = () => {
      vw = el.clientWidth || 1;
      vh = el.clientHeight || 1;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      // keep the fill rate sane on big screens
      dpr = Math.min(dpr, Math.sqrt(3_200_000 / (vw * vh)));
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(el);

    type Phase = "load" | "gather" | "swell" | "hole";
    let phase: Phase = "load";
    let ps = t0;
    let last = t0;
    let revealed = false;
    // per-droplet orbit scale, each on its own spring so the pull is staggered
    const orb = DROPS.map(() => ({ x: 1, v: 0 }));
    const ang = DROPS.map(() => 0);
    // swell spring: underdamped, the overshoot hides past the frame
    const sw = { x: 0, v: 0 };
    const drops = new Float32Array(24);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const o = live.current;
      const visc = clamp01(o.viscosity);
      const n = Math.max(3, Math.min(8, Math.round(o.droplets) || 6));
      const t = Math.max(0, now - t0) / 1000;
      const unit = Math.min(vw, vh);
      const cover = Math.hypot(vw, vh) / 2 / unit + 0.1;

      if (phase === "load") {
        advance(now, dt);
        if (shown >= 1) {
          phase = "gather";
          ps = now;
          el.dataset.out = "";
        }
      }
      const pt = now - ps;
      const s = phase === "load" ? shown : 1;
      const pull = inOutSine(s);

      // orbit scale springs
      const orbGoal = phase === "load" ? 1 - pull : 0;
      const slow = 1 / (0.6 + visc * 0.9);
      for (let i = 0; i < n; i++) {
        const sp = orb[i];
        const K = (phase === "load" ? DROPS[i].k : 260) * slow;
        const C = 2 * 0.62 * Math.sqrt(K);
        for (let m = 0, h = dt / 4; m < 4; m++) {
          sp.v += (K * (orbGoal - sp.x) - C * sp.v) * h;
          sp.x += sp.v * h;
        }
        // droplets speed up as they close in, like water circling a drain
        ang[i] += dt * DROPS[i].w * (1 + 1.6 * pull) * slow * 1.4;
      }

      let core = lerp(0.04, 0.085, pull);
      // floor for the per-pixel bevel (the shader takes the local drop radius when larger)
      let bevel = 0.03;
      let wob = 0.002 + 0.008 * pull;
      let hole = 0;
      let holeWob = 0;
      let bgA = 1;
      let ripple = 0;
      let shadow = 0;

      if (phase === "gather" && pt >= GATHER) {
        phase = "swell";
        ps = now;
      } else if (phase === "swell" || phase === "hole") {
        const st = phase === "swell" ? pt : pt + 99999;
        // squash first, then the spring launches it
        const squash = phase === "swell" && st < SQUASH ? Math.sin((st / SQUASH) * Math.PI) * 0.12 : 0;
        if (st >= SQUASH) {
          const K = 95;
          const C = 2 * 0.58 * Math.sqrt(K);
          for (let m = 0, h = dt / 4; m < 4; m++) {
            sw.v += (K * (1 - sw.x) - C * sw.v) * h;
            sw.x += sw.v * h;
          }
        }
        // ease the radius so the swell accelerates out of the squash
        const R = lerp(0.085, cover, sw.x * sw.x * (2 - Math.min(1, sw.x))) * (1 - squash);
        core = Math.max(R, 0.06);
        bevel = Math.max(0.07, core * 0.85);
        wob = 0.008 + Math.min(0.03, Math.abs(sw.v) * 0.006);
        ripple = clamp01(sw.x) * 0.9;
        if (phase === "swell" && ((sw.x >= 1 && pt > SQUASH) || pt > 900)) {
          phase = "hole";
          ps = now;
        }
      }
      if (phase === "hole") {
        if (!revealed) {
          revealed = true;
          el.dataset.open = "";
          o.onReveal?.();
        }
        const k = clamp01((now - ps) / HOLE);
        // the hole bursts open and slows into a ring hugging the frame, then the ring runs off
        const rest = Math.min(vw, vh) / 2 / unit + 0.06;
        const open = outQuint(clamp01(k / 0.55));
        const run = inQuad(clamp01((k - 0.36) / 0.64));
        bgA = 0;
        hole = 0.0001 + open * rest + run * (cover + 0.3 - rest);
        holeWob = Math.min(hole * 0.09, 0.012 + 0.03 * Math.sin(k * Math.PI));
        core = Math.max(core, cover) + 0.45 * run;
        // a wide rounded lip, so the receding sheet keeps catching the softboxes
        bevel = 0.08 + 0.22 * open;
        ripple *= 1 - 0.6 * open;
        shadow = 0.5 * (1 - run);
        if (k >= 1) {
          cancelAnimationFrame(raf);
          finish();
          return;
        }
      }

      // pulled droplets settle just under the core's skin and ride it as travelling bulges;
      // once they sink deeper they shrink away, so the merged blob has no dimples inside
      const skin = Math.min(core, 0.085) * 0.84;
      for (let i = 0; i < 8; i++) {
        const D = DROPS[i];
        const base = (i / n) * Math.PI * 2 + D.jit + ang[i];
        const ex = Math.cos(base) * D.a;
        const ey = Math.sin(base) * D.a * D.b;
        const x = ex * Math.cos(D.rot) - ey * Math.sin(D.rot);
        const y = ex * Math.sin(D.rot) + ey * Math.cos(D.rot);
        const L = Math.hypot(x, y) || 1;
        const len = Math.max(0, lerp(skin, L, orb[i].x));
        const r = D.r * (0.8 + 0.2 * clamp01(orb[i].x));
        const sink = core - len;
        drops[i * 3] = (x / L) * len;
        drops[i * 3 + 1] = (y / L) * len;
        drops[i * 3 + 2] = r * (1 - smooth(0, r * 1.4, sink));
      }

      if (!visible) return;
      if (o.tint !== tintKey) {
        tintKey = o.tint;
        gl.uniform3fv(u.tint, parseColor(cctx, o.tint, [0.84, 0.84, 0.84]));
      }
      if (o.background !== bgKey) {
        bgKey = o.background;
        gl.uniform3fv(u.bg, parseColor(cctx, o.background, [0.04, 0.04, 0.05]));
      }
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.px, 1 / Math.min(canvas.width, canvas.height));
      gl.uniform1f(u.time, t);
      // once swelling, the droplets are fully absorbed: skip them
      gl.uniform1f(u.count, phase === "hole" ? 0 : n);
      gl.uniform1f(u.core, core);
      gl.uniform1f(u.k, lerp(0.05, 0.13, pull) * (0.45 + visc * 1.3) + (phase === "load" ? 0 : 0.03));
      gl.uniform1f(u.bevel, bevel);
      gl.uniform1f(u.wob, wob);
      gl.uniform1f(u.hole, hole);
      gl.uniform1f(u.holeWob, holeWob);
      gl.uniform1f(u.bgA, bgA);
      gl.uniform1f(u.ripple, ripple);
      gl.uniform1f(u.shadow, shadow);
      gl.uniform3fv(u.drops, drops);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // fade the canvas in over the identical CSS backdrop once the first frame exists
      if (el.dataset.gl === undefined) el.dataset.gl = "";
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      delete el.dataset.gl;
      delete el.dataset.out;
      delete el.dataset.open;
    };
  }, []);

  // pick a readable counter colour for the chosen backdrop
  const fg = /^#?([0-9a-f]{6})$/i.test(background)
    ? (() => {
        const v = parseInt(background.replace("#", ""), 16);
        const l = 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
        return l > 140 ? "#1a1a1c" : "#e8e8ea";
      })()
    : "#e8e8ea";

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      {children}
      {!done && (
        <div
          ref={overlay}
          className="mgp"
          data-fixed={fixed ? "" : undefined}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          style={{ "--mgp-bg": background, "--mgp-fg": fg } as CSSProperties}
        >
          <style>{CSS}</style>
          <div className="mgp-n" aria-hidden="true">
            <span>{label}</span>
            <b>0%</b>
          </div>
        </div>
      )}
    </div>
  );
}
