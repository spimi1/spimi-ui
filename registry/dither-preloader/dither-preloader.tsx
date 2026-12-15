"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * DitherPreloader: a 1-bit, print-like loading screen. One fullscreen shader
 * renders everything through an 8×8 Bayer matrix: a soft gradient band rising
 * with progress and a huge counter rendered to a 2D canvas and dithered as tone.
 * At 100% a noisy front sweeps across, inks the paper and dissolves it through
 * the Bayer threshold while the cell size steps down (chunky → fine), so the
 * last pixels sparkle away over the content underneath.
 */
export type DitherPreloaderProps = {
  /** Controlled load progress, 0–1. Takes priority over `tasks`. */
  progress?: number;
  /** Promises to wait for; progress is the share of them that has settled. Keep the array stable. */
  tasks?: readonly Promise<unknown>[];
  /** Fires when the dissolve starts (start entrance animations underneath here). */
  onReveal?: () => void;
  /** Fires once the last pixel is gone and the overlay has unmounted. */
  onDone?: () => void;
  /** Shortest load in ms, even when everything is already loaded. */
  minDuration?: number;
  /** Stop waiting after this many ms (0 = wait forever). */
  timeout?: number;
  /** Caption text and screen-reader label. */
  label?: string;
  /** Ink colour (the "on" pixels). */
  ink?: string;
  /** Paper colour (the "off" pixels). */
  paper?: string;
  /** Dither cell size in CSS px while loading (steps down to 1 device px during the exit). */
  cell?: number;
  /** Where the band grows from and the exit front sweeps to. */
  direction?: "up" | "down" | "radial";
  /** Overlay colour before the first WebGL frame and without WebGL. Defaults to `paper`. */
  background?: string;
  /** Cover the whole window (position: fixed) instead of the component's own box. */
  fixed?: boolean;
  /** Content revealed underneath. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.dthp{position:absolute;inset:0;z-index:20;overflow:hidden;background:var(--dthp-bg);color:var(--dthp-ink);
  font:500 11px/1 ui-monospace,"SF Mono","Cascadia Mono",Consolas,monospace;letter-spacing:.14em;text-transform:uppercase}
.dthp[data-fixed]{position:fixed;z-index:200}
.dthp[data-live]{background:transparent}
.dthp[data-fade]{opacity:0;transition:opacity .22s ease-out}
.dthp-gl,.dthp-gl canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.dthp-cap{position:absolute;left:clamp(14px,3.2%,40px);top:clamp(14px,4%,40px);display:flex;gap:12px;align-items:center;
  white-space:nowrap;transition:opacity .25s ease-out}
.dthp-cap i{width:7px;height:7px;background:currentColor;animation:dthp-blink 1s steps(2,jump-none) infinite}
.dthp[data-dir=down] .dthp-cap{top:auto;bottom:clamp(14px,4%,40px)}
.dthp[data-late] .dthp-cap{opacity:0;transition-duration:.18s}
.dthp-fb{position:absolute;right:4%;bottom:2%;display:none;font:800 min(38vh,30vw)/.8 system-ui,sans-serif;
  letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.dthp[data-nogl] .dthp-fb{display:block}
.dthp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@keyframes dthp-blink{to{opacity:0}}
@media (prefers-reduced-motion:reduce){.dthp-cap i{animation:none}}
`;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// Every quantity is sampled at the centre of its dither cell, so cells stay hard-edged at any size.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uCell, uP, uT, uE, uDir, uMotion, uNumOff;
uniform vec3 uInk, uPaper;
uniform sampler2D uNum;

// ordered dither threshold, 8x8 Bayer built bit by bit: the lowest bit carries the largest weight
float bayer(vec2 p){
  float v = 0., w = 16.;
  for (int i = 0; i < 3; i++){
    vec2 b = mod(floor(p), 2.);
    v += w * (2. * abs(b.x - b.y) + b.y);
    p = floor(p * .5);
    w *= .25;
  }
  return (v + .5) / 64.;
}
float hash(vec2 p){
  p = fract(p * vec2(.1031, .1137));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p){
  return vnoise(p) * .55 + vnoise(p * 2.07 + 17.3) * .3 + vnoise(p * 4.13 - 9.1) * .15;
}

void main(){
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  vec2 uv = (cell + .5) * uCell / uRes;
  float asp = uRes.x / uRes.y;
  vec2 np = uv * vec2(asp, 1.);

  // 0 at the origin of the band, 1 at the far side
  float g;
  if (uDir < .5) g = uv.y;
  else if (uDir < 1.5) g = 1. - uv.y;
  else g = length((uv - .5) * vec2(asp, 1.)) / (.5 * length(vec2(asp, 1.)));

  float n = fbm(np * 2.6 + vec2(uT * .05, -uT * .11) * uMotion);

  // the band: a soft gradient with a dense head riding on progress and a long tail fading to paper
  float P = mix(-.06, 1.06, uP);
  float d = g - P + (n - .5) * .07 + .012 * sin(np.x * 8. + np.y * 3. + uT * 1.7) * uMotion;
  float band = d < 0. ? .8 * exp(-d * d / .09) : .8 * (1. - smoothstep(0., .12, d));

  // the counter is a print knockout: ink over the light band, paper over its dense head.
  // a hard switch keeps it legible where a tonal XOR would cancel out at mid grey
  float m = texture2D(uNum, uv + vec2(0., uNumOff)).r;
  float knock = step(.42, band);
  float dt = mix(m, (1. - m) * .5, knock);
  float tone = mix(band, dt, clamp(m / .6, 0., 1.));

  // exit: a noisy front inks the paper ahead of itself, then dissolves it through the threshold
  float alpha = 1.;
  bool flip = false;
  if (uE > 0.) {
    float f = g + (n - .5) * .4 + (vnoise(np * 16. + uT * 2.) - .5) * .07;
    float s = mix(-.44, 1.4, uE) - f;
    tone = mix(tone, 1., smoothstep(-.24, -.02, s));
    float dz = clamp(s / .16, 0., 1.);
    alpha = step(dz, bayer(cell.yx + vec2(3., 5.)));
    flip = hash(cell + floor(uT * 30.) * 7.13) < .45 * dz * (1. - dz) * 4. * step(0., s);
  }

  bool on = tone > bayer(cell);
  if (flip) on = !on;
  vec3 col = on ? uInk : uPaper;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// gentle at both ends but already moving early, so the front leaves the edge right after the beat
const inOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

// timeline, ms
const HOLD = 220; // a beat on "100" before the front starts
const EXIT = 1250;
// exit progress at which the dither cell halves
const STEPS = [0.3, 0.52, 0.72];

// any CSS colour → linear 0–1 RGB through a 1×1 canvas
function parseColor(c: string, ctx: CanvasRenderingContext2D | null): [number, number, number] {
  if (!ctx) return [0, 0, 0];
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

export function DitherPreloader({
  progress,
  tasks,
  onReveal,
  onDone,
  minDuration = 1600,
  timeout = 10000,
  label = "Loading",
  ink = "#121214",
  paper = "#ececed",
  cell = 7,
  direction = "up",
  background,
  fixed = false,
  children,
  className,
  style,
}: DitherPreloaderProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  // live props for the loop, which is set up once
  const live = useRef({ progress, onReveal, onDone, minDuration, timeout, ink, paper, cell, direction });
  const work = useRef({ done: 0, total: 0, active: false });

  useEffect(() => {
    live.current = { progress, onReveal, onDone, minDuration, timeout, ink, paper, cell, direction };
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
    const box = host.current;
    if (!el || !box) return;
    const fb = el.querySelector<HTMLElement>(".dthp-fb")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    let finished = false;
    let disposed = false;

    const target = () => {
      const o = live.current;
      if (o.timeout > 0 && performance.now() - t0 > o.timeout) return 1;
      if (typeof o.progress === "number") return clamp01(o.progress);
      const w = work.current;
      return w.active ? (w.total ? w.done / w.total : 1) : 1;
    };

    // --- WebGL: the canvas is created here (not in JSX) so a StrictMode remount gets a fresh context
    const canvas = document.createElement("canvas");
    box.appendChild(canvas);
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    const num = document.createElement("canvas");
    const nctx = num.getContext("2d");
    const pick = document.createElement("canvas");
    pick.width = pick.height = 1;
    const pctx = pick.getContext("2d", { willReadFrequently: true });

    let prog: WebGLProgram | null = null;
    let tex: WebGLTexture | null = null;
    let buf: WebGLBuffer | null = null;
    const U: Record<string, WebGLUniformLocation | null> = {};
    if (gl) {
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
        return s;
      };
      prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) prog = null;
    }
    const useGL = !!(gl && prog);
    if (gl && prog) {
      gl.useProgram(prog);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      // one oversized triangle covers the screen
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const k of ["uRes", "uCell", "uP", "uT", "uE", "uDir", "uMotion", "uNumOff", "uInk", "uPaper", "uNum"])
        U[k] = gl.getUniformLocation(prog, k);
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // linear on the counter only: the soft rim becomes a dithered edge, cells stay hard
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.uniform1i(U.uNum, 0);
      el.dataset.live = "";
    } else {
      el.dataset.nogl = "";
    }

    // --- size: buffer in device px, cells in whole device px so they stay square
    let cw = 0;
    let ch = 0;
    let dpr = 1;
    let shownNum = -1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cw = Math.max(1, el.clientWidth);
      ch = Math.max(1, el.clientHeight);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      shownNum = -1; // re-render the counter at the new size
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // keep the logic running off-screen, only skip the draw
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);

    // the counter: tabular slots drawn right-aligned, filled with a vertical tone ramp
    const drawNumber = (v: number) => {
      if (!nctx || !gl || !tex) return;
      num.width = cw;
      num.height = ch;
      const H = Math.min(ch * 0.56, cw * 0.34);
      const font = `800 ${H * 1.36}px ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif`;
      nctx.font = font;
      let slot = 0;
      for (let i = 0; i < 10; i++) slot = Math.max(slot, nctx.measureText(String(i)).width);
      slot *= 0.94;
      const pad = Math.max(12, Math.min(cw, ch) * 0.05);
      const right = cw - pad;
      const base = ch - pad;
      const ramp = nctx.createLinearGradient(0, base - H, 0, base);
      ramp.addColorStop(0, "rgb(200,200,200)");
      ramp.addColorStop(1, "rgb(255,255,255)");
      nctx.fillStyle = "#000";
      nctx.fillRect(0, 0, cw, ch);
      // a soft rim, about one cell wide, turns into a dithered edge in the shader
      nctx.filter = `blur(${Math.max(1, live.current.cell * 0.45)}px)`;
      nctx.fillStyle = ramp;
      nctx.textBaseline = "alphabetic";
      nctx.textAlign = "center";
      // small "%" set high against the last digit, like a print superscript
      const pctH = H * 0.4;
      nctx.font = `800 ${pctH * 1.36}px ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif`;
      const pw = nctx.measureText("%").width;
      nctx.textAlign = "right";
      nctx.fillText("%", right, base - H + pctH);
      nctx.font = font;
      nctx.textAlign = "center";
      const s = String(v);
      const x0 = right - pw - slot * 0.06;
      for (let i = 0; i < s.length; i++) nctx.fillText(s[s.length - 1 - i], x0 - slot * (i + 0.5), base);
      nctx.filter = "none";
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, num);
    };

    // colours are parsed only when the prop string changes
    let inkStr = "";
    let paperStr = "";
    let inkRGB: [number, number, number] = [0, 0, 0];
    let paperRGB: [number, number, number] = [1, 1, 1];

    let shown = 0;
    let last = t0;
    let phase: "load" | "hold" | "out" = "load";
    let ps = t0;
    let aria = -1;
    // counter entrance: rises into place on an underdamped spring
    const sp = { x: -0.24, v: 0 };
    const K = 90;
    const C = 2 * 0.62 * Math.sqrt(K);

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      if (gl) {
        gl.deleteTexture(tex);
        gl.deleteBuffer(buf);
        gl.deleteProgram(prog);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      canvas.remove();
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      dispose();
      live.current.onDone?.();
      setDone(true);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const o = live.current;

      // progress: smoothed, never backwards, paced by minDuration
      const goal = Math.min(target(), (now - t0) / Math.max(1, o.minDuration));
      shown = Math.max(shown, shown + (goal - shown) * (1 - Math.exp(-dt / 0.18)));
      if (goal >= 1 && shown > 0.996) shown = 1;
      const pct = Math.round(shown * 100);
      if (pct !== aria) {
        aria = pct;
        el.setAttribute("aria-valuenow", String(pct));
        fb.textContent = String(pct);
        // the caption clears before the band head reaches it
        if (pct >= 84) el.dataset.late = "";
      }

      let e = 0;
      if (phase === "load" && shown >= 1) {
        phase = "hold";
        ps = now;
      }
      if (phase === "hold" && now - ps >= HOLD) {
        phase = "out";
        ps = now;
        el.dataset.out = "";
        o.onReveal?.();
        if (reduce || !useGL) {
          el.dataset.fade = "";
          setTimeout(finish, 240);
        }
      }
      if (phase === "out") {
        if (reduce || !useGL) return;
        const k = clamp01((now - ps) / EXIT);
        e = inOutSine(k);
        if (k >= 1) return finish();
      }

      for (let n = 0, h = dt / 4; n < 4; n++) {
        sp.v += (K * (0 - sp.x) - C * sp.v) * h;
        sp.x += sp.v * h;
      }
      if (reduce) sp.x = 0;

      if (!gl || !useGL || !visible) return;

      if (pct !== shownNum) {
        shownNum = pct;
        drawNumber(pct);
      }
      if (o.ink !== inkStr) {
        inkStr = o.ink;
        inkRGB = parseColor(o.ink, pctx);
      }
      if (o.paper !== paperStr) {
        paperStr = o.paper;
        paperRGB = parseColor(o.paper, pctx);
      }

      // the cell halves at each exit step, down to one device pixel
      let c = Math.max(1, Math.round(Math.max(2, o.cell) * dpr));
      for (const s of STEPS) if (e > s) c = Math.max(1, Math.round(c / 2));

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uCell, c);
      gl.uniform1f(U.uP, shown);
      gl.uniform1f(U.uT, reduce ? 0 : (now - t0) / 1000);
      gl.uniform1f(U.uE, e);
      gl.uniform1f(U.uDir, o.direction === "down" ? 1 : o.direction === "radial" ? 2 : 0);
      gl.uniform1f(U.uMotion, reduce ? 0 : 1);
      gl.uniform1f(U.uNumOff, sp.x);
      gl.uniform3f(U.uInk, inkRGB[0], inkRGB[1], inkRGB[2]);
      gl.uniform3f(U.uPaper, paperRGB[0], paperRGB[1], paperRGB[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(tick);

    return dispose;
  }, []);

  return (
    <div className={className} style={{ position: "relative", ...style }} aria-busy={!done}>
      {children}
      {!done && (
        <div
          ref={overlay}
          className="dthp"
          data-fixed={fixed ? "" : undefined}
          data-dir={direction}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          style={{ "--dthp-ink": ink, "--dthp-bg": background ?? paper } as CSSProperties}
        >
          <style>{CSS}</style>
          <div ref={host} className="dthp-gl" aria-hidden="true" />
          <span className="dthp-cap" aria-hidden="true">
            <i />
            {label}
          </span>
          <span className="dthp-fb" aria-hidden="true">
            0
          </span>
          <span className="dthp-sr">{label}</span>
        </div>
      )}
    </div>
  );
}
