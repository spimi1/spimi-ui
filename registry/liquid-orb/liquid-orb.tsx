"use client";

import { useEffect, useId, useRef, type CSSProperties, type RefObject } from "react";

/**
 * LiquidOrb: one drop of liquid metal that travels through the page.
 *
 * It docks on elements marked `data-orb` (diameter = the element's width, capped by `maxSize`),
 * picking the one nearest the middle of the viewport (or of the `root` scroll container).
 * In flight it stretches along its velocity like a drop of mercury, docked it wobbles slowly.
 *
 * Anchor attributes:
 *   data-orb                   a docking spot
 *   data-orb-on="0"            temporarily ignore this spot
 *   data-orb-warm="1"          turn into a glowing sun (warmColor) while docked here
 *   data-orb-priority="1"      wins once the scroll reaches the end
 *   data-orb-horizon="<id>"    hide everything below the top edge of #id (a sun rising out of the ground)
 *   data-orb-wall="<id>"       cut the drop flat against #id ...
 *   data-orb-wall-axis="x|y"   ... its left edge (x) or its top edge (y); the drop stays right of / below it
 *
 * Shaded in a fragment shader (raw WebGL, no deps). Without WebGL a CSS chrome gradient stands in.
 */
export type LiquidOrbProps = {
  /** scroll container holding the anchors; defaults to the window. With a root, render the orb in a
   *  position:relative box that covers the container (e.g. its sibling) so it is clipped to it */
  root?: RefObject<HTMLElement | null>;
  /** largest docked diameter in px */
  maxSize?: number;
  /** tint multiplied into the mirror-like metal */
  tint?: string;
  /** colour of the sun mode (data-orb-warm) */
  warmColor?: string;
  /** spring stiffness of the flight */
  stiffness?: number;
  /** spring damping of the flight (lower = more overshoot) */
  damping?: number;
  /** how much the drop stretches along its velocity (0 = stays round) */
  stretch?: number;
  zIndex?: number;
  className?: string;
  style?: CSSProperties;
};

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uR;uniform vec2 uVel;uniform float uT;uniform float uWarm;uniform float uWob;
uniform float uClip;uniform float uWallX;uniform float uWallY;uniform vec3 uTint;uniform vec3 uSun;uniform float uStretch;
// a studio environment: bright sky, dark horizon band, a floor bounce and two soft-box highlights
float env(vec3 r){
  float sky=smoothstep(-0.05,0.55,r.y);
  float e=0.10+0.82*sky;
  e-=0.32*exp(-pow((r.y-0.02)*9.,2.));
  e+=0.22*smoothstep(-0.15,-0.95,r.y);
  e+=1.1*pow(max(dot(r,normalize(vec3(-0.55,0.62,0.55))),0.),36.);
  e+=0.45*pow(max(dot(r,normalize(vec3(0.75,0.25,0.6))),0.),18.);
  e+=0.06*sin(r.x*7.+uT*0.9+r.y*3.);
  return e;
}
void main(){
  vec2 q=gl_FragCoord.xy-0.5*uRes;
  float sp=length(uVel)*uStretch;
  vec2 d=sp>0.001?uVel/length(uVel):vec2(1.,0.);
  // stretch along the velocity, squeeze across it (area kept)
  float k=1.+min(sp*0.035,0.75);
  float a=dot(q,d);vec2 o=q-a*d;
  vec2 s=d*(a/k)+o*sqrt(k);
  float ang=atan(s.y,s.x);
  float r=uR*(1.+uWob*(1.-0.85*uWarm)*(0.02*sin(ang*3.+uT*1.7)+0.011*sin(ang*5.-uT*2.3))+min(sp*0.002,0.04)*sin(ang*2.+uT*4.));
  float l=length(s);
  float alpha=clamp(r-l+0.75,0.,1.);
  // below the horizon (canvas px from the top) the sun is hidden: it rises out of the ground
  float hz=clamp(uClip-(uRes.y-gl_FragCoord.y)+0.5,0.,1.);
  alpha*=hz;
  // a wall it can't pass: the drop is cut flat against it
  alpha*=clamp(gl_FragCoord.x-uWallX+0.5,0.,1.);
  alpha*=clamp((uRes.y-gl_FragCoord.y)-uWallY+0.5,0.,1.);
  if(alpha<=0.){
    // the sun glows past its edge (premultiplied), still hidden by the horizon
    float halo=uWarm*0.32*exp(-max(l-r,0.)/(0.32*r))*hz;
    // fade out before the canvas border so a stretched sun never shows the square
    vec2 e2=min(gl_FragCoord.xy,uRes-gl_FragCoord.xy);
    halo*=smoothstep(0.,0.14*uRes.y,min(e2.x,e2.y));
    gl_FragColor=vec4(uSun*halo,halo);
    return;
  }
  vec2 nn=s/r;float z=sqrt(max(0.,1.-dot(nn,nn)));
  vec3 n=normalize(vec3(nn,z));
  vec3 refl=reflect(vec3(0.,0.,-1.),n);
  float c=env(refl);
  c+=0.35*pow(1.-z,3.);
  vec3 col=vec3(c)*uTint;
  // as the sun it glows instead of mirroring: flatter, warm core, bright rim
  float glow=0.78+0.28*z+0.25*pow(1.-z,2.);
  vec3 sunc=uSun*glow+vec3(0.18)*pow(max(dot(n,normalize(vec3(-0.4,0.5,0.75))),0.),12.);
  col=mix(col,sunc,uWarm);
  gl_FragColor=vec4(col*alpha,alpha);
}`;

const PAD = 2.3; // canvas side = maxSize * PAD (room to stretch)

function rgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

type Target = { x: number; y: number; size: number; warm: number; clip: number | null; wx: number | null; wy: number | null };

export function LiquidOrb({
  root,
  maxSize = 180,
  tint = "#faf9f6",
  warmColor = "#ff9f43",
  stiffness = 170,
  damping = 21,
  stretch = 1,
  zIndex = 30,
  className,
  style,
}: LiquidOrbProps) {
  const layer = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const side = maxSize * PAD;
  // look and feel are read every frame, so changing them never rebuilds the WebGL context
  const live = useRef({ tint, warmColor, stiffness, damping, stretch });
  const wake = useRef(() => {});
  useEffect(() => {
    live.current = { tint, warmColor, stiffness, damping, stretch };
    wake.current();
  });

  useEffect(() => {
    const ly = layer.current!;
    const el = wrap.current!;
    const fb = fallback.current!;
    // a fresh canvas per mount: a context lost on unmount is never reused (Strict Mode remounts)
    const cv = document.createElement("canvas");
    cv.style.cssText = "display:block;width:100%;height:100%";
    el.prepend(cv);
    fb.style.display = "";
    const box = root?.current ?? null;
    const scope: ParentNode = box ?? document;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(side * dpr);
    cv.height = Math.round(side * dpr);

    const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    let prog: WebGLProgram | null = null;
    let buf: WebGLBuffer | null = null;
    const shaders: WebGLShader[] = [];
    const U: Record<string, WebGLUniformLocation | null> = {};
    if (gl) {
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        shaders.push(s);
        return s;
      };
      prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) prog = null;
    }
    if (gl && prog) {
      gl.useProgram(prog);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const u of ["uRes", "uR", "uVel", "uT", "uWarm", "uWob", "uClip", "uWallX", "uWallY", "uTint", "uSun", "uStretch"])
        U[u] = gl.getUniformLocation(prog, u);
      gl.uniform2f(U.uRes, cv.width, cv.height);
      fb.style.display = "none";
    } else {
      cv.remove();
    }

    const st = { x: 0, y: 0, size: 0, vx: 0, vy: 0, vs: 0, warm: 0, started: false };
    let raf = 0;
    let last = performance.now();
    let running = false;
    let onScreen = true;

    const viewport = () => (box ? box.getBoundingClientRect() : { top: 0, left: 0, width: innerWidth, height: innerHeight, bottom: innerHeight });
    const atEnd = () =>
      box
        ? box.scrollTop + box.clientHeight >= box.scrollHeight - 4
        : scrollY + innerHeight >= document.documentElement.scrollHeight - 4;

    // everything is measured in the layer's own coordinates, so it works fixed or inside a box
    const target = (lr: DOMRect): Target | null => {
      const vp = viewport();
      const mid = vp.top + vp.height / 2;
      const end = atEnd();
      let best: Target | null = null;
      let bestD = Infinity;
      scope.querySelectorAll<HTMLElement>("[data-orb]").forEach((a) => {
        if (a.dataset.orbOn === "0") return;
        const r = a.getBoundingClientRect();
        if (r.width === 0 || r.bottom < vp.top - vp.height * 0.15 || r.top > vp.top + vp.height * 1.15) return;
        const cy = r.top + r.height / 2;
        const d = Math.abs(cy - mid) - (end && a.dataset.orbPriority === "1" ? vp.height : 0);
        if (d >= bestD) return;
        bestD = d;
        const hz = a.dataset.orbHorizon ? document.getElementById(a.dataset.orbHorizon)?.getBoundingClientRect().top ?? null : null;
        const wall = a.dataset.orbWall ? document.getElementById(a.dataset.orbWall)?.getBoundingClientRect() : undefined;
        best = {
          x: r.left + r.width / 2 - lr.left,
          y: cy - lr.top,
          size: Math.min(maxSize, r.width),
          warm: a.dataset.orbWarm === "1" ? 1 : 0,
          clip: hz != null ? hz - lr.top : null,
          wx: wall && a.dataset.orbWallAxis === "x" ? wall.left - lr.left : null,
          wy: wall && a.dataset.orbWallAxis === "y" ? wall.top - lr.top : null,
        };
      });
      return best;
    };

    let colors = "";
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { tint: tn, warmColor: wc, stiffness: k, damping: c, stretch: sx } = live.current;
      const t = target(ly.getBoundingClientRect());
      const tx = t ? t.x : st.x;
      const ty = t ? t.y : st.y;
      const ts = t ? t.size : 0;
      if (!st.started && t) Object.assign(st, { x: tx, y: ty, size: ts, started: true });
      if (reduce) {
        st.x = tx;
        st.y = ty;
        st.size = ts;
        st.vx = st.vy = 0;
      } else {
        // semi-implicit spring: snappy, with a little overshoot
        st.vx += (k * (tx - st.x) - c * st.vx) * dt;
        st.vy += (k * (ty - st.y) - c * st.vy) * dt;
        st.vs += (240 * (ts - st.size) - 26 * st.vs) * dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.size = Math.max(0, st.size + st.vs * dt);
      }
      st.warm += ((t?.warm ?? st.warm) - st.warm) * Math.min(1, dt * 4);

      el.style.transform = `translate3d(${(st.x - side / 2).toFixed(2)}px, ${(st.y - side / 2).toFixed(2)}px, 0)`;
      el.style.opacity = st.size < 1 ? "0" : "1";
      el.style.setProperty("--orb-size", `${st.size}px`);

      if (gl && prog && st.size >= 1) {
        if (colors !== tn + wc) {
          colors = tn + wc;
          gl.uniform3f(U.uTint, ...rgb(tn));
          gl.uniform3f(U.uSun, ...rgb(wc));
        }
        gl.uniform1f(U.uStretch, sx);
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(U.uR, (st.size / 2) * dpr);
        // velocity in px per frame-ish, canvas space (y up)
        gl.uniform2f(U.uVel, (st.vx / 60) * dpr, (-st.vy / 60) * dpr);
        gl.uniform1f(U.uT, now / 1000);
        gl.uniform1f(U.uWarm, st.warm);
        gl.uniform1f(U.uWob, reduce ? 0 : 1);
        const top = st.y - side / 2;
        const left = st.x - side / 2;
        gl.uniform1f(U.uClip, t?.clip != null ? (t.clip - top) * dpr : 1e6);
        gl.uniform1f(U.uWallX, t?.wx != null ? (t.wx - left) * dpr : -1e6);
        gl.uniform1f(U.uWallY, t?.wy != null ? (t.wy - top) * dpr : -1e6);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      // nothing docked in view and the drop has shrunk away, or reduced motion settled: sleep
      const settled = reduce || (!t && st.size < 0.5 && Math.abs(st.vs) < 0.5);
      if (settled || !onScreen) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (running || document.hidden || !onScreen) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      running = false;
    };
    kick();
    wake.current = kick;

    const vis = () => (document.hidden ? stop() : kick());
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) kick();
      else stop();
    });
    io.observe(ly);
    const ro = new ResizeObserver(kick);
    ro.observe(ly);
    const mo = new MutationObserver(kick);
    mo.observe(box ?? document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-orb", "data-orb-on", "data-orb-warm"] });
    const scroller: HTMLElement | Window = box ?? window;
    document.addEventListener("visibilitychange", vis);
    scroller.addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick);
    return () => {
      wake.current = () => {};
      stop();
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", vis);
      scroller.removeEventListener("scroll", kick);
      removeEventListener("resize", kick);
      if (gl) {
        if (buf) gl.deleteBuffer(buf);
        if (prog) gl.deleteProgram(prog);
        shaders.forEach((s) => gl.deleteShader(s));
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      cv.remove();
    };
  }, [root, side, maxSize]);

  return (
    <div
      ref={layer}
      aria-hidden="true"
      className={className}
      style={{ position: root ? "absolute" : "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex, ...style }}
    >
      <div ref={wrap} style={{ position: "absolute", left: 0, top: 0, width: side, height: side, opacity: 0, willChange: "transform" }}>
        {/* no-WebGL stand-in: a chrome ball sized by --orb-size */}
        <div
          ref={fallback}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "var(--orb-size, 0px)",
            height: "var(--orb-size, 0px)",
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            background: `radial-gradient(circle at 34% 28%, #fff 0 8%, ${tint} 22%, #8a8a88 52%, #1d1d1f 70%, #b9b9b6 92%)`,
          }}
        />
      </div>
    </div>
  );
}

