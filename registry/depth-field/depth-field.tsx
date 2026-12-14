"use client";

import { useEffect, useRef, type CSSProperties, type RefObject } from "react";

/**
 * DepthField: scroll position is depth under water. Shallow is lit, with caustics and slanted light
 * shafts; deep fades to near-black. Suspended particles drift upward in three parallax layers and stretch
 * with scroll speed, so fast scrolling reads as motion through liquid. Meant as a background layer:
 * it fills its parent (put it in a fixed or sticky box to keep it behind a whole page).
 */
export type DepthFieldProps = {
  /** 0-1 depth override; otherwise read from the scroll position */
  progress?: number;
  /** scroll container to read depth from; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** water colour at the surface */
  shallow?: string;
  /** water colour halfway down */
  mid?: string;
  /** water colour at the bottom */
  deep?: string;
  /** tint of caustics, light shafts and shallow particles */
  light?: string;
  /** particle density multiplier, 0 hides them */
  particles?: number;
  /** render scale; the field is soft, so it renders small and the browser upscales it */
  resolution?: number;
  className?: string;
  style?: CSSProperties;
};

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime, uDepth, uVel, uDpr, uDensity;
uniform vec3 uShallow, uMid, uDeep, uLight;

float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}

float particles(vec2 px, float scale, float speed, float size){
  vec2 q=px/(scale*uDpr);
  // particles sink past you as you go down, plus their own slow rise
  q.y+=uTime*speed+uDepth*uRes.y/(scale*uDpr)*1.6;
  vec2 id=floor(q), f=fract(q)-.5;
  float n=h21(id);
  if(n<1.-.45*uDensity) return 0.;
  vec2 o=vec2(h21(id+3.1)-.5,h21(id+7.7)-.5)*.6;
  vec2 d=f-o;
  d.y/=1.+abs(uVel)*.035;
  float r=size*(.4+n*.6)/scale;
  return smoothstep(r,r*.3,length(d))*(.35+n*.65);
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 uv=px/uRes;
  float d=clamp(uDepth+uv.y*.10,0.,1.);
  vec3 col=mix(uShallow,uMid,smoothstep(0.,.35,d));
  col=mix(col,uDeep,smoothstep(.3,.8,d));

  float light=1.-smoothstep(0.,.45,d);
  vec2 q=px/uDpr*.006;
  float c=sin(q.x*1.7+q.y*.6+uTime*.5+sin(q.y*1.3-uTime*.4)*1.5)+sin(q.x*-.8+q.y*1.9-uTime*.6+sin(q.x*1.1+uTime*.3)*1.2);
  col+=uLight*pow(max(0.,c*.5),4.)*.12*light;
  float shaft=pow(max(0.,sin((uv.x+uv.y*.35)*9.+sin(uTime*.2)*.6)),12.)*(1.-uv.y)*light;
  col+=uLight*shaft*.07;

  float p=particles(px,46.,.35,5.)*.5+particles(px+vec2(91.,17.),23.,.6,3.2)*.35+particles(px+vec2(13.,57.),88.,.2,7.)*.25;
  col+=mix(uLight,vec3(.55),smoothstep(.2,.8,d))*p*(.55-d*.25);

  float vig=smoothstep(1.25,.35,length((uv-.5)*vec2(1.25,1.)));
  col*=.62+.38*vig;
  gl_FragColor=vec4(col,1.);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function rgb(c: string): [number, number, number] {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const g = cv.getContext("2d");
  if (!g) return [0, 0, 0];
  g.fillStyle = "#000";
  g.fillStyle = c;
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

export function DepthField({
  progress,
  root,
  shallow = "#2a2a2d",
  mid = "#121213",
  deep = "#040404",
  light = "#f2f2f2",
  particles = 1,
  resolution = 0.6,
  className,
  style,
}: DepthFieldProps) {
  const host = useRef<HTMLDivElement>(null);
  const prog = useRef<number | undefined>(progress);
  // colours and density are read every frame, so changing them never rebuilds the WebGL context
  const look = useRef({ shallow, mid, deep, light, particles });

  useEffect(() => {
    prog.current = progress;
    look.current = { shallow, mid, deep, light, particles };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    Object.assign(cv.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mk = (t: number, s: string) => {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      return sh;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, mk(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, mk(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("[DepthField]", gl.getProgramInfoLog(program));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(program, n);
    const uRes = u("uRes"), uTime = u("uTime"), uDepth = u("uDepth"), uVel = u("uVel"), uDpr = u("uDpr");
    const uShallow = u("uShallow"), uMid = u("uMid"), uDeep = u("uDeep"), uLight = u("uLight"), uDensity = u("uDensity");
    let lookKey = "";
    const applyLook = () => {
      const l = look.current;
      const k = `${l.shallow}|${l.mid}|${l.deep}|${l.light}|${l.particles}`;
      if (k === lookKey) return;
      lookKey = k;
      gl.uniform3fv(uShallow, rgb(l.shallow));
      gl.uniform3fv(uMid, rgb(l.mid));
      gl.uniform3fv(uDeep, rgb(l.deep));
      gl.uniform3fv(uLight, rgb(l.light));
      gl.uniform1f(uDensity, Math.max(0, Math.min(2, l.particles)));
    };
    el.appendChild(cv);

    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.25) * Math.max(0.2, Math.min(2, resolution));
      cv.width = Math.max(1, Math.round(el.clientWidth * dpr));
      cv.height = Math.max(1, Math.round(el.clientHeight * dpr));
      gl.viewport(0, 0, cv.width, cv.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    /** depth 0-1 and scroll position in px (for velocity) */
    const read = (): [number, number] => {
      const p = prog.current;
      const box = root?.current ?? null;
      const vpH = box ? box.clientHeight : innerHeight;
      if (typeof p === "number") return [clamp01(p), p * vpH * 4];
      if (box) return [box.scrollTop / Math.max(1, box.scrollHeight - box.clientHeight), box.scrollTop];
      return [scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), scrollY];
    };

    const t0 = performance.now();
    let lastY = read()[1], vel = 0, raf = 0, visible = true, shown = !document.hidden;
    const frame = () => {
      raf = 0;
      if (!visible || !shown) return;
      const [depth, y] = read();
      vel += (y - lastY - vel) * 0.18;
      lastY = y;
      applyLook();
      gl.uniform2f(uRes, cv.width, cv.height);
      gl.uniform1f(uTime, reduce ? 0 : (performance.now() - t0) / 1000);
      gl.uniform1f(uDepth, clamp01(depth));
      gl.uniform1f(uVel, reduce ? 0 : vel);
      gl.uniform1f(uDpr, dpr);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && visible && shown) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(el);
    const vis = () => {
      shown = !document.hidden;
      kick();
    };
    document.addEventListener("visibilitychange", vis);
    kick();

    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [root, resolution]);

  return (
    <div
      ref={host}
      aria-hidden="true"
      className={className}
      style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", background: deep, ...style }}
    />
  );
}

export { DepthGauge, type DepthGaugeProps, type DepthGaugeStop } from "./depth-gauge";
