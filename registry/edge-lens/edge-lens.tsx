"use client";

import { useEffect, useRef, type CSSProperties } from "react";

/**
 * Edge lens: a wide-lens flare at every edge of a box. Whatever crosses an edge
 * is stretched toward it, split into colour fringes and pulled a little toward
 * the middle on the other axis. `EDGE_LENS_GLSL` is the reusable GLSL module;
 * `EdgeLens` renders a drifting, draggable strip of images through it.
 */

/**
 * GLSL (ES 1.0 and 3.0). Points are in px, y down, on a box of `lensVp` px.
 * `lensMap(p, off)` gives the point to sample for the output point p; `off`
 * shifts one colour channel. `lensNear(c, L)` is 0 outside the band and 1 at
 * the edge. Set the uniforms: lensVp (box px), lensZone (band width px, e.g.
 * 0.14 × the shorter side), lensWarp (0–1), lensNoTop (1 = leave the top edge alone).
 */
export const EDGE_LENS_GLSL = `
uniform vec2 lensVp;
uniform float lensZone;
uniform float lensWarp;
uniform float lensNoTop;
float lensNear(float c, float L) {
  return clamp(1.0 - min(c, L - c) / lensZone, 0.0, 1.0);
}
// e: distance from the edge. Inside the band the slope falls from 1 and turns
// slightly back at the edge, so a strip just inside the band is smeared over it.
float lensEdge(float e, float off) {
  float Z = lensZone;
  if (e >= Z) return e;
  float s = 1.0 - e / Z;
  return Z - Z * (s - 0.5 * lensWarp * pow(s, 2.5)) + off * lensWarp * Z * smoothstep(0.3, 1.0, s);
}
float lensAxis(float c, float L, float off) {
  if (c < lensZone) return lensEdge(c, off);
  if (c > L - lensZone) return L - lensEdge(L - c, off);
  return c;
}
vec2 lensMap(vec2 p, float off) {
  vec2 L = lensVp;
  float top = 1.0 - lensNoTop * step(p.y, 0.5 * L.y);
  vec2 q = vec2(lensAxis(p.x, L.x, off), mix(p.y, lensAxis(p.y, L.y, off), top));
  vec2 c = 0.5 * L;
  q.y = c.y + (q.y - c.y) / (1.0 + 0.12 * lensWarp * pow(lensNear(p.x, L.x), 1.5));
  q.x = c.x + (q.x - c.x) / (1.0 + 0.12 * lensWarp * pow(lensNear(p.y, L.y) * top, 1.5));
  return q;
}
`;

/** Defaults that look right: band width (share of the shorter side), strength, channel spread (r, g, b). */
export const EDGE_LENS_DEFAULTS = { zone: 0.14, warp: 1, split: [-0.1, 0, 0.07] as const };

