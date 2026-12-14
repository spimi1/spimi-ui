"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * TuringBloom: a living Gray-Scott reaction-diffusion background in raw WebGL2.
 * Two chemicals live in a half-float texture that is ping-ponged through a
 * simulation pass several times per frame, at a fraction of the screen
 * resolution. A display pass turns the second chemical into a crisp two-tone
 * pattern (anti-aliased iso line on a bicubic upsample) and lights its slope
 * for a soft embossed relief. A slow drifting field dissolves patches so the
 * pattern keeps regrowing; the pointer paints fresh chemical, and when nobody
 * draws a simulated hand does.
 */
export type TuringBloomPattern = "coral" | "spots" | "worms" | "waves";

export type TuringBloomProps = {
  /** colour behind the pattern (hex) */
  background?: string;
  /** colour of the pattern (hex) */
  ink?: string;
  /** feed/kill preset: "coral" labyrinth, "spots" dividing cells, "worms" loops that stretch into strands, "waves" travelling fronts */
  pattern?: TuringBloomPattern;
  /** size of the features; 1 ≈ 2.6 CSS px per simulation cell */
  scale?: number;
  /** simulation steps per second multiplier (0 freezes it) */
  speed?: number;
  /** embossed relief strength, 0 is flat two-tone */
  relief?: number;
  /** paint new growth with the pointer */
  mouse?: boolean;
  /** "auto" detects weak devices; "low" uses fewer steps and 1x pixels, "high" up to 2x pixels */
  quality?: "auto" | "high" | "low";
  /** content layered over the background */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

// feed, kill, display threshold
const PRESETS: Record<TuringBloomPattern, [number, number, number]> = {
  coral: [0.029, 0.057, 0.2],
  spots: [0.03, 0.062, 0.2],
  worms: [0.046, 0.0642, 0.2],
  waves: [0.014, 0.045, 0.17],
};

const MAX_SEEDS = 12;
const STEPS_PER_SEC = 540;

const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const NOISE = `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}`;

// state: x = 1 - u (kept near 0 where empty, where half floats are most precise), y = v,
// z = fresh paint (spared from dissolving), w = the visible brush trail, which thins into the pattern
const SIM = `#version 300 es
precision highp float;
uniform sampler2D uState;uniform vec2 uRes;uniform float uF;uniform float uK;uniform float uT;
uniform vec4 uSeg;uniform float uSegR;uniform vec4 uSeeds[${MAX_SEEDS}];
out vec4 o;${NOISE}
vec4 S(ivec2 c){return texelFetch(uState,clamp(c,ivec2(0),ivec2(uRes)-1),0);}
float blob(vec2 p,vec2 c,float r){return step(length(p-c),r*(.65+.7*n(p*.13+c)));}
void main(){
ivec2 c=ivec2(gl_FragCoord.xy);
vec4 s=S(c);
vec4 l=-s+.2*(S(c+ivec2(1,0))+S(c-ivec2(1,0))+S(c+ivec2(0,1))+S(c-ivec2(0,1)))
+.05*(S(c+ivec2(1,1))+S(c+ivec2(-1,1))+S(c+ivec2(1,-1))+S(c-ivec2(1,1)));
float a=s.x,v=s.y,u=1.-a,z=s.z,w=s.w;
// fields in cell units so holes keep their size in any box
vec2 p=gl_FragCoord.xy/100.;
float f=uF;
// a slow drifting field raises kill: patches dissolve, then regrow from their edges;
// z marks fresh paint, which is spared for a few seconds so new strokes can take root
float e=smoothstep(.66,.86,n(p+vec2(uT*.035,-uT*.02)+9.1))*(1.-smoothstep(.05,.35,z));
float k=uK+e*.022;
float r=u*v*v;
a+=l.x+r-f*a;
v+=.5*l.y+r-(f+k)*v;
z=max(0.,z-.0004);
w=max(0.,w+.1*l.w-.0007);
vec2 q=gl_FragCoord.xy;
float m=0.,zm=0.;
for(int i=0;i<${MAX_SEEDS};i++){if(uSeeds[i].z>0.){m=max(m,blob(q,uSeeds[i].xy,uSeeds[i].z));
zm=max(zm,smoothstep(uSeeds[i].z*3.,uSeeds[i].z*1.5,length(q-uSeeds[i].xy)));}}
if(uSegR>0.){vec2 ab=uSeg.zw-uSeg.xy;float t=clamp(dot(q-uSeg.xy,ab)/max(dot(ab,ab),1e-4),0.,1.);
float d=length(q-uSeg.xy-ab*t);
m=max(m,step(d,uSegR*(.7+.6*n(q*.21+uT))));zm=max(zm,smoothstep(uSegR*4.,uSegR*1.5,d));}
z=max(z,zm);
// a little grain breaks symmetry so blobs grow organically instead of in rings
if(m>0.){a=.5;v=.25+.06*(h(q+fract(uT)*91.7)-.5);w=1.;}
o=vec4(clamp(a,0.,1.),clamp(v,0.,1.),z,w);
}`;

const COPY = `#version 300 es
precision highp float;
uniform sampler2D uState;uniform vec2 uRes;uniform vec2 uOld;uniform float uZoom;out vec4 o;
// resize keeps the pattern anchored at the centre; a scale change zooms it about the centre
void main(){vec2 c=(gl_FragCoord.xy-.5*uRes)*uZoom+.5*uOld;
o=all(greaterThanEqual(c,vec2(0.)))&&all(lessThan(c,uOld))?texture(uState,c/uOld):vec4(0.);}`;

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uState;uniform vec2 uRes;uniform vec2 uSim;
uniform vec3 uBg;uniform vec3 uInk;uniform float uRelief;uniform float uTh;
out vec4 o;
float V(vec2 uv){vec4 s=texture(uState,uv);return max(s.y,s.w*(uTh+.2));}
// cubic B-spline from four bilinear taps: smooth iso lines instead of faceted ones
float cubic(vec2 uv){
vec2 t=uv*uSim-.5,f=fract(t),i=floor(t);
vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=(1.+3.*f+3.*f*f-3.*f*f*f)/6.,w3=f*f*f/6.;
vec2 g0=w0+w1,g1=w2+w3,h0=(w1/g0-1.+i+.5)/uSim,h1=(w3/g1+1.+i+.5)/uSim;
return g0.y*(g0.x*V(vec2(h0.x,h0.y))+g1.x*V(vec2(h1.x,h0.y)))+g1.y*(g0.x*V(vec2(h0.x,h1.y))+g1.x*V(vec2(h1.x,h1.y)));
}
float H(vec2 uv){return smoothstep(uTh-.1,uTh+.08,V(uv));}
void main(){
vec2 uv=gl_FragCoord.xy/uRes,px=1./uSim;
float v=cubic(uv);
float w=max(fwidth(v)*.85,.0015);
float t=smoothstep(uTh-w,uTh+w,v);
float hc=H(uv),hl=H(uv-vec2(px.x,0.)),hr=H(uv+vec2(px.x,0.)),hd=H(uv-vec2(0.,px.y)),hu=H(uv+vec2(0.,px.y));
vec3 nr=normalize(vec3((hl-hr)*1.7,(hd-hu)*1.7,1.));
vec3 L=normalize(vec3(-.55,.65,.8));
float dif=dot(nr,L)-L.z;
float spec=pow(max(dot(reflect(-L,nr),vec3(0.,0.,1.)),0.),26.);
// pattern a little toward the light casts a soft shadow onto the background
float sh=(H(uv+vec2(-1.6,1.6)*px)+H(uv+vec2(-3.,3.)*px))*.5;
vec3 ink=uInk*(1.+uRelief*(dif*1.15-.16*(1.-hc)))+uRelief*spec*.5;
vec3 bg=uBg*(1.-uRelief*.6*sh*(1.-t));
vec3 col=mix(bg,ink,t);
col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
o=vec4(col,1.);
}`;

function rgb(hex: string): [number, number, number] {
  let h = String(hex).replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [0, 0, 0] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function weakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || Boolean(nav.connection?.saveData);
}

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

export function TuringBloom({
  background = "#111113",
  ink = "#ececed",
  pattern = "coral",
  scale = 1,
  speed = 1,
  relief = 0.6,
  mouse = true,
  quality = "auto",
  children,
  className,
  style,
}: TuringBloomProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // live props sit in a ref so changing them never rebuilds the GL context
  const look = useRef({ background, ink, pattern, scale, speed, relief, mouse });
  // repaints colour/relief changes while the loop is idle (reduced motion, off screen)
  const repaint = useRef<(() => void) | null>(null);
  useEffect(() => {
    look.current = { background, ink, pattern, scale, speed, relief, mouse };
    repaint.current?.();
  });

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const lite = quality === "low" || (quality === "auto" && weakDevice());
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: lite ? "low-power" : "default",
    });
    // no WebGL2: the plain background on the root stays as the fallback
    if (!gl) return;
    const lose = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
    // half-float render targets are required; without them the static fallback stays
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) {
      lose();
      return;
    }

    const shaders: WebGLShader[] = [];
    const build = (frag: string) => {
      const prog = gl.createProgram()!;
      for (const [type, src] of [
        [gl.VERTEX_SHADER, VERT],
        [gl.FRAGMENT_SHADER, frag],
      ] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(prog, s);
        shaders.push(s);
      }
      gl.bindAttribLocation(prog, 0, "a");
      gl.linkProgram(prog);
      return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
    };
    const simProg = build(SIM);
    const copyProg = build(COPY);
    const showProg = build(SHOW);
    const progs = [simProg, copyProg, showProg];
    const cleanupGl = () => {
      progs.forEach((p) => p && gl.deleteProgram(p));
      shaders.forEach((s) => gl.deleteShader(s));
    };
    if (!simProg || !copyProg || !showProg) {
      cleanupGl();
      lose();
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    // one oversized triangle covers the target
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);

    const loc = (p: WebGLProgram) => (name: string) => gl.getUniformLocation(p, name);
    const us = loc(simProg);
    const uc = loc(copyProg);
    const ud = loc(showProg);
    const sim = {
      res: us("uRes"), f: us("uF"), k: us("uK"), t: us("uT"), seg: us("uSeg"), segR: us("uSegR"), seeds: us("uSeeds"),
    };
    const copy = { res: uc("uRes"), old: uc("uOld"), zoom: uc("uZoom") };
    const show = {
      res: ud("uRes"), sim: ud("uSim"), bg: ud("uBg"), ink: ud("uInk"), relief: ud("uRelief"), th: ud("uTh"),
    };
    for (const p of progs) {
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p!, "uState"), 0);
    }

    const makeTarget = (w: number, h: number): Target | null => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!ok) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        return null;
      }
      return { tex, fbo };
    };
    const dropTarget = (t: Target | null) => {
      if (!t) return;
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    };

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dprCap = lite ? 1 : 2;
    const maxCells = lite ? 90_000 : 260_000;
    const maxStepsPerFrame = lite ? 14 : 28;
    const frameMs = 1000 / 60;

    let simW = 0;
    let simH = 0;
    let simCell = 0;
    let src: Target | null = null;
    let dst: Target | null = null;
    let simTime = 0;
    let started = false;
    let dead = false;
    const seeds = new Float32Array(MAX_SEEDS * 4);
    const noSeeds = new Float32Array(MAX_SEEDS * 4);
    const seg = { on: false, ax: 0, ay: 0, bx: 0, by: 0, r: 0 };
    // feed/kill/threshold glide toward the preset so switching morphs the pattern
    const mix = [...PRESETS[look.current.pattern] ?? PRESETS.coral];

    const scatterSeeds = () => {
      seeds.fill(0);
      const count = Math.max(6, Math.min(MAX_SEEDS, Math.round((simW * simH) / 4200)));
      // jittered grid so the first frame is evenly alive, not clumped
      const cols = Math.ceil(Math.sqrt((count * simW) / simH));
      const rows = Math.ceil(count / cols);
      for (let i = 0; i < count; i++) {
        const cx = ((i % cols) + 0.2 + Math.random() * 0.6) / cols;
        const cy = (Math.floor(i / cols) + 0.2 + Math.random() * 0.6) / rows;
        seeds.set([cx * simW, cy * simH, 5 + Math.random() * 7, 0], i * 4);
      }
    };

    const step = (count: number) => {
      gl.useProgram(simProg);
      gl.viewport(0, 0, simW, simH);
      gl.uniform2f(sim.res, simW, simH);
      gl.uniform1f(sim.f, mix[0]);
      gl.uniform1f(sim.k, mix[1]);
      for (let i = 0; i < count; i++) {
        const first = i === 0;
        gl.uniform4fv(sim.seeds, first ? seeds : noSeeds);
        gl.uniform1f(sim.segR, first && seg.on ? seg.r : 0);
        if (first && seg.on) gl.uniform4f(sim.seg, seg.ax, seg.ay, seg.bx, seg.by);
        gl.uniform1f(sim.t, simTime);
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst!.fbo);
        gl.bindTexture(gl.TEXTURE_2D, src!.tex);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const t = src;
        src = dst;
        dst = t;
        // wrapped so the hash noise in the shader keeps its precision on long sessions
        simTime = (simTime + 1 / STEPS_PER_SEC) % 4000;
      }
      seeds.fill(0);
      seg.on = false;
    };

    // (re)size the simulation; an existing pattern is resampled instead of thrown away
    const fitSim = () => {
      const cw = root.clientWidth;
      const ch = root.clientHeight;
      if (!cw || !ch) return false;
      let cell = 2.6 * Math.max(0.3, Math.min(4, look.current.scale || 1));
      const cells = (cw / cell) * (ch / cell);
      if (cells > maxCells) cell *= Math.sqrt(cells / maxCells);
      const w = Math.max(8, Math.round(cw / cell));
      const h = Math.max(8, Math.round(ch / cell));
      if (w === simW && h === simH && src) return true;
      const a = makeTarget(w, h);
      const b = makeTarget(w, h);
      if (!a || !b) {
        dropTarget(a);
        dropTarget(b);
        // render targets refused from the start: drop the canvas, the CSS fallback shows
        if (!src) {
          dead = true;
          canvas.remove();
        }
        return false;
      }
      if (src) {
        gl.useProgram(copyProg);
        gl.viewport(0, 0, w, h);
        gl.uniform2f(copy.res, w, h);
        gl.uniform2f(copy.old, simW, simH);
        gl.uniform1f(copy.zoom, cell / simCell);
        gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      dropTarget(src);
      dropTarget(dst);
      src = a;
      dst = b;
      simW = w;
      simH = h;
      simCell = cell;
      return true;
    };

    const draw = () => {
      if (!src) return;
      const l = look.current;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(showProg);
      gl.uniform2f(show.res, canvas.width, canvas.height);
      gl.uniform2f(show.sim, simW, simH);
      gl.uniform3fv(show.bg, rgb(l.background));
      gl.uniform3fv(show.ink, rgb(l.ink));
      gl.uniform1f(show.relief, Math.max(0, Math.min(1.5, l.relief)));
      gl.uniform1f(show.th, mix[2]);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // first frame: seed organic blobs and run the chemistry ahead so it opens grown
    const warmUp = () => {
      if (started || !fitSim()) return false;
      started = true;
      const target = PRESETS[look.current.pattern] ?? PRESETS.coral;
      mix.splice(0, 3, ...target);
      scatterSeeds();
      step(reduce ? 2600 : lite ? 900 : 1300);
      return true;
    };

    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, dprCap);
      canvas.width = Math.max(1, Math.round(root.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(root.clientHeight * dpr));
      if (!started) warmUp();
      else fitSim();
      draw();
    };

    // pointer painting, in simulation cells
    const user = { x: 0, y: 0, px: 0, py: 0, has: false, fresh: false, last: -1e9 };
    const onMove = (e: PointerEvent) => {
      if (!look.current.mouse || reduce) return;
      const r = root.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = 1 - (e.clientY - r.top) / r.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        user.has = false;
        return;
      }
      if (!user.has) {
        user.px = x;
        user.py = y;
      }
      user.x = x;
      user.y = y;
      user.has = true;
      user.fresh = true;
      user.last = performance.now();
    };

    // a simulated hand draws short curved strokes when nobody else does
    const auto = { next: performance.now() + 900, t0: 0, dur: 0, sx: 0, sy: 0, ang: 0, len: 0, bend: 0, px: 0, py: 0, on: false };
    const autoPoint = (s: number) => {
      const dx = Math.cos(auto.ang);
      const dy = Math.sin(auto.ang);
      const off = Math.sin(s * Math.PI) * auto.bend;
      return [auto.sx + dx * auto.len * s - dy * off, auto.sy + dy * auto.len * s + dx * off];
    };
    const brush = (now: number) => {
      const r = 4.5;
      if (user.fresh) {
        user.fresh = false;
        seg.on = true;
        seg.ax = user.px * simW;
        seg.ay = user.py * simH;
        seg.bx = user.x * simW;
        seg.by = user.y * simH;
        seg.r = r;
        user.px = user.x;
        user.py = user.y;
        auto.on = false;
        return;
      }
      const idle = !look.current.mouse || now - user.last > 2500;
      if (!idle) return;
      if (!auto.on && now > auto.next) {
        auto.on = true;
        auto.t0 = now;
        auto.dur = 500 + Math.random() * 500;
        // path is laid out in height units so strokes stay round on wide boxes
        auto.sx = (0.1 + Math.random() * 0.8) * (simW / simH);
        auto.sy = 0.1 + Math.random() * 0.8;
        auto.ang = Math.random() * Math.PI * 2;
        auto.len = 0.12 + Math.random() * 0.16;
        auto.bend = (Math.random() - 0.5) * 0.18;
        [auto.px, auto.py] = autoPoint(0);
      }
      if (!auto.on) return;
      const s = Math.min(1, (now - auto.t0) / auto.dur);
      const [x, y] = autoPoint(s);
      seg.on = true;
      seg.ax = auto.px * simH;
      seg.ay = auto.py * simH;
      seg.bx = x * simH;
      seg.by = y * simH;
      seg.r = r;
      auto.px = x;
      auto.py = y;
      if (s >= 1) {
        auto.on = false;
        auto.next = now + 1400 + Math.random() * 1800;
      }
    };

    let raf = 0;
    let last = 0;
    let acc = 0;
    let onScreen = true;
    let visible = !document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < frameMs - 2) return;
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      const l = look.current;
      const target = PRESETS[l.pattern] ?? PRESETS.coral;
      for (let i = 0; i < 3; i++) mix[i] += (target[i] - mix[i]) * 0.04;
      if (!fitSim()) {
        if (dead) stop();
        return;
      }
      brush(now);
      acc += dt * STEPS_PER_SEC * Math.max(0, l.speed) * (lite ? 0.7 : 1);
      let n = Math.floor(acc);
      acc -= n;
      n = Math.min(n, maxStepsPerFrame);
      if (n === 0 && seg.on) n = 1;
      if (n > 0) step(n);
      draw();
    };
    const start = () => {
      if (!raf && onScreen && visible && !reduce && !dead) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    host.appendChild(canvas);
    repaint.current = () => {
      if (!raf) draw();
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
    const onLost = (e: Event) => {
      e.preventDefault();
      stop();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pointermove", onMove, { passive: true });
    resize();
    start();

    return () => {
      stop();
      repaint.current = null;
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pointermove", onMove);
      dropTarget(src);
      dropTarget(dst);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      cleanupGl();
      lose();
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
        background: `radial-gradient(70% 60% at 50% 45%, color-mix(in oklab, ${ink} 7%, transparent), transparent 70%), ${background}`,
        ...style,
      }}
    >
      <div ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
