"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * HalftoneDrift: a living print halftone in raw WebGL. A rotated dot screen is
 * thresholded against a slowly drifting tone field (domain-warped noise, like
 * light moving across newsprint). Each pixel measures the four nearest screen
 * dots and joins them with a smooth union, so dots stay round while small, then
 * grow necks and merge in the dark areas, leaving shrinking white holes, which
 * is how a real screen behaves past 50%. The pointer works as a lens that swells
 * (or shrinks) the dots around it; with no pointer a simulated one drifts. An
 * optional second ink is printed off-register at another screen angle and
 * multiplied over the first, like two-colour riso.
 */
export type HalftoneDriftProps = {
  /** paper colour (hex) */
  background?: string;
  /** main ink colour (hex) */
  ink?: string;
  /** second ink printed off-register and multiplied over the first (hex), or null for one colour */
  second?: string | null;
  /** dot pitch in CSS px */
  cell?: number;
  /** screen angle in degrees */
  angle?: number;
  /** drift speed multiplier, 0 freezes the tone field */
  speed?: number;
  /** spread of the tone field: higher means more solid ink and more bare paper */
  contrast?: number;
  /** let the pointer act as a lens */
  mouse?: boolean;
  /** lens strength: positive swells the dots under the pointer, negative shrinks them */
  lens?: number;
  /** paper speckle and ragged dot edges, 0 to 1 */
  grain?: number;
  /** "auto" detects weak devices; "low" renders at 1x and 24 fps, "high" at up to 2x and 30 fps */
  quality?: "auto" | "high" | "low";
  /** content layered over the background */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform float uCell;
uniform float uAng;uniform float uAng2;uniform vec2 uOff2;uniform float uHas2;
uniform vec3 uLens;uniform float uLensR;uniform float uContrast;uniform float uGrain;
uniform vec3 uBg;uniform vec3 uInk;uniform vec3 uInk2;
vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
// gradient noise, roughly -0.7..0.7
float gn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(dot(hash2(i),f),dot(hash2(i+vec2(1.,0.)),f-vec2(1.,0.)),u.x),
mix(dot(hash2(i+vec2(0.,1.)),f-vec2(0.,1.)),dot(hash2(i+vec2(1.,1.)),f-vec2(1.,1.)),u.x),u.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(h1(i),h1(i+vec2(1.,0.)),u.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),u.x),u.y);}
// the continuous image being screened: light drifting over the sheet
float field(vec2 px){
vec2 uv=(px-.5*uRes)/min(uRes.x,uRes.y);
float t=uTime*.75;
vec2 w=vec2(gn(uv*1.2+vec2(0.,t*.045)),gn(uv*1.2+vec2(5.2,1.3-t*.04)));
vec2 q=uv*1.55+w*.6;
float f=gn(q+vec2(t*.06,-t*.045))*.75+gn(q*2.2+vec2(3.1-t*.05,t*.07))*.32+gn(uv*.65+vec2(7.4+t*.025,2.))*.6;
return f;
}
float lensAt(vec2 px){vec2 d=(px-uLens.xy)/uLensR;return uLens.z*exp(-dot(d,d)*1.6);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
// ink coverage of one screen at this pixel
float screen(vec2 px,float ang,float tone,float rough){
float c=cos(ang),s=sin(ang);
vec2 p=mat2(c,-s,s,c)*(px-.5*uRes)/uCell;
vec2 f=fract(p);
// dot area follows tone (r=sqrt(a/pi)); the tone^4 term closes the last holes near full ink
float r=sqrt(tone*.3183)+.14*tone*tone*tone*tone+rough*min(1.,tone*12.);
float k=.28;
float d=smin(smin(length(f)-r,length(f-vec2(1.,0.))-r,k),smin(length(f-vec2(0.,1.))-r,length(f-1.)-r,k),k);
float aa=.85/uCell;
// sub-pixel dots fade out instead of leaving a half-covered pixel behind
return smoothstep(aa,-aa,d)*clamp(r/(1.5*aa),0.,1.);
}
void main(){
vec2 px=gl_FragCoord.xy;
float base=field(px);
float tone=clamp(.45+base*1.25*uContrast+lensAt(px),0.,1.);
// ragged edges and paper tooth at CSS-pixel scale so they look the same on any screen
float g=vn(px/(1.7*uDpr));
float rough=(g-.5)*.07*uGrain;
float cov=screen(px,uAng,tone,rough);
vec3 col=uBg*(1.+(h1(floor(px/uDpr))-.5)*.07*uGrain);
// ink is not perfectly flat either
col=mix(col,uInk,cov*(1.-.1*uGrain*vn(px/(5.*uDpr))));
if(uHas2>.5){
vec2 p2=px+uOff2;
float tone2=clamp(.4+(field(p2)*.75+gn(p2/min(uRes.x,uRes.y)*1.8+vec2(uTime*.03,9.))*.35)*1.25*uContrast+lensAt(p2)*.8+.02,0.,1.);
float cov2=screen(p2,uAng2,tone2,rough);
col*=mix(vec3(1.),uInk2,cov2);
}
gl_FragColor=vec4(col,1.);
}`;

function rgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [0, 0, 0] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function weakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || Boolean(nav.connection?.saveData);
}

export function HalftoneDrift({
  background = "#d9d9d9",
  ink = "#111113",
  second = null,
  cell = 10,
  angle = 30,
  speed = 1,
  contrast = 1,
  mouse = true,
  lens = 0.4,
  grain = 0.4,
  quality = "auto",
  children,
  className,
  style,
}: HalftoneDriftProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // props live in a ref so changing them never rebuilds the GL context
  const look = useRef({ background, ink, second, cell, angle, speed, contrast, mouse, lens, grain });
  const redraw = useRef<(() => void) | null>(null);
  useEffect(() => {
    look.current = { background, ink, second, cell, angle, speed, contrast, mouse, lens, grain };
    // the loop picks changes up by itself; a static (reduced-motion) frame needs a nudge
    redraw.current?.();
  });

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
    // no WebGL: the CSS dot pattern on the root stays as the fallback
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    host.appendChild(canvas);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    // one oversized triangle covers the screen
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(prog, name);
    const U = {
      res: u("uRes"), dpr: u("uDpr"), time: u("uTime"), cell: u("uCell"), ang: u("uAng"), ang2: u("uAng2"),
      off2: u("uOff2"), has2: u("uHas2"), lens: u("uLens"), lensR: u("uLensR"), contrast: u("uContrast"),
      grain: u("uGrain"), bg: u("uBg"), ink: u("uInk"), ink2: u("uInk2"),
    };

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lite = quality === "low" || (quality === "auto" && weakDevice());
    // the dots need real device pixels to stay round and crisp, so no downscaling, only a cap
    const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 2);
    const frameMs = 1000 / (lite ? 24 : 30);
    let w = 1;
    let h = 1;
    // lens position in CSS px from the top left; t* is the target it eases to
    const lensPos = { x: 0, y: 0, tx: 0, ty: 0 };
    let lastPointer = -Infinity;
    let pointerInside = false;
    // start deep into the drift so the first frame is already developed
    let clock = 30;
    let lastNow = performance.now();

    const idleTarget = (time: number) => {
      // slow Lissajous path that keeps the lens inside the box
      lensPos.tx = w * (0.5 + 0.3 * Math.sin(time * 0.23) + 0.06 * Math.sin(time * 0.61));
      lensPos.ty = h * (0.5 + 0.28 * Math.sin(time * 0.17 + 1.3));
    };

    const draw = () => {
      const l = look.current;
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.dpr, dpr);
      gl.uniform1f(U.time, clock);
      gl.uniform1f(U.cell, Math.max(3, l.cell) * dpr);
      gl.uniform1f(U.ang, (l.angle * Math.PI) / 180);
      // the second screen sits 45 degrees off, the usual angle for a second ink
      gl.uniform1f(U.ang2, ((l.angle + 45) * Math.PI) / 180);
      gl.uniform2f(U.off2, 2.5 * dpr, -1.8 * dpr);
      gl.uniform1f(U.has2, l.second ? 1 : 0);
      gl.uniform3fv(U.ink2, rgb(l.second || "#ffffff"));
      gl.uniform3f(U.lens, lensPos.x * dpr, (h - lensPos.y) * dpr, l.lens);
      gl.uniform1f(U.lensR, Math.max(90, Math.min(w, h) * 0.28) * dpr);
      gl.uniform1f(U.contrast, l.contrast);
      gl.uniform1f(U.grain, Math.max(0, Math.min(1, l.grain)));
      gl.uniform3fv(U.bg, rgb(l.background));
      gl.uniform3fv(U.ink, rgb(l.ink));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      w = Math.max(1, root.clientWidth);
      h = Math.max(1, root.clientHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (!raf) {
        idleTarget(performance.now() / 1000);
        lensPos.x = lensPos.tx;
        lensPos.y = lensPos.ty;
      }
      draw();
    };

    const onMove = (e: PointerEvent) => {
      if (!look.current.mouse) return;
      const r = root.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      pointerInside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      if (!pointerInside) return;
      lensPos.tx = x;
      lensPos.ty = y;
      lastPointer = performance.now();
    };
    const onLeave = () => {
      pointerInside = false;
    };

    let raf = 0;
    let last = 0;
    let onScreen = true;
    let visible = !document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < frameMs) return;
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      last = now;
      lastNow = now;
      clock += dt * look.current.speed;
      const live = look.current.mouse && pointerInside && now - lastPointer < 2500;
      if (!live) idleTarget(now / 1000);
      // a real pointer is followed tightly, the idle one glides
      const ease = 1 - Math.exp(-dt * (live ? 7 : 2.5));
      lensPos.x += (lensPos.tx - lensPos.x) * ease;
      lensPos.y += (lensPos.ty - lensPos.y) * ease;
      draw();
    };
    const start = () => {
      if (!raf && onScreen && visible && !reduce) {
        lastNow = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(root);
    const io = new IntersectionObserver(([en]) => {
      onScreen = Boolean(en?.isIntersecting);
      if (onScreen) start();
      else stop();
    });
    io.observe(root);
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start();
      else stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    redraw.current = () => {
      if (!raf) draw();
    };
    resize();
    start();

    return () => {
      stop();
      redraw.current = null;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, [quality]);

  return (
    <div
      ref={rootRef}
      className={className}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: `radial-gradient(circle, ${ink} 0 28%, transparent 31%) 0 0 / ${cell}px ${cell}px, ${background}`,
        ...style,
      }}
    >
      <div ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
