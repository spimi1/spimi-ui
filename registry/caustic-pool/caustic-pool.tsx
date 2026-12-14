"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * CausticPool: the floor of a sunlit pool seen from straight above, in raw WebGL.
 * Caustics are computed, not faked: a dense mesh of light rays is refracted
 * through an analytic water surface (a sum of travelling waves plus ripple
 * rings) and splatted additively onto the floor. Each triangle's brightness is
 * the ratio of the area it started with to the area it lands on (from
 * screen-space derivatives), so where the surface focuses rays the triangles
 * collapse into thin, bright filaments that pinch and merge like real ones.
 * Drawn once per colour channel with a slightly different refraction strength
 * for the chromatic split. A second pass shades the floor (and optional tile
 * grid) seen through the same surface, so tiles and light wobble together.
 * Touching the water drops a ripple; when idle it drops its own.
 */
export type CausticPoolProps = {
  /** colour of the pool floor (hex) */
  floor?: string;
  /** colour of the caustic light (hex) */
  light?: string;
  /** brightness of the light lines */
  intensity?: number;
  /** size of the caustic pattern (1 = default, 2 = twice as large) */
  scale?: number;
  /** wave speed multiplier (0 freezes the water) */
  speed?: number;
  /** floor tile size in px; 0 hides the tile grid */
  tiles?: number;
  /** colour of the tile grout lines (hex) */
  tileColor?: string;
  /** chromatic split of the light lines, 0 = none */
  dispersion?: number;
  /** pointer and idle drops ripple the water */
  ripples?: boolean;
  /** "auto" detects weak devices; "low" uses a coarser ray mesh, lower resolution and 24 fps */
  quality?: "auto" | "high" | "low";
  /** content layered over the background */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const DROPS = 8;
const DROP_LIFE = 4.2;
// density written for flat water; 8-bit targets clip at 1/BASE times brighter
const BASE = 0.14;

// Water surface slope. Heights are a / k^2 per wave, so slope is (f / k) and
// curvature is f: with refraction depth 1, curvatures near 1 focus rays into folds.
const WATER = `
uniform float uTime;uniform vec4 uDrops[${DROPS}];uniform vec2 uView;uniform float uCell;
vec2 wv(vec2 p,float an,float k,float f,float ph){
vec2 d=vec2(cos(an),sin(an));
float th=dot(d,p)*k+uTime*.62*sqrt(k)+ph;
return d*(f/k)*cos(th);}
vec2 waves(vec2 p){
return wv(p,.3,5.1,.38,0.)+wv(p,2.7,6.3,.36,1.7)+wv(p,5.1,7.4,.34,4.2)+wv(p,1.2,8.9,.3,2.9)
+wv(p,3.6,5.7,.34,5.6)+wv(p,6.0,10.6,.25,.8)+wv(p,4.4,4.3,.3,3.3)+wv(p,1.9,12.2,.2,6.1)
+wv(p,.9,17.3,.14,2.2)+wv(p,4.0,21.1,.11,4.9)+wv(p,2.2,26.4,.08,1.3);}
// drops: a packet of rings (x, y in box uv, age in s, strength)
vec2 rings(vec2 p){
vec2 g=vec2(0.);
for(int i=0;i<${DROPS};i++){
vec4 dr=uDrops[i];
if(dr.w<=0.)continue;
vec2 v=p-(dr.xy-.5)*uView/uCell;
float r=length(v)+1e-4;
float x=r-dr.z*1.25;
float env=exp(-x*x*3.5);
// fades in, decays, spreads; the centre is held flat so the slope has no kink there
float s=dr.w*.026*exp(-dr.z*.7)*smoothstep(0.,.25,dr.z)*smoothstep(0.,.35,r)/sqrt(1.+r*1.4);
g+=v/r*s*env*(12.*cos(12.*x)-7.*x*sin(12.*x));}
return g;}
vec2 slope(vec2 p){return waves(p)+rings(p);}
`;

const PREC = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

// pass 1: refract a mesh of rays onto the floor
const RAY_VERT = `precision highp float;
attribute vec2 a;
${WATER}
uniform vec2 uMargin;uniform vec2 uRes;uniform float uDepth;
varying vec2 vO;
void main(){
vec2 uv=mix(-uMargin,1.+uMargin,a);
vec2 p=(uv-.5)*uView/uCell;
vec2 q=p-uDepth*slope(p);
vO=uv*uRes;
gl_Position=vec4((q*uCell/uView+.5)*2.-1.,0.,1.);
}`;

// brightness = source area per target pixel (in target pixels, so values stay near 1)
const RAY_FRAG = `#extension GL_OES_standard_derivatives : enable
${PREC}
varying vec2 vO;
void main(){
vec2 dx=dFdx(vO),dy=dFdy(vO);
float a=abs(dx.x*dy.y-dx.y*dy.x);
gl_FragColor=vec4(vec3(min(a,40.)*${BASE.toFixed(3)}),1.);
}`;

const QUAD_VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// pass 2: the floor seen through the surface, lit by the splatted light
const FLOOR_FRAG = `#extension GL_OES_standard_derivatives : enable
${PREC}
${WATER}
uniform sampler2D uTex;uniform vec2 uRes;uniform vec3 uFloor;uniform vec3 uLight;uniform vec3 uGrout;
uniform float uTiles;uniform float uInt;
vec3 dens(vec2 uv){return texture2D(uTex,uv).rgb*${(1 / BASE).toFixed(4)};}
void main(){
vec2 uv=gl_FragCoord.xy/uRes;
vec2 p=(uv-.5)*uView/uCell;
// the eye looks down through the same surface: the floor point it sees is shifted by the slope
vec2 rs=rings(p);
vec2 f=p+(waves(p)+rs)*.55;
vec2 fuv=f*uCell/uView+.5;
vec3 c=dens(fuv);
vec2 px=1.6/uRes;
vec3 glow=(dens(fuv+vec2(px.x,0.))+dens(fuv-vec2(px.x,0.))+dens(fuv+vec2(0.,px.y))+dens(fuv-vec2(0.,px.y))
+dens(fuv+px*2.)+dens(fuv-px*2.)+dens(fuv+vec2(px.x,-px.y)*2.)+dens(fuv+vec2(-px.x,px.y)*2.))*.125;
float grout=0.;
if(uTiles>.5){
vec2 tp=f*uCell/uTiles+.5;
vec2 d=abs(fract(tp)-.5);
vec2 w=fwidth(tp);
float lw=clamp(1.3/uTiles,.006,.08);
vec2 l=smoothstep(.5-lw-w,.5-lw+w,d);
grout=max(l.x,l.y);
}
vec3 alb=mix(uFloor,uGrout,grout);
// light on the floor: dim where rays spread, bright filaments where they focus
vec3 lit=clamp(c-.55,0.,8.);
vec3 core=pow(lit*.25,vec3(1.65));
vec3 halo=pow(clamp(glow-.7,0.,8.)*.16,vec3(1.6));
// a faint sheen where the ripples tilt the surface makes the rings readable
float sheen=pow(clamp(length(rs)*3.5,0.,1.),2.)*.28;
vec3 col=alb*(.82+.18*clamp(c,0.,2.))+uLight*uInt*((core*1.25+halo*.4+lit*.03)*(1.+grout*.6)+sheen);
float vig=smoothstep(1.35,.2,length((uv-.5)*vec2(uRes.x/uRes.y,1.)*.9));
col*=mix(.72,1.,vig);
col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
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

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function CausticPool({
  floor = "#111113",
  light = "#f4f4f5",
  intensity = 1,
  scale = 1,
  speed = 1,
  tiles = 0,
  tileColor = "#28282d",
  dispersion = 0.35,
  ripples = true,
  quality = "auto",
  children,
  className,
  style,
}: CausticPoolProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // live props sit in a ref so changing them never rebuilds the GL context
  const look = useRef({ floor, light, intensity, scale, speed, tiles, tileColor, dispersion, ripples });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    look.current = { floor, light, intensity, scale, speed, tiles, tileColor, dispersion, ripples };
    redraw.current();
  });

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
    // no WebGL or no derivatives: the CSS background on the root stays as the fallback
    if (!gl || !gl.getExtension("OES_standard_derivatives")) return;
    const uint32 = Boolean(gl.getExtension("OES_element_index_uint"));

    const shaders: WebGLShader[] = [];
    const build = (vsSrc: string, fsSrc: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [
        [gl.VERTEX_SHADER, vsSrc],
        [gl.FRAGMENT_SHADER, fsSrc],
      ] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        shaders.push(s);
      }
      gl.bindAttribLocation(p, 0, "a");
      gl.linkProgram(p);
      return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
    };
    const rayProg = build(RAY_VERT, RAY_FRAG);
    const floorProg = build(QUAD_VERT, FLOOR_FRAG);
    if (!rayProg || !floorProg) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    host.appendChild(canvas);

    const uniforms = (p: WebGLProgram, names: string[]) =>
      Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) as Record<string, WebGLUniformLocation | null>;
    const shared = ["uTime", "uDrops", "uView", "uCell", "uRes"];
    const ur = uniforms(rayProg, [...shared, "uMargin", "uDepth"]);
    const uf = uniforms(floorProg, [...shared, "uTex", "uFloor", "uLight", "uGrout", "uTiles", "uInt"]);

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const gridVerts = gl.createBuffer();
    const gridIdx = gl.createBuffer();
    let indexCount = 0;
    let indexType: number = gl.UNSIGNED_SHORT;
    gl.enableVertexAttribArray(0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lite = quality === "low" || (quality === "auto" && weakDevice());
    const resScale = lite ? 0.55 : 1;
    const maxPixels = lite ? 6e5 : 1.4e6;
    const maxGrid = lite ? 150 : uint32 ? 420 : 255;
    const frameMs = 1000 / (lite ? 24 : 40);

    let W = 1;
    let H = 1;
    let cssW = 1;
    let cssH = 1;
    let gridKey = "";

    // ~3 target pixels per mesh cell; folds need many rays per caustic cell to stay thin
    const buildGrid = (marginX: number, marginY: number) => {
      const nx = Math.max(48, Math.min(maxGrid, Math.round((W * (1 + 2 * marginX)) / 3)));
      const ny = Math.max(48, Math.min(maxGrid, Math.round((H * (1 + 2 * marginY)) / 3)));
      const key = `${nx}x${ny}`;
      if (key === gridKey) return;
      gridKey = key;
      const verts = new Float32Array((nx + 1) * (ny + 1) * 2);
      let o = 0;
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          verts[o++] = i / nx;
          verts[o++] = j / ny;
        }
      const count = (nx + 1) * (ny + 1);
      const big = count > 65535;
      const idx = big ? new Uint32Array(nx * ny * 6) : new Uint16Array(nx * ny * 6);
      o = 0;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i;
          const b = a + 1;
          const c = a + nx + 1;
          const d = c + 1;
          idx[o++] = a;
          idx[o++] = b;
          idx[o++] = c;
          idx[o++] = b;
          idx[o++] = d;
          idx[o++] = c;
        }
      gl.bindBuffer(gl.ARRAY_BUFFER, gridVerts);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      indexCount = idx.length;
      indexType = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    };

    // ring buffer of drops in box uv; ages are computed here so the shader never sees a big clock
    const drops = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, t: -1e9, s: 0 }));
    const dropData = new Float32Array(DROPS * 4);
    const addDrop = (x: number, y: number, s: number, now: number) => {
      // replace the drop with the least ripple left in it
      let best = 0;
      let bestLeft = Infinity;
      drops.forEach((d, i) => {
        const age = (now - d.t) / 1000;
        const left = age > DROP_LIFE ? 0 : d.s * Math.exp(-age * 0.85);
        if (left < bestLeft) {
          bestLeft = left;
          best = i;
        }
      });
      drops[best] = { x, y, t: now, s };
    };

    // start deep into the waves so the first frame is already developed
    let clock = 30;
    let lastNow = performance.now();

    const draw = (now: number) => {
      const l = look.current;
      clock += ((now - lastNow) / 1000) * num(l.speed, 1);
      lastNow = now;
      // the pattern tightens a little in small boxes so a card still shows a network, not two cells
      const fit = Math.max(0.62, Math.min(1, Math.min(cssW, cssH) / 700));
      const cell = 104 * fit * Math.max(0.2, num(l.scale, 1));
      drops.forEach((d, i) => {
        const age = (now - d.t) / 1000;
        const alive = l.ripples && age >= 0 && age < DROP_LIFE;
        dropData.set([d.x, d.y, age, alive ? d.s : 0], i * 4);
      });
      // rays from outside the box still land inside it
      const mx = (cell * 0.9) / cssW;
      const my = (cell * 0.9) / cssH;
      buildGrid(mx, my);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, W, H);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(rayProg);
      gl.uniform1f(ur.uTime, clock);
      gl.uniform4fv(ur.uDrops, dropData);
      gl.uniform2f(ur.uView, cssW, cssH);
      gl.uniform1f(ur.uCell, cell);
      gl.uniform2f(ur.uRes, W, H);
      gl.uniform2f(ur.uMargin, mx, my);
      gl.bindBuffer(gl.ARRAY_BUFFER, gridVerts);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const split = Math.max(0, Math.min(2, num(l.dispersion, 0))) * 0.07;
      if (split > 0.001) {
        // red bends least, blue most
        for (let ch = 0; ch < 3; ch++) {
          gl.colorMask(ch === 0, ch === 1, ch === 2, false);
          gl.uniform1f(ur.uDepth, 1 + (ch - 1) * split);
          gl.drawElements(gl.TRIANGLES, indexCount, indexType, 0);
        }
      } else {
        gl.colorMask(true, true, true, false);
        gl.uniform1f(ur.uDepth, 1);
        gl.drawElements(gl.TRIANGLES, indexCount, indexType, 0);
      }
      gl.disable(gl.BLEND);
      gl.colorMask(true, true, true, true);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.useProgram(floorProg);
      gl.uniform1f(uf.uTime, clock);
      gl.uniform4fv(uf.uDrops, dropData);
      gl.uniform2f(uf.uView, cssW, cssH);
      gl.uniform1f(uf.uCell, cell);
      gl.uniform2f(uf.uRes, W, H);
      gl.uniform3fv(uf.uFloor, rgb(l.floor));
      gl.uniform3fv(uf.uLight, rgb(l.light));
      gl.uniform3fv(uf.uGrout, rgb(l.tileColor));
      gl.uniform1f(uf.uTiles, Math.max(0, num(l.tiles, 0)));
      gl.uniform1f(uf.uInt, Math.max(0, num(l.intensity, 1)));
      gl.uniform1i(uf.uTex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      cssW = Math.max(1, root.clientWidth);
      cssH = Math.max(1, root.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let s = resScale * dpr;
      if (cssW * cssH * s * s > maxPixels) s = Math.sqrt(maxPixels / (cssW * cssH));
      W = Math.max(1, Math.round(cssW * s));
      H = Math.max(1, Math.round(cssH * s));
      canvas.width = W;
      canvas.height = H;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      draw(performance.now());
    };

    // pointer: a press drops a strong ripple, moving across the water trails light ones
    let lastActive = -1e9;
    let trail = { x: 0, y: 0, t: -1e9 };
    const local = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, w: r.width, h: r.height };
    };
    const onDown = (e: PointerEvent) => {
      if (!look.current.ripples || reduce) return;
      const p = local(e);
      const now = performance.now();
      addDrop(p.x, p.y, 1, now);
      lastActive = now;
      trail = { x: p.x, y: p.y, t: now };
    };
    const onMove = (e: PointerEvent) => {
      if (!look.current.ripples || reduce) return;
      const p = local(e);
      const now = performance.now();
      lastActive = now;
      if (trail.t < 0) trail = { x: p.x, y: p.y, t: now };
      const dist = Math.hypot((p.x - trail.x) * p.w, (p.y - trail.y) * p.h);
      if (dist > 70 && now - trail.t > 320) {
        addDrop(p.x, p.y, 0.6, now);
        trail = { x: p.x, y: p.y, t: now };
      }
    };

    // idle: the water drops its own ripples so it never looks still
    let nextAuto = performance.now() + 1200;
    const autoDrop = (now: number) => {
      if (!look.current.ripples || now < nextAuto) return;
      nextAuto = now + 1400 + Math.random() * 1600;
      if (now - lastActive < 3000) return;
      addDrop(0.14 + Math.random() * 0.72, 0.16 + Math.random() * 0.68, 0.55 + Math.random() * 0.45, now);
    };
    if (!reduce) {
      // one ring already spreading on the first frame
      const t0 = performance.now();
      addDrop(0.64, 0.58, 0.9, t0 - 400);
    }

    let raf = 0;
    let last = 0;
    let onScreen = true;
    let visible = !document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < frameMs) return;
      last = now;
      autoDrop(now);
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
    // when the loop is not running, prop changes still repaint the still frame
    redraw.current = () => {
      if (!raf) {
        lastNow = performance.now();
        draw(lastNow);
      }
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
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove, { passive: true });
    resize();
    start();

    return () => {
      stop();
      redraw.current = () => {};
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      gl.deleteBuffer(quad);
      gl.deleteBuffer(gridVerts);
      gl.deleteBuffer(gridIdx);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      gl.deleteProgram(rayProg);
      gl.deleteProgram(floorProg);
      shaders.forEach((s) => gl.deleteShader(s));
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
        touchAction: "pan-y",
        background: `radial-gradient(70% 60% at 50% 45%, color-mix(in oklab, ${light} 7%, transparent), transparent 70%), ${floor}`,
        ...style,
      }}
    >
      <div ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