export type OrbKnockProps = {
  /** "x": a vertical line, the drop knocks on it from the right; "y": a horizontal line, knocked from below */
  axis?: "x" | "y";
  /** knocks per visit */
  knocks?: number;
  /** seconds between knocks */
  every?: number;
  /** resting distance between the line and the drop's centre, px */
  distance?: number;
  /** size of the docking spot (the drop's diameter here), px */
  size?: number;
  color?: string;
  /** scroll container, for the in-view check */
  root?: RefObject<HTMLElement | null>;
  className?: string;
  style?: CSSProperties;
};

/**
 * OrbKnock: a line the drop can't cross. When it scrolls into view, the docked drop knocks on it a few
 * times (fast in, flattened against the line by the orb's wall clip, springy bounce back) and the line
 * flinches at every hit. Place it like any block; it is its own docking spot.
 */
export function OrbKnock({
  axis = "x",
  knocks = 3,
  every = 0.55,
  distance = 64,
  size = 64,
  color = "currentColor",
  root,
  className,
  style,
}: OrbKnockProps) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const spot = useRef<HTMLSpanElement>(null);
  const lineId = `orb-wall-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;

  useEffect(() => {
    const b = box.current!;
    const ln = line.current!;
    const sp = spot.current!;
    const hit = size * 0.16; // less than the radius, so the drop is pressed flat
    const place = (g: number, f: number) => {
      if (axis === "x") {
        sp.style.left = `calc(50% + ${g}px)`;
        ln.style.transform = `translateX(${-f * 6}px)`;
      } else {
        sp.style.top = `calc(50% + ${g}px)`;
        ln.style.transform = `translateY(${-f * 6}px)`;
      }
      ln.style.opacity = String(0.16 + 0.74 * f);
    };
    place(distance, 0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      const t0 = performance.now();
      let g = distance;
      let v = 0;
      let flashAt = -1e9;
      let mode: "in" | "hold" | "back" = "back";
      let from = distance;
      let modeAt = 0;
      let k = 0;
      let last = t0;
      const step = (now: number) => {
        const t = (now - t0) / 1000;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (k < knocks && t >= k * every) {
          k++;
          mode = "in";
          from = g;
          modeAt = t;
        }
        if (mode === "in") {
          // ease-in: accelerates into the line
          const u = Math.min(1, (t - modeAt) / 0.13);
          g = from + (hit - from) * u * u * u;
          if (u >= 1) {
            mode = "hold";
            modeAt = t;
            flashAt = t;
            v = 0;
          }
        } else if (mode === "hold") {
          // hold the contact a beat so the drop (on its own spring) presses flat
          if (t - modeAt > 0.14) mode = "back";
        } else {
          v += (300 * (distance - g) - 14 * v) * dt;
          g += v * dt;
        }
        const f = Math.max(0, 1 - (t - flashAt) / 0.4);
        place(g, f * f);
        const done = k >= knocks && mode === "back" && Math.abs(distance - g) < 0.05 && Math.abs(v) < 0.05 && f === 0;
        if (done) place(distance, 0);
        else raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) run();
      },
      { root: root?.current ?? null, threshold: 0.5 },
    );
    io.observe(b);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [axis, knocks, every, distance, size, root]);

  const vertical = axis === "x";
  return (
    <div
      ref={box}
      aria-hidden="true"
      className={className}
      style={{ position: "relative", width: "100%", height: 220, ...style }}
    >
      <span
        ref={line}
        id={lineId}
        style={{
          position: "absolute",
          background: color,
          opacity: 0.16,
          ...(vertical ? { left: "50%", top: 0, bottom: 0, width: 1 } : { top: "50%", left: 0, right: 0, height: 1 }),
        }}
      />
      <span
        ref={spot}
        data-orb=""
        data-orb-wall={lineId}
        data-orb-wall-axis={axis}
        style={{
          position: "absolute",
          width: size,
          height: size,
          transform: "translate(-50%, -50%)",
          ...(vertical ? { top: "50%", left: `calc(50% + ${distance}px)` } : { left: "50%", top: `calc(50% + ${distance}px)` }),
        }}
      />
    </div>
  );
}
