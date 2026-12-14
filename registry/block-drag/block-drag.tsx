"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * BlockDrag: an image (or video) on a coarse grid of offsets. The pointer drags
 * the pixels under it along in blocks, a press throws them outward, and the
 * grid relaxes back. The grid lives in a tiny texture sampled without
 * filtering, so the picture shifts in hard-edged cells with a slight colour
 * split, not a smooth warp.
 */
export type BlockDragProps = {
  /** Image or video URL (needs CORS headers if it is on another origin). */
  src: string;
  /** Treat `src` as a video. Defaults to true for .mp4/.webm/.mov URLs. */
  video?: boolean;
  /** Accessible description of the picture. */
  alt?: string;
  /** Size of a grid cell in CSS px. */
  cell?: number;
  /** Largest shift of a cell in CSS px. */
  maxShift?: number;
  /** Radius around the pointer, in cells, that a stroke drags along. */
  reach?: number;
  /** How much of the pointer's movement a cell picks up. */
  dragGain?: number;
  /** How hard a press throws the cells outward. */
  pokeStrength?: number;
  /** Share of the offset kept each 60 fps frame (lower settles faster). */
  relax?: number;
  /** Colour split between channels at full shift, 0 = none. */
  split?: number;
  /** A simulated pointer strokes and pokes the picture while no one interacts. */
  idle?: boolean;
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
uniform sampler2D tex;
uniform sampler2D grid;
uniform vec2 size;     // canvas, css px
uniform vec2 span;     // the grid's extent, css px (whole cells, >= size)
uniform float maxShift;
uniform float split;
uniform vec4 fit;      // canvas uv -> image uv (cover)
vec3 tap(vec2 cu) {
  return texture2D(tex, clamp(fit.xy + cu * fit.zw, vec2(0.001), vec2(0.999))).rgb;
}
void main() {
  vec2 g = (texture2D(grid, uv * size / span).rg * 255.0 - 128.0) / 127.0 * maxShift / size;
  gl_FragColor = vec4(
    tap(uv - g * (1.0 + split)).r,
    tap(uv - g).g,
    tap(uv - g * (1.0 - split)).b,
    1.0);
}`;

const isVideo = (s: string) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(s);

export function BlockDrag({
  src,
  video,
  alt = "",
  cell = 24,
  maxShift = 100,
  reach = 5,
  dragGain = 2.6,
  pokeStrength = 55,
  relax = 0.93,
  split = 0.1,
  idle = false,
  className,
  style,
}: BlockDragProps) {
  const root = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const asVideo = video ?? isVideo(src);
  // tuning read live by the loop, so changing it does not rebuild the GL context
  const tune = useRef({ maxShift, reach, dragGain, pokeStrength, relax, split });
  const retune = useRef<(() => void) | null>(null);
  useEffect(() => {
    tune.current = { maxShift, reach, dragGain, pokeStrength, relax, split };
    retune.current?.();
  }, [maxShift, reach, dragGain, pokeStrength, relax, split]);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    // a fresh canvas per run, so its context can be released on cleanup
    const cv = document.createElement("canvas");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = cv.getContext("webgl", { antialias: false, depth: false, alpha: false, premultipliedAlpha: false });
    if (!gl) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off capability fallback
      setFallback(true);
      return;
    }
    host.appendChild(cv);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const sh = (type: number, s: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(`[block-drag] ${gl.getShaderInfoLog(o)}`);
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
    gl.uniform1i(U("tex"), 0);
    gl.uniform1i(U("grid"), 1);
    const uMax = U("maxShift");
    const uSplit = U("split");
    gl.uniform1f(uMax, tune.current.maxShift);
    gl.uniform1f(uSplit, tune.current.split);
    const uSize = U("size");
    const uSpan = U("span");
    const uFit = U("fit");

    const texture = (unit: number, filter: number) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const imgTex = texture(0, gl.LINEAR);
    const gridTex = texture(1, gl.NEAREST);

    // the offset grid, css px, uploaded as bytes around 128
    let W = 1;
    let H = 1;
    let GW = 1;
    let GH = 1;
    let offs = new Float32Array(2);
    let bytes = new Uint8Array(4);
    let gridLive = false;
    let dirty = true;

    let media: HTMLImageElement | HTMLVideoElement | null = null;
    let mw = 0;
    let mh = 0;
    let ready = false;
    const upload = () => {
      if (!media) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, media);
    };
    const fitCover = () => {
      if (!mw || !mh) return;
      const s = Math.max(W / mw, H / mh);
      const sx = W / (mw * s);
      const sy = H / (mh * s);
      gl.uniform4f(uFit, (1 - sx) / 2, (1 - sy) / 2, sx, sy);
    };
    if (asVideo) {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      v.src = src;
      v.addEventListener("loadeddata", () => {
        mw = v.videoWidth;
        mh = v.videoHeight;
        ready = true;
        fitCover();
        dirty = true;
      });
      void v.play().catch(() => {});
      media = v;
    } else {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        mw = img.naturalWidth;
        mh = img.naturalHeight;
        upload();
        ready = true;
        fitCover();
        dirty = true;
      };
      img.src = src;
      media = img;
    }

    const resize = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      GW = Math.ceil(W / cell);
      GH = Math.ceil(H / cell);
      offs = new Float32Array(GW * GH * 2);
      bytes = new Uint8Array(GW * GH * 4).fill(128);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gridTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.uniform2f(uSize, W, H);
      gl.uniform2f(uSpan, GW * cell, GH * cell);
      fitCover();
      gridLive = false;
      dirty = true;
    };
    resize();

    // add a push to every cell within `reach` of (x, y), weighted by distance
    const nudge = (x: number, y: number, f: (di: number, dj: number, w: number) => [number, number]) => {
      const { reach, maxShift } = tune.current;
      const gx = x / cell - 0.5;
      const gy = y / cell - 0.5;
      const r = Math.ceil(reach);
      for (let j = Math.max(0, Math.floor(gy) - r); j <= Math.min(GH - 1, Math.ceil(gy) + r); j++) {
        for (let i = Math.max(0, Math.floor(gx) - r); i <= Math.min(GW - 1, Math.ceil(gx) + r); i++) {
          const d = Math.hypot(i - gx, j - gy);
          if (d >= reach) continue;
          const w = (1 - d / reach) ** 2;
          const [ax, ay] = f(i - gx, j - gy, w);
          const k = (j * GW + i) * 2;
          let ox = offs[k] + ax;
          let oy = offs[k + 1] + ay;
          const m = Math.hypot(ox, oy);
          if (m > maxShift) {
            ox *= maxShift / m;
            oy *= maxShift / m;
          }
          offs[k] = ox;
          offs[k + 1] = oy;
        }
      }
      gridLive = true;
    };
    const drag = (x: number, y: number, dx: number, dy: number) => {
      const m = Math.hypot(dx, dy);
      if (!m || m > 400) return; // a jump (pointer coming back in) is not a stroke
      const g = tune.current.dragGain;
      nudge(x, y, (_i, _j, w) => [dx * w * g, dy * w * g]);
    };
    const poke = (x: number, y: number, e: number) => {
      const s = tune.current.pokeStrength * e;
      nudge(x, y, (i, j, w) => {
        const d = Math.hypot(i, j) || 1;
        return [(i / d) * w * s, (j / d) * w * s];
      });
    };

    // settle back and upload, only while anything is shifted
    const relaxGrid = (dt: number) => {
      if (!gridLive) return;
      const { relax, maxShift } = tune.current;
      const k = Math.pow(relax, dt * 60);
      let any = false;
      for (let n = 0; n < GW * GH; n++) {
        let ox = offs[n * 2] * k;
        let oy = offs[n * 2 + 1] * k;
        if (Math.abs(ox) < 0.05 && Math.abs(oy) < 0.05) ox = oy = 0;
        else any = true;
        offs[n * 2] = ox;
        offs[n * 2 + 1] = oy;
        // clamped: lowering maxShift live can leave larger offsets for a moment
        bytes[n * 4] = Math.max(1, Math.min(255, Math.round(128 + (ox / maxShift) * 127)));
        bytes[n * 4 + 1] = Math.max(1, Math.min(255, Math.round(128 + (oy / maxShift) * 127)));
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gridTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gridLive = any;
      dirty = true;
    };

    let lx = NaN;
    let ly = NaN;
    let lastInput = -1e9;
    const local = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e);
      if (!Number.isNaN(lx)) drag(x, y, e.clientX - lx, e.clientY - ly);
      lx = e.clientX;
      ly = e.clientY;
      lastInput = performance.now();
      wake();
    };
    const onLeave = () => {
      lx = ly = NaN;
    };
    const onDown = (e: PointerEvent) => {
      const [x, y] = local(e);
      poke(x, y, 1);
      lastInput = performance.now();
      wake();
    };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);

    // simulated pointer: a slow figure-eight with an occasional press
    const sim = { on: idle && !reduce, x: NaN, y: NaN, nextPoke: 0 };
    const simulate = (now: number) => {
      if (!sim.on || now - lastInput < 2500) {
        sim.x = NaN;
        return;
      }
      const t = now / 1000;
      const x = W * (0.5 + 0.34 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 2.3));
      const y = H * (0.5 + 0.3 * Math.sin(t * 1.55 + 0.6));
      if (!Number.isNaN(sim.x)) drag(x, y, x - sim.x, y - sim.y);
      sim.x = x;
      sim.y = y;
      if (now > sim.nextPoke) {
        if (sim.nextPoke) poke(x, y, 0.9);
        sim.nextPoke = now + 1800 + Math.random() * 1400;
      }
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      simulate(now);
      relaxGrid(dt);
      if (asVideo && ready) {
        upload();
        dirty = true;
      }
      if (ready && dirty) {
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        dirty = false;
      }
      // keep going while something moves; otherwise sleep until input
      if (visible && (gridLive || asVideo || sim.on || !ready)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    wake();
    retune.current = () => {
      gl.uniform1f(uMax, tune.current.maxShift);
      gl.uniform1f(uSplit, tune.current.split);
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
      if (media instanceof HTMLVideoElement) {
        if (visible) void media.play().catch(() => {});
        else media.pause();
      }
      if (visible) wake();
    });
    io.observe(host);

    return () => {
      retune.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
      if (media instanceof HTMLVideoElement) {
        media.pause();
        media.removeAttribute("src");
        media.load();
      } else if (media) media.onload = null;
      gl.deleteTexture(imgTex);
      gl.deleteTexture(gridTex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [src, asVideo, cell, idle]);

  return (
    <div
      ref={root}
      className={className}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      style={{ position: "relative", overflow: "hidden", touchAction: "pan-y", ...style }}
    >
      {fallback && (
        // eslint-disable-next-line @next/next/no-img-element -- plain fallback when WebGL is unavailable
        <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      )}
    </div>
  );
}