export type EdgeLensProps = {
  /** Image URLs (need CORS headers on another origin). They repeat around the strip. */
  images: string[];
  /** Card height as a share of the box height. */
  cardHeight?: number;
  /** Card width / height. */
  aspect?: number;
  /** Space between cards in px. */
  gap?: number;
  /** Corner radius in px. */
  radius?: number;
  /** Drift in px per second (negative goes right). Paused for reduced motion. */
  speed?: number;
  /** Let the strip be dragged (with momentum). */
  draggable?: boolean;
  /** Lens band width as a share of the shorter side. */
  zone?: number;
  /** Lens strength, 0 (off) to 1. */
  warp?: number;
  /** Colour fringe spread [red, green, blue] in units of the band. */
  split?: readonly [number, number, number];
  /** Accessible description of the strip. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() {
  uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 uv;
uniform sampler2D atlas;
uniform vec2 cell;    // one atlas cell, in atlas uv
uniform vec2 texel;   // one atlas texel, in atlas uv
uniform float cols;
uniform float count;
uniform vec2 card;    // px
uniform float gap;
uniform float radius;
uniform float scroll; // px
uniform float top;    // card top, px
uniform vec3 split;
${EDGE_LENS_GLSL}
// the strip, sampled at q (px): premultiplied colour, transparent between cards
vec4 strip(vec2 q) {
  float pitch = card.x + gap;
  float x = q.x + scroll;
  float i = floor(x / pitch);
  vec2 l = vec2(x - i * pitch, q.y - top);
  vec2 h = 0.5 * card;
  vec2 d = abs(l - h) - (h - radius);
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
  float a = clamp(0.5 - sd, 0.0, 1.0);
  if (a <= 0.0) return vec4(0.0);
  float k = mod(i, count);
  vec2 o = vec2(mod(k, cols), floor(k / cols)) * cell;
  vec2 f = clamp(l / card * cell, texel, cell - texel);
  return texture2D(atlas, o + f) * a;
}
// a few taps along the edge: the stretched part is also smeared
vec4 tap(vec2 q, float r) {
  return (strip(q) * 2.0 + strip(q + vec2(r, 0.0)) + strip(q - vec2(r, 0.0))
    + strip(q + vec2(0.0, r)) + strip(q - vec2(0.0, r))) / 6.0;
}
void main() {
  vec2 p = uv * lensVp;
  float n = max(lensNear(p.x, lensVp.x), lensNear(p.y, lensVp.y));
  if (n <= 0.0 || lensWarp <= 0.0) {
    gl_FragColor = strip(p);
    return;
  }
  float r = 1.0 + 9.0 * pow(n, 1.5) * lensWarp;
  vec4 sr = tap(lensMap(p, split.x), r);
  vec4 sg = tap(lensMap(p, split.y), r);
  vec4 sb = tap(lensMap(p, split.z), r);
  float a = max(sr.a, max(sg.a, sb.a));
  vec3 rgb = vec3(sr.r, sg.g, sb.b) * (1.0 + 0.12 * n * lensWarp);
  gl_FragColor = vec4(min(rgb, vec3(a)), a);
}`;

export function EdgeLens({
  images,
  cardHeight = 0.62,
  aspect = 0.78,
  gap = 20,
  radius = 14,
  speed = 40,
  draggable = true,
  zone = EDGE_LENS_DEFAULTS.zone,
  warp = EDGE_LENS_DEFAULTS.warp,
  split = EDGE_LENS_DEFAULTS.split,
  label,
  className,
  style,
}: EdgeLensProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef({ cardHeight, aspect, gap, radius, speed, zone, warp, split, draggable });
  const kick = useRef(() => {});
  useEffect(() => {
    live.current = { cardHeight, aspect, gap, radius, speed, zone, warp, split, draggable };
    kick.current();
  });
  const key = images.join("\n");

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const urls = key ? key.split("\n") : [];
    if (!urls.length) return;
    const cv = document.createElement("canvas");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = cv.getContext("webgl", { antialias: false, depth: false, alpha: true, premultipliedAlpha: true });
    if (!gl) return;
    host.appendChild(cv);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const sh = (type: number, s: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(`[edge-lens] ${gl.getShaderInfoLog(o)}`);
      return o;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = {
      cell: U("cell"),
      texel: U("texel"),
      cols: U("cols"),
      count: U("count"),
      card: U("card"),
      gap: U("gap"),
      radius: U("radius"),
      scroll: U("scroll"),
      top: U("top"),
      split: U("split"),
      vp: U("lensVp"),
      zone: U("lensZone"),
      warp: U("lensWarp"),
    };
    gl.uniform1i(U("atlas"), 0);
    gl.clearColor(0, 0, 0, 0);

    // every image cover-cropped into one atlas cell, so one texture serves the whole strip
    const n = urls.length;
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const a0 = live.current.aspect;
    let cw = 640;
    let ch = Math.round(cw / a0);
    const fitK = Math.min(1, max / (cols * cw), max / (rows * ch));
    cw = Math.floor(cw * fitK);
    ch = Math.floor(ch * fitK);
    const atlas = document.createElement("canvas");
    atlas.width = cols * cw;
    atlas.height = rows * ch;
    const ctx = atlas.getContext("2d")!;
    for (let k = 0; k < n; k++) {
      // placeholder tone until the image arrives
      ctx.fillStyle = `hsl(0 0% ${18 + (k % 3) * 6}%)`;
      ctx.fillRect((k % cols) * cw, Math.floor(k / cols) * ch, cw, ch);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const upload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      dirty = true;
    };
    gl.uniform2f(u.cell, cw / atlas.width, ch / atlas.height);
    gl.uniform2f(u.texel, 1 / atlas.width, 1 / atlas.height);
    gl.uniform1f(u.cols, cols);
    gl.uniform1f(u.count, n);

    let dirty = true;
    const imgs = urls.map((src, k) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
        const w = cw / s;
        const h = ch / s;
        ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, (k % cols) * cw, Math.floor(k / cols) * ch, cw, ch);
        upload();
        wake();
      };
      img.src = src;
      return img;
    });
    upload();

    let W = 1;
    let H = 1;
    const resize = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      dirty = true;
    };
    resize();

    let scroll = 0;
    let vel = 0; // px/s from a throw, decays back to the drift
    let held: { id: number; x: number; t: number; v: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (!live.current.draggable || held) return;
      held = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 };
      host.setPointerCapture(e.pointerId);
      host.style.cursor = "grabbing";
      wake();
    };
    const onMove = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return;
      const now = performance.now();
      const dx = e.clientX - held.x;
      scroll -= dx;
      const dt = Math.max(1, now - held.t) / 1000;
      held.v = held.v * 0.6 + (-dx / dt) * 0.4;
      held.x = e.clientX;
      held.t = now;
      dirty = true;
    };
    const onUp = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return;
      vel = Math.max(-4000, Math.min(4000, held.v));
      held = null;
      host.style.cursor = "";
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);

    let raf = 0;
    let last = 0;
    let visible = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const o = live.current;
      const drift = reduce ? 0 : o.speed;
      if (!held) {
        vel *= Math.exp(-dt * 2.4);
        if (Math.abs(vel) < 1) vel = 0;
        const step = (drift + vel) * dt;
        if (step) {
          scroll += step;
          dirty = true;
        }
      }
      if (dirty) {
        const chh = H * o.cardHeight;
        gl.uniform2f(u.card, chh * o.aspect, chh);
        gl.uniform1f(u.gap, o.gap);
        gl.uniform1f(u.radius, Math.min(o.radius, chh * o.aspect * 0.5));
        gl.uniform1f(u.top, (H - chh) / 2);
        gl.uniform1f(u.scroll, scroll);
        gl.uniform3f(u.split, o.split[0], o.split[1], o.split[2]);
        gl.uniform2f(u.vp, W, H);
        gl.uniform1f(u.zone, Math.max(1e-3, o.zone * Math.min(W, H)));
        gl.uniform1f(u.warp, o.warp);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        dirty = false;
      }
      if (visible && (drift || vel || held)) raf = requestAnimationFrame(frame);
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
      wake();
    });
    ro.observe(host);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) wake();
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
      imgs.forEach((i) => (i.onload = null));
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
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
      role="img"
      aria-label={label ?? `${images.length} images`}
      style={{ position: "relative", overflow: "hidden", touchAction: "pan-y", cursor: draggable ? "grab" : undefined, ...style }}
    />
  );
}
