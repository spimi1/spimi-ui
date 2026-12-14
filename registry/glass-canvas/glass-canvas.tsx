"use client";

import { useEffect, useRef, type CSSProperties } from "react";

/**
 * GlassCanvas: an endless, staggered grid of image cards you pan in any direction, seen through a
 * thick liquid-glass lens that follows the pointer. Everything is one fullscreen WebGL2 fragment
 * shader: the grid is computed per pixel from the pan offset (so it costs the same with ten cards
 * or ten thousand), the lens is a signed distance field turned into a height field, and the grid
 * under it is refracted per colour channel.
 */
export type GlassCanvasProps = {
  /** Image URLs (need CORS headers on another origin). They repeat across the endless grid; up to 64 are used. */
  images: string[];
  /** Roughly how many cards fit across the box. */
  columns?: number;
  /** Space between cards in px (kept below 8% of a card in small boxes). */
  gap?: number;
  /** Card corner radius in px (kept below 8% of a card in small boxes). */
  cardRadius?: number;
  /** Card width / height. Images are cover-fitted, whatever their own aspect. */
  cardAspect?: number;
  /** Show the glass lens. */
  lens?: boolean;
  /** Lens diameter as a share of the box's shorter side. */
  lensSize?: number;
  /** Magnification in the middle of the lens. */
  magnify?: number;
  /** How strongly the bevel pulls in what lies beyond the rim, 0–1.5. */
  refraction?: number;
  /** Colour split between the red, green and blue refraction, 0–0.5. */
  dispersion?: number;
  /** Glass tint (any CSS colour); white is clear glass. */
  tint?: string;
  /** Velocity distortion: how much the canvas bulges and the cards shrink while it moves fast, 0–2. */
  bulge?: number;
  /** Background between the cards (any CSS colour). */
  background?: string;
  /** Card surface shown until its image has loaded (any CSS colour). */
  cardColor?: string;
  /** Slow autonomous pan when nobody interacts. Off for reduced motion. */
  drift?: boolean;
  /** Called with the image index when a card is clicked (not dragged), or Enter is pressed (the centre card). */
  onSelect?: (index: number) => void;
  /** Accessible label of the region. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

const MAX_IMAGES = 64;

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uAtlas;
uniform vec2 uRes;        // css px
uniform float uDpr;
uniform vec2 uPan;        // world offset in px, wrapped to one period of the pattern
uniform vec2 uCard;       // card size, px
uniform float uGap;
uniform float uRadius;
uniform float uCount;
uniform float uStepX;     // image index step from one column to the next
uniform float uAtlasAspect;
uniform vec4 uRect[${MAX_IMAGES}];  // image rect in the atlas (uv)
uniform vec4 uFade[${MAX_IMAGES / 4}];  // load fade per image, packed by four
uniform vec3 uBg;         // linear
uniform vec3 uCardBg;     // linear
uniform vec2 uFlowDir;    // direction the content travels on screen
uniform float uBulge;     // velocity distortion, 0..~1
uniform float uShrink;
uniform float uLens;      // lens presence 0..1
uniform vec2 uHead;
uniform vec2 uTail;
uniform float uR;
uniform float uTailR;
uniform vec2 uDir;        // stretch axis
uniform float uStretch;
uniform float uMag;
uniform float uRefr;
uniform float uDisp;
uniform vec3 uTint;       // linear
uniform vec4 uRipple;     // origin xy, age s, strength
out vec4 fragColor;

float hash1(float i) { return fract(i * 0.618034); }

float sdRoundBox(vec2 p, vec2 h, float r) {
  vec2 d = abs(p) - h + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// the glass blob: an upright squircle stretched along its velocity, melted into a lagging droplet tail
float sdLens(vec2 p) {
  vec2 d = p - uHead;
  vec2 l = vec2(dot(d, uDir), dot(d, vec2(-uDir.y, uDir.x)));
  vec2 sc = vec2(1.0 + uStretch, inversesqrt(1.0 + uStretch));
  l /= sc;
  // back to screen axes, so the squircle at rest stays upright whatever the last direction was
  vec2 a = abs(l.x * uDir + l.y * vec2(-uDir.y, uDir.x)) / uR;
  float n = 2.6;
  float se = pow(pow(a.x, n) + pow(a.y, n), 1.0 / n);
  float dh = (se - 1.0) * uR * min(sc.x, sc.y);
  float dt = length(p - uTail) - uTailR;
  return smin(dh, dt, uR * 0.6);
}

// the card grid as seen at screen point p; zoom = local magnification (texture LOD and edge AA)
vec3 grid(vec2 p, float zoom) {
  // velocity bulge: the middle of the sheet swells and leads in the travel direction
  vec2 c = 0.5 * uRes;
  float m = min(uRes.x, uRes.y);
  vec2 q = (p - c) / m;
  float f = exp(-dot(q, q) * 2.2);
  float sq = 1.0 - uBulge * 0.16 * f;
  q = q * sq - uFlowDir * uBulge * 0.05 * f;
  p = c + q * m;
  zoom /= sq;

  vec2 w = p + uPan;
  vec2 pitch = uCard + uGap;
  float i = floor(w.x / pitch.x);
  float im = mod(i, 2.0 * uCount);
  // staggered columns: alternate half-card shift plus a little irregularity
  float wy = w.y + (mod(im, 2.0) * 0.5 + 0.22 * hash1(im)) * pitch.y;
  float j = floor(wy / pitch.y);
  vec2 l = vec2(w.x - i * pitch.x, wy - j * pitch.y) - 0.5 * pitch;
  float s = 1.0 - uShrink;
  l /= s;
  float sd = sdRoundBox(l, 0.5 * uCard, uRadius);
  float pxs = s * uDpr * zoom; // device px per local px
  float a = clamp(0.5 - sd * pxs, 0.0, 1.0);
  // a short contact shadow, tight enough to die out before the middle of the gap
  float sds = sdRoundBox(l - vec2(0.0, 0.18 * uGap), 0.5 * uCard, uRadius);
  vec3 bg = uBg * (1.0 - 0.13 * (1.0 - smoothstep(-0.1 * uGap, 0.38 * uGap, sds)));
  if (a <= 0.0) return bg;
  int k = int(mod(i * uStepX + j, uCount) + 0.5);
  float fd = uFade[k >> 2][k & 3];
  vec3 col = uCardBg;
  if (fd > 0.0) {
    vec4 rc = uRect[k];
    float ca = uCard.x / uCard.y;
    float ia = rc.z / rc.w * uAtlasAspect;
    vec2 cs = ia > ca ? vec2(ca / ia, 1.0) : vec2(1.0, ia / ca);
    vec2 uv = clamp(0.5 + (l / uCard) * cs, 0.0, 1.0);
    // explicit gradients: no mip seams where neighbouring pixels land in different cards
    vec2 g = rc.zw * cs / (uCard * pxs);
    vec3 t = textureGrad(uAtlas, rc.xy + uv * rc.zw, vec2(g.x, 0.0), vec2(0.0, g.y)).rgb;
    col = mix(uCardBg, t, fd);
  }
  // hairline rim so cards whose image matches the background still read as objects
  float rim = 1.0 - smoothstep(0.0, 1.2 / pxs, -sd);
  col *= 1.0 - 0.12 * rim;
  return mix(bg, col, a);
}

// light on the surface under the glass: a soft shadow with a focused caustic inside it
float lightAt(vec2 p) {
  if (uLens <= 0.001) return 1.0;
  vec2 off = vec2(0.1, 0.26) * uR;
  float d = sdLens(p - off);
  if (d > uR) return 1.0;
  float sh = 1.0 - smoothstep(-0.45 * uR, 0.6 * uR, d);
  float x = (d + 0.32 * uR) / (0.2 * uR);
  float caus = exp(-x * x) * smoothstep(0.2 * uR, -0.2 * uR, d);
  return 1.0 - 0.34 * sh * uLens + 0.12 * caus * uLens;
}

float bevelH(vec2 p, float bw) {
  float t = 1.0 - clamp(-sdLens(p) / bw, 0.0, 1.0);
  return 1.0 - t * t * t;
}

vec3 surf(vec2 p, float zoom) { return grid(p, zoom) * lightAt(p); }

vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;

  // liquid ripple from a press: a travelling ring that pushes the sheet radially
  vec2 rp = vec2(0.0);
  float rl = 0.0;
  if (uRipple.w > 0.001) {
    vec2 q = p - uRipple.xy;
    float dist = length(q);
    float lam = max(uR * 0.5, 16.0);
    float front = uRipple.z * (0.75 * min(uRes.x, uRes.y) + 160.0);
    float x = (dist - front) / lam;
    float env = exp(-x * x * 1.2) * uRipple.w * smoothstep(0.0, lam, dist);
    rp = (q / max(dist, 1e-3)) * sin(x * 6.2831) * env * lam * 0.16;
    rl = cos(x * 6.2831) * env;
  }

  vec3 col;
  float d = uLens > 0.001 ? sdLens(p) : 1e5;
  float cov = clamp(0.5 - d * uDpr, 0.0, 1.0);
  vec3 outside = vec3(0.0);
  if (cov < 1.0) {
    outside = surf(p + rp, 1.0);
    // a faint contact line hugging the glass
    outside *= 1.0 - 0.1 * uLens * exp(-max(d, 0.0) * 0.6);
  }
  vec3 inside = vec3(0.0);
  if (cov > 0.0) {
    float s = -d;
    float bw = uR * 0.42;
    float edge = 1.0 - clamp(s / bw, 0.0, 1.0);
    // height field: a plateau with a cubic bevel; its gradient (taken over a few px, so the
    // ridge where the droplet's neck folds stays smooth) bends rays and tilts the normal
    float e = clamp(uR * 0.03, 1.0, 6.0);
    vec2 gh = vec2(
      bevelH(p + vec2(e, 0.0), bw) - bevelH(p - vec2(e, 0.0), bw),
      bevelH(p + vec2(0.0, e), bw) - bevelH(p - vec2(0.0, e), bw)) * (bw / (2.0 * e));
    vec2 out2 = -gh / 3.0; // outward, 1 at the rim of a circle
    vec2 rel = p - uHead;
    float A = uRefr * uR * 0.5;
    vec3 g;
    // per channel: the middle magnifies, the bevel pulls in what lies beyond the rim
    for (int ch = 0; ch < 3; ch++) {
      float kd = 1.0 + (float(ch) - 1.0) * uDisp;
      float mg = 1.0 + (uMag - 1.0) * kd;
      vec2 src = uHead + rel / mg + out2 * A * kd + rp * 0.4;
      // seen through the glass, the sheet is lit by the lens itself: keep only a trace of its shadow
      g[ch] = (grid(src, mg + 2.0 * A * kd * edge / bw) * mix(1.0, lightAt(src), 0.25))[ch];
    }
    g = g * mix(vec3(1.0), uTint, 0.6);

    // shading from the bevel's height field
    vec3 N = normalize(vec3(out2 * 2.4, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H1 = normalize(normalize(vec3(-0.5, -0.8, 0.9)) + V);
    vec3 H2 = normalize(normalize(vec3(0.55, 0.75, 0.8)) + V);
    float spec = pow(max(dot(N, H1), 0.0), 70.0) * 1.3;
    float spec2 = pow(max(dot(N, H2), 0.0), 26.0) * 0.28;
    float fres = pow(1.0 - N.z, 1.6);
    // dark band where the bevel bends light away, just inside the rim
    g *= 1.0 - 0.14 * smoothstep(0.45, 0.85, edge) * (1.0 - smoothstep(0.9, 1.0, edge));
    float line = 1.0 - smoothstep(0.0, 1.4, s); // crisp lit rim
    g = mix(g, vec3(1.0), clamp(fres * 0.16 + spec + spec2 + line * 0.55, 0.0, 1.0));
    // a soft sheen on the top surface
    vec2 sp = (p - uHead - vec2(-0.3, -0.38) * uR) / (uR * vec2(0.5, 0.28));
    g += 0.045 * exp(-dot(sp, sp)) * (1.0 - edge);
    inside = g;
  }
  col = mix(outside, inside, cov * smoothstep(0.0, 0.15, uLens));
  col *= 1.0 + rl * 0.06;
  vec3 o = toSRGB(col);
  // dither against banding in the soft shadow
  o += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  fragColor = vec4(o, 1.0);
}`;

type Live = Required<Omit<GlassCanvasProps, "images" | "onSelect" | "label" | "className" | "style">> & {
  onSelect?: (index: number) => void;
};

const fract = (x: number) => x - Math.floor(x);
const mod = (a: number, b: number) => a - b * Math.floor(a / b);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function GlassCanvas({
  images,
  columns = 3.6,
  gap = 16,
  cardRadius = 14,
  cardAspect = 16 / 11,
  lens = true,
  lensSize = 0.4,
  magnify = 1.32,
  refraction = 1,
  dispersion = 0.18,
  tint = "#ffffff",
  bulge = 1,
  background = "#d9d9d9",
  cardColor = "#cacacc",
  drift = true,
  onSelect,
  label,
  className,
  style,
}: GlassCanvasProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<Live>({
    columns, gap, cardRadius, cardAspect, lens, lensSize, magnify, refraction, dispersion, tint, bulge, background, cardColor, drift, onSelect,
  });
  const kick = useRef(() => {});
  useEffect(() => {
    live.current = {
      columns, gap, cardRadius, cardAspect, lens, lensSize, magnify, refraction, dispersion, tint, bulge, background, cardColor, drift, onSelect,
    };
    kick.current();
  });
  const key = images.slice(0, MAX_IMAGES).join("\n");

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const urls = key ? key.split("\n") : [];
    const cv = document.createElement("canvas");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = cv.getContext("webgl2", { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "high-performance" });
    if (!gl || !urls.length) return;
    host.appendChild(cv);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(`[glass-canvas] ${gl.getShaderInfoLog(o)}`);
      return o;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`[glass-canvas] ${gl.getProgramInfoLog(prog)}`);
    gl.useProgram(prog);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const U = (name: string) => gl.getUniformLocation(prog, name);
    const u = {
      res: U("uRes"), dpr: U("uDpr"), pan: U("uPan"), card: U("uCard"), gap: U("uGap"), radius: U("uRadius"),
      count: U("uCount"), stepX: U("uStepX"), atlasAspect: U("uAtlasAspect"), rect: U("uRect"), fade: U("uFade"),
      bg: U("uBg"), cardBg: U("uCardBg"), flowDir: U("uFlowDir"), bulge: U("uBulge"), shrink: U("uShrink"),
      lens: U("uLens"), head: U("uHead"), tail: U("uTail"), r: U("uR"), tailR: U("uTailR"), dir: U("uDir"),
      stretch: U("uStretch"), mag: U("uMag"), refr: U("uRefr"), disp: U("uDisp"), tint: U("uTint"), ripple: U("uRipple"),
    };
    gl.uniform1i(U("uAtlas"), 0);

    // let the browser parse any CSS colour, then go to linear light
    const parser = document.createElement("canvas").getContext("2d")!;
    const colourCache = new Map<string, [number, number, number]>();
    const linear = (css: string): [number, number, number] => {
      const hit = colourCache.get(css);
      if (hit) return hit;
      parser.fillStyle = "#000";
      parser.fillStyle = css;
      parser.fillRect(0, 0, 1, 1);
      const px = parser.getImageData(0, 0, 1, 1).data;
      const lin = (v: number) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      const out: [number, number, number] = [lin(px[0]), lin(px[1]), lin(px[2])];
      colourCache.set(css, out);
      return out;
    };

    // atlas: every image contain-fitted into one cell; the shader cover-fits it to the card
    const n = urls.length;
    const acols = Math.ceil(Math.sqrt(n));
    const arows = Math.ceil(n / acols);
    const maxTex = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const cellA = clamp(live.current.cardAspect, 0.4, 2.5);
    let cw = Math.min(640, Math.floor(maxTex / acols));
    let chh = Math.round(cw / cellA);
    if (chh * arows > maxTex) {
      chh = Math.floor(maxTex / arows);
      cw = Math.round(chh * cellA);
    }
    const PAD = 4;
    const atlas = document.createElement("canvas");
    atlas.width = acols * cw;
    atlas.height = arows * chh;
    const actx = atlas.getContext("2d")!;
    const rects = new Float32Array(MAX_IMAGES * 4);
    const fades = new Float32Array(MAX_IMAGES);
    const ready = new Uint8Array(MAX_IMAGES); // 1 = drawn, 2 = drawn and uploaded
    for (let k = 0; k < n; k++) {
      // until loaded: a full cell (any non-zero rect keeps the shader's maths finite)
      rects.set([((k % acols) * cw + PAD) / atlas.width, (Math.floor(k / acols) * chh + PAD) / atlas.height, (cw - 2 * PAD) / atlas.width, (chh - 2 * PAD) / atlas.height], k * 4);
    }
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
    gl.generateMipmap(gl.TEXTURE_2D);
    let atlasDirty = false;
    let lastUpload = -1e9;
    const upload = (now: number) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (let k = 0; k < n; k++) if (ready[k] === 1) ready[k] = 2;
      atlasDirty = false;
      lastUpload = now;
    };
    const imgs = urls.map((src, k) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        if (!iw || !ih) return;
        const x0 = (k % acols) * cw;
        const y0 = Math.floor(k / acols) * chh;
        const bw = cw - 2 * PAD;
        const bh = chh - 2 * PAD;
        const s = Math.min(bw / iw, bh / ih);
        const dw = iw * s;
        const dh = ih * s;
        const dx = x0 + PAD + (bw - dw) / 2;
        const dy = y0 + PAD + (bh - dh) / 2;
        // edge-extend into the padding so mip levels don't bleed the neighbour in
        actx.drawImage(img, dx - PAD, dy - PAD, dw + 2 * PAD, dh + 2 * PAD);
        actx.drawImage(img, dx, dy, dw, dh);
        rects.set([dx / atlas.width, dy / atlas.height, dw / atlas.width, dh / atlas.height], k * 4);
        ready[k] = 1;
        atlasDirty = true;
        wake();
      };
      img.src = src;
      return img;
    });

    let W = 1;
    let H = 1;
    let dpr = 1;
    const resize = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
    };
    resize();

    const layout = () => {
      const o = live.current;
      const pitchX = W / clamp(o.columns || 3.6, 1, 14);
      const g = clamp(o.gap, 0, pitchX * 0.08);
      const cardW = pitchX - g;
      const cardH = cardW / clamp(o.cardAspect || 1, 0.3, 3);
      return { pitchX, pitchY: cardH + g, g, cardW, cardH, radius: clamp(o.cardRadius, 0, Math.min(cardW, cardH) * 0.08 + 2) };
    };
    const stepX = n >= 5 ? Math.max(2, Math.round(n * 0.382)) : 1;

    const pan = { x: 0, y: 0 };
    const vel = { x: 0, y: 0 }; // momentum after a throw / key step, px/s
    const wheelV = { x: 0, y: 0 };
    const FRICTION = 3.2;
    let driftAmt = 0;
    let lastInput = -1e9;
    let held: { id: number; x: number; y: number; t: number; vx: number; vy: number; moved: number; lastMove: number } | null = null;
    // visual velocity response: an underdamped spring so the bulge overshoots a hair and settles
    let flow = 0;
    let flowV = 0;
    const flowDir = { x: 1, y: 0 };
    const pointer = { x: 0, y: 0, inside: false, at: -1e9, touchUp: -1e9 };
    const head = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
    const tail = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
    let stretch = 0;
    let stretchV = 0;
    const dir = { x: 1, y: 0 };
    let presence = live.current.lens ? 1 : 0;
    let presenceV = 0;
    let press = 0; // extra magnification, kicked by a press
    let pressV = 0;
    let scale = 1; // radius wobble
    let scaleV = 0;
    let ripple = { x: 0, y: 0, t0: -1e9 };
    let clock = 0;
    let wandering = false; // lens on its Lissajous loop

    const cardAt = (sx: number, sy: number) => {
      const L = layout();
      const wx = sx + pan.x;
      const wy0 = sy + pan.y;
      const i = Math.floor(wx / L.pitchX);
      const im = mod(i, 2 * n);
      const wy = wy0 + ((im % 2) * 0.5 + 0.22 * fract(im * 0.618034)) * L.pitchY;
      const j = Math.floor(wy / L.pitchY);
      const lx = wx - i * L.pitchX - L.pitchX / 2;
      const ly = wy - j * L.pitchY - L.pitchY / 2;
      if (Math.abs(lx) > L.cardW / 2 || Math.abs(ly) > L.cardH / 2) return -1;
      return mod(i * stepX + j, n);
    };

    const local = (e: { clientX: number; clientY: number }) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
      const p = local(e);
      const now = performance.now();
      held = { id: e.pointerId, x: p.x, y: p.y, t: now, vx: 0, vy: 0, moved: 0, lastMove: now };
      vel.x = vel.y = 0;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.inside = true;
      pointer.at = now;
      lastInput = now;
      try {
        host.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
      host.style.cursor = "grabbing";
      // the drop: magnification swells, the radius wobbles, a ring runs out across the sheet
      if (!reduce) {
        pressV += 7;
        scaleV -= 2.4;
        ripple = { x: head.x, y: head.y, t0: clock };
      }
      wake();
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      const now = performance.now();
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.inside = true;
      pointer.at = now;
      if (!held || held.id !== e.pointerId) {
        wake();
        return;
      }
      const dx = p.x - held.x;
      const dy = p.y - held.y;
      const dt = Math.max(4, now - held.t) / 1000;
      pan.x -= dx;
      pan.y -= dy;
      held.vx = held.vx * 0.55 + (-dx / dt) * 0.45;
      held.vy = held.vy * 0.55 + (-dy / dt) * 0.45;
      held.moved += Math.abs(dx) + Math.abs(dy);
      held.x = p.x;
      held.y = p.y;
      held.t = now;
      held.lastMove = now;
      lastInput = now;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return;
      const now = performance.now();
      const stale = now - held.lastMove > 80;
      if (held.moved < 6) {
        const k = cardAt(held.x, held.y);
        if (k >= 0 && e.type === "pointerup") live.current.onSelect?.(k);
      } else if (!stale) {
        vel.x = clamp(held.vx, -5000, 5000);
        vel.y = clamp(held.vy, -5000, 5000);
      }
      if (e.pointerType !== "mouse") {
        pointer.touchUp = now;
      }
      held = null;
      lastInput = now;
      host.style.cursor = "";
      wake();
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !held) pointer.inside = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // leave pinch-zoom to the page
      e.preventDefault();
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      const dx = clamp(e.deltaX * k, -400, 400);
      const dy = clamp(e.deltaY * k, -400, 400);
      pan.x += dx;
      pan.y += dy;
      wheelV.x += dx * 9;
      wheelV.y += dy * 9;
      lastInput = performance.now();
      wake();
    };
    const onKey = (e: KeyboardEvent) => {
      const L = layout();
      const step: Record<string, [number, number]> = {
        ArrowLeft: [-L.pitchX, 0],
        ArrowRight: [L.pitchX, 0],
        ArrowUp: [0, -L.pitchY],
        ArrowDown: [0, L.pitchY],
      };
      const s = step[e.key];
      if (s) {
        e.preventDefault();
        // a velocity that glides exactly one card under friction
        vel.x += s[0] * FRICTION;
        vel.y += s[1] * FRICTION;
        lastInput = performance.now();
        wake();
      } else if (e.key === "Enter") {
        const k = cardAt(W / 2, H / 2);
        if (k >= 0) live.current.onSelect?.(k);
      }
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("keydown", onKey);

    const fadeVec = new Float32Array(MAX_IMAGES);
    let raf = 0;
    let last = 0;
    let visible = true;
    let dirty = true;
    const spring = (x: number, v: number, target: number, k: number, c: number, dt: number): [number, number] => {
      v += (-k * (x - target) - c * v) * dt;
      return [x + v * dt, v];
    };
    const frame = (now: number) => {
      raf = 0;
      const dtAll = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const o = live.current;
      if (atlasDirty && now - lastUpload > 140) upload(now);
      const L = layout();
      let moving = false;

      // pan: drag / momentum / wheel / idle drift
      const idle = !held && now - lastInput > 2600;
      const wantDrift = o.drift && !reduce && idle ? 1 : 0;
      const steps = Math.max(1, Math.ceil(dtAll / (1 / 120)));
      const dt = dtAll / steps;
      for (let sI = 0; sI < steps; sI++) {
        clock += dt;
        driftAmt += (wantDrift - driftAmt) * Math.min(1, dt * 0.9);
        if (!held) {
          const fr = Math.exp(-dt * FRICTION);
          vel.x *= fr;
          vel.y *= fr;
          pan.x += vel.x * dt;
          pan.y += vel.y * dt;
        } else if (now - held.lastMove > 50) {
          const fr = Math.exp(-dt * 14);
          held.vx *= fr;
          held.vy *= fr;
        }
        const ds = W * 0.022 * driftAmt;
        pan.x += ds * 0.8 * dt;
        pan.y += ds * 0.45 * dt;
        const wf = Math.exp(-dt * 10);
        wheelV.x *= wf;
        wheelV.y *= wf;

        // velocity the eye sees: content moves opposite to pan
        const fx = held ? held.vx : vel.x + wheelV.x;
        const fy = held ? held.vy : vel.y + wheelV.y;
        const sp = Math.hypot(fx, fy);
        if (sp > 25) {
          const a = Math.min(1, dt * 10);
          flowDir.x += (-fx / sp - flowDir.x) * a;
          flowDir.y += (-fy / sp - flowDir.y) * a;
          const m = Math.hypot(flowDir.x, flowDir.y) || 1;
          flowDir.x /= m;
          flowDir.y /= m;
        }
        [flow, flowV] = spring(flow, flowV, reduce ? 0 : Math.min(1, sp / 2600), 160, 15, dt);

        // lens target: the pointer, or a slow Lissajous loop when nobody is there
        const mouseIdle = now - pointer.at > 6000;
        const touchGone = pointer.touchUp > pointer.at - 1 && now - pointer.touchUp > 1400;
        const follow = held || (pointer.inside && !mouseIdle && !touchGone);
        wandering = !follow && !reduce;
        const t = clock;
        const tx = follow ? pointer.x : reduce ? W / 2 : W * (0.5 + 0.3 * Math.sin(t * 0.43));
        const ty = follow ? pointer.y : reduce ? H / 2 : H * (0.5 + 0.27 * Math.sin(t * 0.61 + 1.1));
        const kH = 230;
        const cH = reduce ? 2 * Math.sqrt(kH) : 2 * Math.sqrt(kH) * 0.42;
        [head.x, head.vx] = spring(head.x, head.vx, tx, kH, cH, dt);
        [head.y, head.vy] = spring(head.y, head.vy, ty, kH, cH, dt);
        const kT = 75;
        const cT = 2 * Math.sqrt(kT) * 0.8;
        [tail.x, tail.vx] = spring(tail.x, tail.vx, head.x, kT, cT, dt);
        [tail.y, tail.vy] = spring(tail.y, tail.vy, head.y, kT, cT, dt);
        const hv = Math.hypot(head.vx, head.vy);
        if (hv > 40) {
          const a = Math.min(1, dt * 12);
          dir.x += (head.vx / hv - dir.x) * a;
          dir.y += (head.vy / hv - dir.y) * a;
          const m = Math.hypot(dir.x, dir.y) || 1;
          dir.x /= m;
          dir.y /= m;
        }
        [stretch, stretchV] = spring(stretch, stretchV, reduce ? 0 : Math.min(1, hv / 2400) * 0.42, 170, 11, dt);
        [presence, presenceV] = spring(presence, presenceV, o.lens ? 1 : 0, 140, 16, dt);
        [press, pressV] = spring(press, pressV, 0, 95, 9, dt);
        [scale, scaleV] = spring(scale, scaleV, 1, 260, 9, dt);
      }
      if (reduce) {
        tail.x = head.x;
        tail.y = head.y;
      }
      const R = Math.max(1, 0.5 * clamp(o.lensSize, 0.05, 1.2) * Math.min(W, H) * Math.max(0, presence) * scale);
      // keep the droplet tail attached
      const tdx = tail.x - head.x;
      const tdy = tail.y - head.y;
      const td = Math.hypot(tdx, tdy);
      const tmax = R * 1.5;
      if (td > tmax) {
        tail.x = head.x + (tdx / td) * tmax;
        tail.y = head.y + (tdy / td) * tmax;
      }

      // wrap the pan to one period of the pattern so floats stay precise forever
      const perX = 2 * n * L.pitchX;
      const perY = n * L.pitchY;
      pan.x = mod(pan.x, perX);
      pan.y = mod(pan.y, perY);

      // load fades
      for (let k = 0; k < n; k++) {
        if (ready[k] === 2 && fades[k] < 1) {
          fades[k] = Math.min(1, fades[k] + dtAll * 3);
          moving = true;
        }
        fadeVec[k] = fades[k];
      }

      const rAge = clock - ripple.t0;
      const rStr = rAge < 3 ? Math.exp(-rAge * 1.5) : 0;
      moving =
        moving ||
        !!held ||
        driftAmt > 0.001 ||
        Math.hypot(vel.x, vel.y) > 0.5 ||
        Math.hypot(wheelV.x, wheelV.y) > 0.5 ||
        Math.abs(flow) + Math.abs(flowV) > 1e-3 ||
        Math.hypot(head.vx, head.vy) + Math.hypot(tail.vx, tail.vy) > 0.05 ||
        Math.abs(head.x - (pointer.inside ? pointer.x : head.x)) > 0.1 ||
        Math.abs(presenceV) + Math.abs(pressV) + Math.abs(scaleV) > 1e-3 ||
        rStr > 0 ||
        (wandering && presence > 0.01) ||
        Math.abs(stretchV) > 1e-3;

      if (moving || dirty) {
        const bulgeK = clamp(o.bulge, 0, 2);
        gl.uniform2f(u.res, W, H);
        gl.uniform1f(u.dpr, dpr);
        gl.uniform2f(u.pan, pan.x, pan.y);
        gl.uniform2f(u.card, L.cardW, L.cardH);
        gl.uniform1f(u.gap, L.g);
        gl.uniform1f(u.radius, L.radius);
        gl.uniform1f(u.count, n);
        gl.uniform1f(u.stepX, stepX);
        gl.uniform1f(u.atlasAspect, atlas.width / atlas.height);
        gl.uniform4fv(u.rect, rects);
        gl.uniform4fv(u.fade, fadeVec);
        gl.uniform3fv(u.bg, linear(o.background));
        gl.uniform3fv(u.cardBg, linear(o.cardColor));
        gl.uniform2f(u.flowDir, flowDir.x, flowDir.y);
        gl.uniform1f(u.bulge, flow * bulgeK);
        gl.uniform1f(u.shrink, clamp(flow * bulgeK * 0.07, -0.02, 0.14));
        gl.uniform1f(u.lens, clamp(presence, 0, 1));
        gl.uniform2f(u.head, head.x, head.y);
        gl.uniform2f(u.tail, tail.x, tail.y);
        gl.uniform1f(u.r, R);
        gl.uniform1f(u.tailR, R * 0.5);
        gl.uniform2f(u.dir, dir.x, dir.y);
        gl.uniform1f(u.stretch, Math.max(0, stretch));
        gl.uniform1f(u.mag, Math.max(1, clamp(o.magnify, 1, 2.5) + 0.32 * press));
        gl.uniform1f(u.refr, clamp(o.refraction, 0, 1.5));
        gl.uniform1f(u.disp, clamp(o.dispersion, 0, 0.5));
        gl.uniform3fv(u.tint, linear(o.tint));
        gl.uniform4f(u.ripple, ripple.x, ripple.y, Math.max(0, rAge), rStr);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        dirty = false;
      }
      if (visible && (moving || atlasDirty)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    wake();
    kick.current = () => {
      dirty = true;
      wake();
    };

    const ro = new ResizeObserver(() => {
      resize();
      dirty = true;
      wake();
    });
    ro.observe(host);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) {
        dirty = true;
        wake();
      }
    });
    io.observe(host);

    return () => {
      kick.current = () => {};
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("wheel", onWheel);
      host.removeEventListener("keydown", onKey);
      imgs.forEach((i) => {
        i.onload = null;
        i.src = "";
      });
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [key]);

  return (
    <div
      ref={root}
      className={className}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label={label ?? `Endless gallery of ${images.length} images. Drag or use the arrow keys to pan.`}
      style={{
        position: "relative",
        overflow: "hidden",
        touchAction: "none",
        cursor: "grab",
        userSelect: "none",
        WebkitUserSelect: "none",
        background,
        ...style,
      }}
    />
  );
}
