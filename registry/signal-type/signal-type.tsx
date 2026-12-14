"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type ElementType,
  type Ref,
} from "react";

/**
 * SignalType: a headline that is decoded out of an ordered-dither field.
 * The text is painted into a texture at device resolution; a WebGL2 shader renders
 * the whole box as a Bayer 8x8 dither of a per-pixel "signal" (drifting noise mixed
 * with text coverage). As the signal locks in, cells shrink from chunky blocks to the
 * native pixel, a scan band sweeps down, and each letter locks on its own beat with a
 * flash and a sliced tear. Locked text is the real anti-aliased glyph, ringed by a
 * faint breathing dither grain. The pointer scrambles the signal locally, a press
 * sends a de-sync ripple. Two tones only: ink and background (+ accent in the flash).
 */
export type SignalTypeHandle = {
  /** decode again from the first line */
  play: () => void;
};

export type SignalTypeProps = {
  /** the headline, or several lines to cycle through (one decoded at a time) */
  text: string | string[];
  /** element to render (gets the real text for screen readers) */
  as?: ElementType;
  /** CSS font-family (CSS variables work, they are resolved before painting) */
  fontFamily?: string;
  fontWeight?: number;
  /** letter spacing in em */
  tracking?: number;
  /** scale each line to fill the box; when false the CSS font-size of the element is used */
  fit?: boolean;
  /** ink colour (hex) */
  ink?: string;
  /** background colour (hex), the component paints its whole box */
  background?: string;
  /** colour of the lock flash only (hex) */
  accent?: string;
  /** length of one decode, ms */
  duration?: number;
  /** largest dither cell in CSS px (snapped to a power of two) */
  cell?: number;
  /** how long a decoded line holds before dissolving, ms (only when looping) */
  hold?: number;
  /** keep cycling: decode, hold, dissolve, next line */
  loop?: boolean;
  /** pointer scrambles the signal locally, press sends a ripple */
  interactive?: boolean;
  /** when to decode: on mount, when scrolled into view, or only via `ref.play()` / `playKey` */
  trigger?: "mount" | "in-view" | "manual";
  /** change this value to decode again */
  playKey?: string | number;
  /** imperative handle: `ref.current.play()` */
  ref?: Ref<SignalTypeHandle>;
  className?: string;
  style?: CSSProperties;
};

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uText;   // sharp coverage (alpha), mipmapped
uniform sampler2D uHalo;   // blurred coverage (alpha)
uniform sampler2D uCols;   // per pixel column: r = letter lock, g = lock flash
uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform float uTau;
uniform float uScan;
uniform float uBand;
uniform float uMaxLvl;
uniform float uFont;
uniform vec2 uTextY;
uniform vec3 uInk;
uniform vec3 uBg;
uniform vec3 uAccent;
uniform vec3 uPtr;
uniform float uPtrR;
uniform vec4 uRip[4];
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73));
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.07 + 13.7; a *= 0.5; }
  return s / 0.875;
}

// Bayer 8x8 built from three nested 2x2 matrices (low bits weigh most)
int b2(int x, int y) { return (((x ^ y) & 1) << 1) | (y & 1); }
float bayer(vec2 c) {
  ivec2 p = ivec2(c) & 7;
  int v = 16 * b2(p.x, p.y) + 4 * b2(p.x >> 1, p.y >> 1) + b2(p.x >> 2, p.y >> 2);
  return (float(v) + 0.5) / 64.0;
}

vec2 colAt(float x) {
  return texelFetch(uCols, ivec2(clamp(int(x), 0, int(uRes.x) - 1), 0), 0).rg;
}

// pointer zone + press ripples: how much the signal is knocked out of sync here
float desync(vec2 q) {
  vec2 d = (q - uPtr.xy) / uPtrR;
  float k = uPtr.z * exp(-dot(d, d) * 1.15);
  for (int i = 0; i < 4; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float x = (length(q - r.xy) - r.z) / (uPtrR * 0.42);
    k += r.w * exp(-x * x);
  }
  return clamp(k, 0.0, 1.0);
}

