"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * MetalFlow: a slow liquid-metal background in raw WebGL. Domain-warped fbm
 * (noise fed through noise, twice) gives the molten body; a sine of the field
 * makes the bands, and high powers of it give the specular sheen and the rare
 * sharp glints. The pointer nudges the second warp, so the flow leans toward
 * the cursor. Rendered at half resolution (or less on weak devices) and
 * capped at 30 fps: it is a background and should cost like one.
 */
export type MetalFlowProps = {
  /** base colour the metal sits in (hex) */
  background?: string;
  /** colour of the molten body (hex) */
  ink?: string;
  /** colour of the soft specular sheen (hex) */
  tint?: string;
  /** strength of the body against the background */
  contrast?: number;
  /** flow speed multiplier */
  speed?: number;
  /** follow the pointer */
  mouse?: boolean;
  /** "auto" detects weak devices; "low" renders at 35% and 24 fps, "high" at 50% and 30 fps */
  quality?: "auto" | "high" | "low";
  /** content layered over the background */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAG = `precision mediump float;
uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform vec3 uTint;uniform vec3 uBg;uniform vec3 uInk;uniform float uAmt;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
float t=uTime*.045;
vec2 q=vec2(fbm(p*1.3+vec2(t,-t)),fbm(p*1.3+vec2(4.1,-t*1.2)));
vec2 r=vec2(fbm(p*1.6+2.2*q+vec2(1.7,9.2)+t*1.4+uMouse*.18),fbm(p*1.6+2.2*q+vec2(8.3,2.8)-t));
float f=fbm(p*1.1+2.6*r);
float band=.5+.5*sin(f*8.+t*5.+r.x*3.);
float body=smoothstep(.2,.85,f);
float spec=pow(band,4.)*body;
float glint=pow(band,22.)*body;
vec3 col=mix(uBg,uInk,clamp(uAmt*body*(.05+.09*(1.-band)),0.,1.));
col=mix(col,uTint,clamp(uAmt*spec*body*.1,0.,1.));
col+=vec3(1.)*glint*.5;
float vig=smoothstep(1.45,.1,length(p*vec2(.8,1.15)));
col=mix(uBg,col,vig);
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

export function MetalFlow({
  background = "#0a0a0b",
  ink = "#f2f2f4",
  tint = "#d8dce2",
  contrast = 1,
  speed = 1,
  mouse = true,
  quality = "auto",
  children,
  className,
  style,
}: MetalFlowProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // colours live in a ref so changing them never rebuilds the GL context
  const look = useRef({ background, ink, tint, contrast, speed, mouse });
  useEffect(() => {
    look.current = { background, ink, tint, contrast, speed, mouse };
  });

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
    // no WebGL: the CSS gradient on the root stays as the fallback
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
    const uRes = u("uRes");
    const uTime = u("uTime");
    const uMouse = u("uMouse");
    const uTint = u("uTint");
    const uBg = u("uBg");
    const uInk = u("uInk");
    const uAmt = u("uAmt");

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lite = quality === "low" || (quality === "auto" && weakDevice());
    const scale = lite ? 0.35 : 0.5;
    const frameMs = 1000 / (lite ? 24 : 30);
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    // start deep into the flow so the first frame is already developed
    let clock = 40;
    let lastNow = performance.now();

    const draw = (now: number) => {
      const l = look.current;
      clock += ((now - lastNow) / 1000) * l.speed;
      lastNow = now;
      gl.uniform3fv(uBg, rgb(l.background));
      gl.uniform3fv(uInk, rgb(l.ink));
      gl.uniform3fv(uTint, rgb(l.tint));
      gl.uniform1f(uAmt, l.contrast);
      gl.uniform1f(uTime, clock);
      gl.uniform2f(uMouse, pointer.x, -pointer.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const w = Math.max(1, Math.round(root.clientWidth * scale));
      const h = Math.max(1, Math.round(root.clientHeight * scale));
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      draw(performance.now());
    };

    const onMove = (e: PointerEvent) => {
      if (!look.current.mouse) return;
      const r = root.getBoundingClientRect();
      pointer.tx = Math.max(-1.5, Math.min(1.5, ((e.clientX - r.left) / r.width) * 2 - 1));
      pointer.ty = Math.max(-1.5, Math.min(1.5, ((e.clientY - r.top) / r.height) * 2 - 1));
    };

    let raf = 0;
    let last = 0;
    let onScreen = true;
    let visible = !document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < frameMs) return;
      last = now;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      draw(now);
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
    resize();
    start();

    return () => {
      stop();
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
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: `radial-gradient(60% 55% at 45% 40%, color-mix(in oklab, ${ink} 9%, transparent), transparent 70%), ${background}`,
        ...style,
      }}
    >
      <div ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
