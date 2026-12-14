"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * ContourField: an animated topographic map in raw WebGL. A slowly evolving,
 * domain-warped gradient-noise height field is drawn as iso-lines whose width
 * is measured in screen pixels (screen-space derivatives), so every line stays thin, even and
 * anti-aliased at any zoom or slope. Every Nth level is an index contour.
 * The pointer presses a soft hill (or crater) into the terrain; a spring
 * eases it after the cursor, and when nobody is pointing it drifts on its own.
 */
export type ContourFieldProps = {
  /** paper colour (hex) */
  background?: string;
  /** contour line colour (hex) */
  line?: string;
  /** colour of the index contours (hex); defaults to `line` */
  accent?: string;
  /** contour levels across the terrain's height range; more = tighter lines */
  density?: number;
  /** line width in CSS px (index contours are drawn 2.2x wider) */
  lineWidth?: number;
  /** every Nth contour is an index contour; 0 turns them off */
  indexEvery?: number;
  /** terrain evolution speed multiplier (0 freezes it) */
  speed?: number;
  /** faint stepped elevation tint between lines, 0..1 */
  fill?: number;
  /** the pointer pushes the hill; when false (or idle) it drifts by itself */
  mouse?: boolean;
  /** height of the pointer hill (1 = about eight rings at the default density); negative digs a crater, 0 turns it off */
  hill?: number;
  /** hill radius as a share of the box height */
  radius?: number;
  /** "auto" detects weak devices; "low" caps at 1x pixel ratio and 30 fps, "high" at 2x and 60 fps */
  quality?: "auto" | "high" | "low";
  /** content layered over the map */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAG = `#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform float uTime;uniform vec2 uHill;uniform float uAmp;uniform float uRad;
uniform vec3 uBg;uniform vec3 uLine;uniform vec3 uAccent;
uniform float uDensity;uniform float uWidth;uniform float uEvery;uniform float uFill;
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy)*2.-1.;}
// gradient noise with a quintic fade: C2-smooth, so iso-lines have no kinks or grid bias
float gn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.);
float a=dot(hash2(i),f),b=dot(hash2(i+vec2(1.,0.)),f-vec2(1.,0.));
float c=dot(hash2(i+vec2(0.,1.)),f-vec2(0.,1.)),d=dot(hash2(i+vec2(1.,1.)),f-vec2(1.,1.));
return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
const mat2 R=mat2(1.62,1.18,-1.18,1.62);
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*gn(p);p=R*p+vec2(3.1,1.7);a*=.46;}return v;}
void main(){
vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
float t=uTime*.018;
vec2 s=p*.95;
vec2 q=vec2(fbm(s+vec2(0.,t)),fbm(s+vec2(5.2,1.3)-vec2(t*.8,0.)));
float h=fbm(s*.9+1.25*q+vec2(t*.3,-t*.2))*1.35;
vec2 d=p-uHill;
h+=uAmp*.4*exp(-dot(d,d)/(uRad*uRad));
float v=h*uDensity;
// euclidean gradient (not fwidth) keeps diagonal lines as wide as straight ones
float fw=max(length(vec2(dFdx(v),dFdy(v))),1e-5);
float k=floor(v+.5);
float dist=abs(v-k)/fw;
float n=max(uEvery,1.);
float m=mod(k,n);
float idx=uEvery>=1.?clamp(step(m,.5)+step(n-.5,m),0.,1.):0.;
float w=uWidth*mix(1.,2.2,idx);
float a=clamp(max(w,1.)*.5+.5-dist,0.,1.)*min(w,1.);
// where lines pile closer than a few pixels they melt into their average ink instead of moire
a=mix(a,clamp(w*fw,0.,1.),smoothstep(.18,.42,fw));
float lvl=clamp(floor(v)/uDensity/1.1+.5,0.,1.);
vec3 col=mix(uBg,uLine,uFill*.75*lvl);
col=mix(col,mix(uLine,uAccent,idx),a*mix(.78,1.,idx));
gl_FragColor=vec4(col,1.);
}`;

function rgb(hex: string): [number, number, number] {
  let h = (hex || "").replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [0, 0, 0] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function weakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || Boolean(nav.connection?.saveData);
}

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function ContourField({
  background = "#d9d9d9",
  line = "#111113",
  accent,
  density = 20,
  lineWidth = 1,
  indexEvery = 5,
  speed = 1,
  fill = 0.15,
  mouse = true,
  hill = 1,
  radius = 0.22,
  quality = "auto",
  children,
  className,
  style,
}: ContourFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // every look prop lives in a ref so changing it never rebuilds the GL context
  const look = useRef({ background, line, accent, density, lineWidth, indexEvery, speed, fill, mouse, hill, radius });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    look.current = { background, line, accent, density, lineWidth, indexEvery, speed, fill, mouse, hill, radius };
    // repaints the static frame under reduced motion (and is harmless while animating)
    redraw.current();
  }, [background, line, accent, density, lineWidth, indexEvery, speed, fill, mouse, hill, radius]);

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
    // no WebGL or no derivatives: the plain paper colour on the root stays
    if (!gl || !gl.getExtension("OES_standard_derivatives")) {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }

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
    const uRes = u("uRes");
    const uTime = u("uTime");
    const uHill = u("uHill");
    const uAmp = u("uAmp");
    const uRad = u("uRad");
    const uBg = u("uBg");
    const uLine = u("uLine");
    const uAccent = u("uAccent");
    const uDensity = u("uDensity");
    const uWidth = u("uWidth");
    const uEvery = u("uEvery");
    const uFill = u("uFill");

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lite = quality === "low" || (quality === "auto" && weakDevice());
    // lines are the whole picture, so render at device resolution, within a pixel budget
    const maxDpr = lite ? 1 : 2;
    const budget = lite ? 1.2e6 : 4e6;
    const frameMs = 1000 / (lite ? 30 : 60);
    let dpr = 1;
    let aspect = 1;

    // hill position in normalized box coords (-1..1, y down) and its strength, both on springs
    const hillState = { x: 0.35, y: -0.1, vx: 0, vy: 0, amp: 0, va: 0 };
    const pointer = { x: 0, y: 0, at: -1e9 };
    let clock = 0;
    let driftClock = 0;
    let lastNow = performance.now();

    // a slow wandering path for when nobody points (gallery cards have no pointer at all)
    const drift = (t: number) => ({
      x: 0.42 * Math.sin(t * 0.21 + 0.9) + 0.16 * Math.sin(t * 0.53 + 2.1),
      y: 0.3 * Math.sin(t * 0.17 + 2.6) + 0.12 * Math.cos(t * 0.41),
    });

    const step = (dt: number, now: number) => {
      const l = look.current;
      const live = l.mouse !== false && now - pointer.at < 2600;
      const target = live ? pointer : drift(driftClock);
      // slightly underdamped: the hill trails the cursor and settles with a soft overshoot
      const k = live ? 34 : 18;
      const c = 2 * Math.sqrt(k) * 0.82;
      hillState.vx += ((target.x - hillState.x) * k - hillState.vx * c) * dt;
      hillState.vy += ((target.y - hillState.y) * k - hillState.vy * c) * dt;
      hillState.x += hillState.vx * dt;
      hillState.y += hillState.vy * dt;
      const ka = 10;
      hillState.va += ((num(l.hill, 1) - hillState.amp) * ka - hillState.va * 2 * Math.sqrt(ka)) * dt;
      hillState.amp += hillState.va * dt;
    };

    const draw = () => {
      const l = look.current;
      gl.uniform3fv(uBg, rgb(l.background));
      gl.uniform3fv(uLine, rgb(l.line));
      gl.uniform3fv(uAccent, rgb(l.accent ?? l.line));
      gl.uniform1f(uDensity, Math.max(1, num(l.density, 20)));
      gl.uniform1f(uWidth, Math.max(0.1, num(l.lineWidth, 1)) * dpr);
      gl.uniform1f(uEvery, Math.max(0, Math.round(num(l.indexEvery, 5))));
      gl.uniform1f(uFill, Math.min(1, Math.max(0, num(l.fill, 0.15))));
      gl.uniform1f(uRad, Math.max(0.02, num(l.radius, 0.22)));
      gl.uniform1f(uAmp, hillState.amp);
      gl.uniform2f(uHill, hillState.x * 0.5 * aspect, -hillState.y * 0.5);
      gl.uniform1f(uTime, clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    redraw.current = draw;

    const resize = () => {
      const cw = Math.max(1, root.clientWidth);
      const ch = Math.max(1, root.clientHeight);
      dpr = Math.min(devicePixelRatio || 1, maxDpr);
      if (cw * ch * dpr * dpr > budget) dpr = Math.sqrt(budget / (cw * ch));
      const w = Math.max(1, Math.round(cw * dpr));
      const h = Math.max(1, Math.round(ch * dpr));
      aspect = cw / ch;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      draw();
    };

    const onMove = (e: PointerEvent) => {
      if (!look.current.mouse) return;
      const r = root.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      // only a pointer over the box (with a little margin) takes over the hill
      if (Math.abs(x) > 1.15 || Math.abs(y) > 1.15) return;
      pointer.x = x;
      pointer.y = y;
      pointer.at = performance.now();
    };

    let raf = 0;
    let last = 0;
    let onScreen = true;
    let visible = !document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < frameMs - 1) return;
      last = now;
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      clock += dt * num(look.current.speed, 1);
      driftClock += dt;
      step(dt, now);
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

    // the first frame already shows the hill in place, not growing from nothing
    hillState.amp = num(look.current.hill, 1);
    const p0 = drift(0);
    hillState.x = p0.x;
    hillState.y = p0.y;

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
    resize();
    start();

    return () => {
      stop();
      redraw.current = () => {};
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pointermove", onMove);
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
      style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background, ...style }}
    >
      <div ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