// local lock progress 0..1
float lockAt(vec2 q) {
  // a letter's lock reaches only a little above and below the line, not the whole column
  float oy = max(uTextY.x - q.y, q.y - uTextY.y);
  float L = colAt(q.x).r * (1.0 - smoothstep(0.0, uFont * 0.45, oy));
  float scanned = smoothstep(uScan + uBand, uScan - uBand, q.y);
  // scan alone resolves to a fine dither; only the letter lock (or the final settle) makes it solid
  float p = 0.12 * smoothstep(0.0, 0.35, uTau) + 0.5 * scanned + 0.38 * L + 0.4 * smoothstep(0.88, 1.0, uTau);
  return clamp(p, 0.0, 1.0) * (1.0 - 0.94 * desync(q));
}

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float t = uTime;

  // cell size per block: power-of-two grids nest, the level itself is dithered
  float B = exp2(uMaxLvl);
  vec2 blk = floor(fc / B);
  float pb = lockAt((blk + 0.5) * B);
  float lf = pow(1.0 - pb, 1.2) * uMaxLvl;
  float lvl = clamp(floor(lf + bayer(blk)), 0.0, uMaxLvl);
  float cs = exp2(lvl);
  vec2 cell = floor(fc / cs);
  vec2 cc = (cell + 0.5) * cs;

  float pc = lockAt(cc);
  vec2 uvc = cc / uRes;
  float cov = textureLod(uText, uvc, lvl).a;   // mip = coverage averaged over the cell
  float halo = textureLod(uHalo, uvc, 0.0).a;
  float cfl = colAt(cc.x).g;

  // carrier: drifting fbm + interference lines + per-cell static
  vec2 qn = cc / uDpr;
  float n = smoothstep(0.3, 0.8, fbm(qn * 0.0105 + vec2(t * 0.085, -t * 0.03)));
  n += 0.15 * sin(qn.y * 0.085 - t * 3.0);
  n += 0.36 * (hash(cell + floor(t * 12.0)) - 0.5);
  float fy = (cc.y - 0.5 * (uTextY.x + uTextY.y)) / (uRes.y * 0.32);
  n *= 0.6 * (0.42 + 0.58 * exp(-fy * fy));

  // the glyphs show through as chunky blocks early, then take over as the lock rises
  float tx = max(smoothstep(0.06, 0.7, pc), 0.3 * smoothstep(0.04, 0.4, uTau) * (1.0 - desync(cc)));
  float v = mix(n, cov * 1.04, tx);
  v += 0.6 * halo * cfl;
  float sb = (cc.y - uScan) / uBand;
  v += 0.5 * exp(-sb * sb * 2.5) * (0.55 + 0.45 * hash(cell + floor(t * 30.0)));
  float dith = step(bayer(cell), v);

  // native pixel: crisp AA text once locked, sliced sideways while the flash lasts
  float pp = lockAt(fc);
  float fl = colAt(fc.x).g;
  float sliceH = max(2.0, uFont * 0.07);
  float sl = floor(fc.y / sliceH);
  float dx = fl * uFont * 0.11 * (hash(vec2(sl, floor(t * 24.0))) - 0.5) * 2.0 * step(0.4, hash(vec2(sl, 7.3)));
  float covP = textureLod(uText, (fc + vec2(dx, 0.0)) / uRes, 0.0).a;
  float solid = smoothstep(0.84, 0.99, pp);

  // breathing halo grain around the locked glyphs
  float gcs = 2.0 * max(1.0, floor(uDpr + 0.5));
  vec2 gc = floor(fc / gcs);
  float hp = textureLod(uHalo, (gc + 0.5) * gcs / uRes, 0.0).a;
  float breath = 0.07 + 0.19 * vnoise(gc * gcs / uDpr * 0.008 + vec2(t * 0.17, -t * 0.1));
  float grain = step(bayer(gc), hp * hp * breath) * (1.0 - covP);

  float ink = mix(dith, covP, solid);
  ink = max(ink, grain * solid);
  // the flash fades back to ink through the dither too: two tones at every moment
  vec3 inkC = bayer(gc + 3.0) < max(fl, cfl) * 1.3 ? uAccent : uInk;
  outColor = vec4(mix(uBg, inkC, ink), 1.0);
}`;

function rgb(hex: string | undefined, fb: [number, number, number]): [number, number, number] {
  if (!hex) return fb;
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return h.length < 6 || Number.isNaN(n) ? fb : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const rand = (a: number) => {
  const s = Math.sin(a * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const SR: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

type Letter = { x0: number; x1: number; k: number };

export function SignalType({
  text,
  as: Tag = "h2",
  fontFamily = "inherit",
  fontWeight = 800,
  tracking = -0.02,
  fit = true,
  ink = "#ecebe8",
  background = "#111113",
  accent = "#1539ff",
  duration = 2400,
  cell = 16,
  hold = 2500,
  loop = false,
  interactive = true,
  trigger = "mount",
  playKey,
  ref,
  className,
  style,
}: SignalTypeProps) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const srRef = useRef<HTMLSpanElement>(null);
  const lines = (Array.isArray(text) ? text : [text]).map((l) => String(l ?? "")).filter((l) => l.trim());
  if (!lines.length) lines.push(" ");
  const linesKey = lines.join("\u0000");

  // live props for the render loop (read every frame, so most props need no restart)
  const live = useRef({ lines, fontFamily, fontWeight, tracking, fit, ink, background, accent, duration, cell, hold, loop, interactive, trigger });
  useEffect(() => {
    live.current = { lines, fontFamily, fontWeight, tracking, fit, ink, background, accent, duration, cell, hold, loop, interactive, trigger };
  });

  const api = useRef<{ play: () => void; relayout: () => void } | null>(null);
  useImperativeHandle(ref, () => ({ play: () => api.current?.play() }), []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // a fresh canvas per setup: a context lost on cleanup can never be handed back (StrictMode remounts)
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    canvas.style.fontFamily = live.current.fontFamily;
    root.prepend(canvas);
    canvasRef.current = canvas;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false });

    // no WebGL2: show the real text instead
    const sr = srRef.current;
    const fallback = () => {
      if (!sr) return;
      sr.style.cssText = `position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(28px,12vw,120px);font-weight:${live.current.fontWeight};color:${live.current.ink};background:${live.current.background};`;
      sr.textContent = live.current.lines[0];
    };
    if (!gl) {
      fallback();
      return () => canvas.remove();
    }

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      fallback();
      return () => canvas.remove();
    }
    gl.useProgram(prog);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = {
      res: U("uRes"), dpr: U("uDpr"), time: U("uTime"), tau: U("uTau"), scan: U("uScan"), band: U("uBand"),
      lvl: U("uMaxLvl"), font: U("uFont"), textY: U("uTextY"), ink: U("uInk"), bg: U("uBg"), accent: U("uAccent"),
      ptr: U("uPtr"), ptrR: U("uPtrR"), rip: U("uRip"),
    };

    const mkTex = (unit: number, name: string, filter: number) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(U(name), unit);
      return t;
    };
    const texText = mkTex(0, "uText", gl.LINEAR_MIPMAP_LINEAR);
    const texHalo = mkTex(1, "uHalo", gl.LINEAR);
    const texCols = mkTex(2, "uCols", gl.NEAREST);

    const textCv = document.createElement("canvas");
    const haloCv = document.createElement("canvas");
    let W = 1;
    let H = 1;
    let dpr = 1;
    let fontPx = 64;
    let textTop = 0;
    let textBot = 1;
    const fontAsked = new Set<string>();
    let letters: Letter[] = [];
    let colLetter = new Int16Array(1);
    let cols = new Uint8Array(4);
    let lockL = new Float32Array(0);
    let flashAt = new Float64Array(0);
    let idx = 0;

    // paint the current line into the coverage + halo textures and map columns to letters
    const layout = () => {
      const P = live.current;
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(root.clientWidth * dpr));
      H = Math.max(1, Math.round(root.clientHeight * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const line = P.lines[idx % P.lines.length] ?? "";
      const family = getComputedStyle(canvas).fontFamily || "sans-serif";
      textCv.width = W;
      textCv.height = H;
      const c = textCv.getContext("2d")!;
      const spacingOk = "letterSpacing" in c;
      const setFont = (ctx: CanvasRenderingContext2D, px: number) => {
        ctx.font = `${P.fontWeight} ${px}px ${family}`;
        if (spacingOk) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${P.tracking * px}px`;
      };
      if (P.fit) {
        setFont(c, 100);
        const m = c.measureText(line);
        const w = Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
        const h = Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
        fontPx = Math.min((W * 0.86 * 100) / w, (H * 0.62 * 100) / h);
      } else {
        fontPx = (parseFloat(getComputedStyle(root).fontSize) || 64) * dpr;
      }
      setFont(c, fontPx);
      // canvas text does not pull a web font in by itself: ask for it, repaint when it lands
      const want = `${P.fontWeight} 100px ${family}`;
      if (!fontAsked.has(want) && document.fonts && !document.fonts.check(want)) {
        fontAsked.add(want);
        document.fonts.load(want).then(relayout, () => {});
      }
      const m = c.measureText(line);
      const x = W / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
      const base = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      textTop = base - m.actualBoundingBoxAscent;
      textBot = base + m.actualBoundingBoxDescent;
      c.clearRect(0, 0, W, H);
      c.fillStyle = "#fff";
      c.textBaseline = "alphabetic";
      c.fillText(line, x, base);

      // letter spans from prefix advances (kerning included)
      const chars = Array.from(line);
      const sp = spacingOk ? P.tracking * fontPx : 0;
      letters = [];
      let prefix = "";
      for (const ch of chars) {
        const a = c.measureText(prefix).width;
        prefix += ch;
        if (!ch.trim()) continue;
        const w = c.measureText(ch).width - sp;
        letters.push({ x0: x + a, x1: x + a + w, k: 0 });
      }
      const n = Math.max(1, letters.length);
      // lock order: left to right, shuffled a little, different per line
      letters.forEach((l, i) => {
        l.k = Math.min(1, Math.max(0, (n > 1 ? i / (n - 1) : 0.5) * 0.72 + rand(i * 7.31 + idx * 3.7) * 0.28));
      });
      if (!letters.length) letters.push({ x0: 0, x1: W, k: 0 });
      colLetter = new Int16Array(W);
      for (let px = 0; px < W; px++) {
        let best = 0;
        let bd = Infinity;
        for (let i = 0; i < letters.length; i++) {
          const L = letters[i];
          const d = px < L.x0 ? L.x0 - px : px > L.x1 ? px - L.x1 : 0;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        colLetter[px] = best;
      }
      cols = new Uint8Array(W * 4);
      lockL = new Float32Array(letters.length);
      flashAt = new Float64Array(letters.length).fill(-1e9);

      // halo at quarter size, blurred with a canvas shadow; linear upsampling smooths it further
      const s = 0.25;
      haloCv.width = Math.max(1, Math.ceil(W * s));
      haloCv.height = Math.max(1, Math.ceil(H * s));
      const h = haloCv.getContext("2d")!;
      setFont(h, fontPx * s);
      const off = haloCv.width + 40;
      h.clearRect(0, 0, haloCv.width, haloCv.height);
      h.fillStyle = "#fff";
      h.shadowColor = "#fff";
      h.shadowBlur = fontPx * s * 0.22;
      h.shadowOffsetX = off;
      h.textBaseline = "alphabetic";
      h.fillText(line, x * s - off, base * s);

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texText);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCv);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texHalo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, haloCv);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texCols);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, cols);
      gl.viewport(0, 0, W, H);
    };

    // timeline: wait -> decode -> hold -> (loop) dissolve -> next line -> decode
    let phase: "wait" | "decode" | "hold" | "dissolve" = "wait";
    let tau = 0;
    let holdAt = 0;
    const t0 = performance.now();
    let last = t0;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, inside: false, h: 0, v: 0, seen: false };
    const ripples: { x: number; y: number; t: number }[] = [];
    const ripArr = new Float32Array(16);

    const draw = (now: number) => {
      const P = live.current;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const D = Math.max(300, P.duration) / 1000;

      if (reduce) {
        tau = 1;
      } else if (phase === "decode") {
        tau = Math.min(1, tau + dt / D);
        if (tau >= 1) {
          phase = "hold";
          holdAt = now;
        }
      } else if (phase === "hold") {
        if (P.loop && now - holdAt > Math.max(0, P.hold) + 350) phase = "dissolve";
      } else if (phase === "dissolve") {
        tau = Math.max(0, tau - dt / (D * 0.5));
        if (tau <= 0) {
          idx = (idx + 1) % P.lines.length;
          layout();
          phase = "decode";
        }
      }

      // per-letter lock + flash on the rising edge only
      const flash = new Float32Array(letters.length);
      for (let i = 0; i < letters.length; i++) {
        const s = 0.2 + 0.56 * letters[i].k;
        const L = reduce ? 1 : smooth((tau - s) / 0.17);
        if (!reduce && phase === "decode" && L >= 0.999 && lockL[i] < 0.999) flashAt[i] = now;
        lockL[i] = L;
        const age = (now - flashAt[i]) / 1000;
        flash[i] = age < 0.7 ? Math.exp(-age / 0.11) : 0;
      }
      for (let px = 0; px < W; px++) {
        const li = colLetter[px];
        cols[px * 4] = (lockL[li] * 255) | 0;
        cols[px * 4 + 1] = (flash[li] * 255) | 0;
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texCols);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, cols);

      // pointer: smoothed position, spring on the scramble amount
      const target = P.interactive && ptr.inside && !reduce ? 1 : 0;
      const a = 140 * (target - ptr.h) - 15 * ptr.v;
      ptr.v += a * dt;
      ptr.h = Math.min(1.15, Math.max(0, ptr.h + ptr.v * dt));
      const kf = 1 - Math.exp(-dt * 12);
      ptr.x += (ptr.tx - ptr.x) * kf;
      ptr.y += (ptr.ty - ptr.y) * kf;

      const speed = Math.max(W, H) * 0.85;
      while (ripples.length && (now - ripples[0].t) / 1000 > 1.6) ripples.shift();
      ripArr.fill(0);
      ripples.slice(-4).forEach((r, i) => {
        const age = (now - r.t) / 1000;
        ripArr.set([r.x, r.y, age * speed, 0.95 * Math.exp(-age * 2.2)], i * 4);
      });

      const sc = inOut(Math.min(1, tau / 0.7));
      const band = H * 0.07;
      gl.uniform2f(u.res, W, H);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.time, reduce ? 0 : (now - t0) / 1000);
      gl.uniform1f(u.tau, tau);
      gl.uniform1f(u.scan, -2 * band + sc * (H + 4 * band));
      gl.uniform1f(u.band, band);
      gl.uniform1f(u.lvl, Math.max(0, Math.min(6, Math.round(Math.log2(Math.max(1, P.cell * dpr))))));
      gl.uniform1f(u.font, fontPx);
      gl.uniform2f(u.textY, textTop, textBot);
      gl.uniform3fv(u.ink, rgb(P.ink, [0.93, 0.93, 0.91]));
      gl.uniform3fv(u.bg, rgb(P.background, [0.07, 0.07, 0.075]));
      gl.uniform3fv(u.accent, rgb(P.accent, [0.08, 0.13, 1]));
      gl.uniform3f(u.ptr, ptr.x, ptr.y, ptr.h);
      gl.uniform1f(u.ptrR, Math.min(240 * dpr, Math.max(60 * dpr, Math.min(W, H) * 0.27)));
      gl.uniform4fv(u.rip, ripArr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let raf = 0;
    let running = false;
    let visible = false;
    const loopFn = (now: number) => {
      draw(now);
      raf = requestAnimationFrame(loopFn);
    };
    const start = () => {
      if (running || reduce || lost) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loopFn);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };
    const redraw = () => {
      if (lost) return;
      if (!running) draw(performance.now());
    };

    const play = () => {
      if (idx !== 0) {
        idx = 0;
        layout();
      }
      tau = 0;
      flashAt.fill(-1e9);
      lockL.fill(0);
      phase = "decode";
      redraw();
    };
    let disposed = false;
    const relayout = () => {
      if (disposed || lost) return;
      idx = idx % Math.max(1, live.current.lines.length);
      layout();
      redraw();
    };
    api.current = { play, relayout };

    let lost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      stop();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    layout();
    if (reduce || live.current.trigger === "mount") play();
    redraw();
    document.fonts?.ready.then(relayout);
    document.fonts?.addEventListener?.("loadingdone", relayout);

    let firstSeen = false;
    const io = new IntersectionObserver(
      ([en]) => {
        visible = en.isIntersecting;
        if (visible) {
          if (!firstSeen && live.current.trigger === "in-view") play();
          firstSeen = true;
          start();
        } else stop();
      },
      { threshold: 0.15 },
    );
    io.observe(root);
    const ro = new ResizeObserver(relayout);
    ro.observe(root);

    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr] as const;
    };
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e);
      ptr.tx = x;
      ptr.ty = y;
      if (!ptr.seen || !ptr.inside) {
        // enter: jump to the cursor, the spring only animates the strength
        ptr.x = x;
        ptr.y = y;
      }
      ptr.seen = true;
      ptr.inside = true;
    };
    const onLeave = () => {
      ptr.inside = false;
    };
    const onDown = (e: PointerEvent) => {
      if (!live.current.interactive) return;
      const [x, y] = local(e);
      ripples.push({ x, y, t: performance.now() });
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerenter", onMove);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);

    return () => {
      disposed = true;
      api.current = null;
      stop();
      io.disconnect();
      ro.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", relayout);
      canvas.removeEventListener("webglcontextlost", onLost);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerenter", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerdown", onDown);
      gl.deleteTexture(texText);
      gl.deleteTexture(texHalo);
      gl.deleteTexture(texCols);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      canvasRef.current = null;
    };
    // GL setup once; everything else is read live or handled by the effects below
  }, []);

  // new text or font: repaint, and decode the new text from the start
  const lastText = useRef<string | null>(null);
  useEffect(() => {
    const changed = lastText.current !== null && lastText.current !== linesKey;
    lastText.current = linesKey;
    if (changed) api.current?.play();
  }, [linesKey]);
  useEffect(() => {
    if (canvasRef.current) canvasRef.current.style.fontFamily = fontFamily;
    api.current?.relayout();
  }, [linesKey, fontFamily, fontWeight, tracking, fit]);

  // a new playKey decodes again, whatever the trigger
  const lastKey = useRef(playKey);
  useEffect(() => {
    if (lastKey.current === playKey) return;
    lastKey.current = playKey;
    api.current?.play();
  }, [playKey]);

  return (
    <Tag
      ref={rootRef}
      className={className}
      style={{
        position: "relative",
        display: "block",
        width: "100%",
        height: "100%",
        margin: 0,
        overflow: "hidden",
        background,
        ...style,
      }}
    >
      <span ref={srRef} style={SR}>
        {lines.join(" ")}
      </span>
    </Tag>
  );
}
