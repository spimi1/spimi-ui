"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode, type RefObject } from "react";

/**
 * Submerged: a headline half under a liquid surface. The real heading is laid out in HTML (so it stays
 * accessible and styled by CSS), then painted into a texture; a fullscreen shader splits it at a moving
 * surface. Above it the letters are plain; below they refract, take the liquid's colour and are mirrored
 * on the underside of the surface. The surface climbs the walls (meniscus), tilts against pointer motion,
 * catches a glare under the cursor, and a click drops a droplet that falls and rings the surface.
 * Scroll (or the `progress` prop) moves the level: "drain" floods the headline, "fill" empties the box.
 */
export type SubmergedProps = {
  /** headline lines, each drawn on its own row */
  lines?: string[];
  /** element used for the headline */
  as?: ElementType;
  /** "drain": progress raises the liquid over the headline; "fill": progress sinks it out of the box */
  mode?: "drain" | "fill";
  /** resting surface height: "auto" crosses the last headline line, or a 0-1 share of the box height */
  level?: number | "auto";
  /** 0-1 override for the scroll-driven level; 0 is the resting level */
  progress?: number;
  /** scroll container that drives the level; defaults to the window */
  root?: RefObject<HTMLElement | null>;
  /** fit every line to the box width (one shared size on narrow boxes) */
  fit?: boolean;
  /** headline font-family (any loaded CSS font) */
  fontFamily?: string;
  fontWeight?: number | string;
  letterSpacing?: string;
  lineHeight?: number;
  /** colour above the surface */
  background?: string;
  /** headline colour above the surface */
  ink?: string;
  /** liquid colour just under the surface */
  liquid?: string;
  /** liquid colour at the bottom */
  deep?: string;
  /** pointer tilt, glare, ripples and click droplets */
  interactive?: boolean;
  /** when nobody touches it: the glare drifts and droplets fall on their own */
  idle?: boolean;
  /** extra style for the headline element (padding, alignment) */
  headlineStyle?: CSSProperties;
  className?: string;
  style?: CSSProperties;
  /** content laid over the liquid, pushed to the bottom of the box */
  children?: ReactNode;
};

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `
precision highp float;
uniform sampler2D uText;
uniform vec2 uRes;
uniform float uTime, uLevel, uDpr, uTilt, uGlare;
uniform vec3 uBg, uInk, uLiq, uDeep;
uniform vec4 uRip[8];
uniform vec4 uDrop[4];

float hash(float n){return fract(sin(n)*43758.5453);}
vec3 lift(float k){return mix(uLiq,vec3(1.),k);}

float surface(float x){
  float t=uTime;
  float h=uLevel
    +sin(x*.0042/uDpr+t*.9)*7.*uDpr
    +sin(x*.0113/uDpr-t*1.7)*3.2*uDpr
    +sin(x*.021/uDpr+t*2.6)*1.2*uDpr
    +uTilt*(x-uRes.x*.5)
    -16.*uDpr*(exp(-x/(30.*uDpr))+exp(-(uRes.x-x)/(30.*uDpr)));
  for(int i=0;i<8;i++){
    vec4 r=uRip[i];
    float age=t-r.y;
    if(r.z<=0.||age<0.||age>5.)continue;
    float d=abs(x-r.x);
    float front=age*420.*uDpr;
    float env=exp(-age*1.1)*exp(-d/(520.*uDpr))*smoothstep(front+60.*uDpr,front-60.*uDpr,d);
    h+=sin(d*.035/uDpr-age*9.)*r.z*16.*uDpr*env;
  }
  return h;
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  float h=surface(px.x);
  vec2 uv=px/uRes;
  float depth=px.y-h;
  vec3 col;

  if(depth<0.){
    float a=texture2D(uText,uv).a;
    vec3 bg=uBg+vec3(.025)*(1.-uv.y);
    float rim=exp(depth/(14.*uDpr))*.55;
    col=mix(bg,uInk,a)+uLiq*rim*.35;
  }else{
    // refraction grows with depth
    float k=1.+depth/(240.*uDpr);
    vec2 off=vec2(
      sin(px.y*.031/uDpr+uTime*2.1)*3.5+sin(px.x*.017/uDpr-uTime*1.3)*2.,
      cos(px.x*.024/uDpr+uTime*1.7)*2.5
    )*uDpr*k;
    float a=texture2D(uText,(px+off)/uRes).a;
    float g=clamp(depth/(uRes.y-uLevel+1.),0.,1.);
    vec3 liquid=mix(uLiq,uDeep,pow(g,.7));
    vec2 q=px/uDpr*.012;
    float c=sin(q.x*1.7+q.y*.6+uTime*.7+sin(q.y*1.3-uTime*.5)*1.5)
           +sin(q.x*-.8+q.y*1.9-uTime*.9+sin(q.x*1.1+uTime*.4)*1.2)
           +sin(q.x*1.2-q.y*1.4+uTime*.6);
    float caust=pow(max(0.,c/3.),3.)*.22*(1.-g);
    // the headline mirrored on the underside of the surface
    float refl=texture2D(uText,vec2(px.x+off.x*1.6,h-depth*1.08+off.y*2.)/uRes).a;
    col=liquid+caust+lift(.72)*a*.42*(1.-g*.6)+lift(.86)*refl*.22*exp(-depth/(110.*uDpr));
    for(int i=0;i<14;i++){
      float fi=float(i);
      float sp=(40.+hash(fi)*70.)*uDpr;
      float bx=hash(fi*7.1)*uRes.x+sin(uTime*1.3+fi)*8.*uDpr;
      float span=max(1.,uRes.y-h);
      float by=uRes.y-mod(uTime*sp+hash(fi*3.3)*span,span);
      float r=(1.5+hash(fi*5.7)*3.)*uDpr;
      float b=smoothstep(r,r-1.2*uDpr,length(px-vec2(bx,by)));
      col+=lift(.8)*b*.35*smoothstep(0.,40.*uDpr,by-h);
    }
  }
  for(int i=0;i<4;i++){
    vec4 dr=uDrop[i];
    float tt=uTime-dr.z;
    if(dr.w<=0.||tt<0.||tt>3.)continue;
    float y=dr.y+.5*2600.*uDpr*tt*tt;
    float sx=surface(dr.x);
    if(y>=sx)continue;
    // the droplet stretches upward with its speed
    float v=2600.*uDpr*tt;
    vec2 dd=px-vec2(dr.x,y);
    dd.y=dd.y>0.?dd.y:dd.y/(1.+v/(900.*uDpr));
    float r=5.5*uDpr;
    float body=smoothstep(r,r-1.3*uDpr,length(dd));
    col=mix(col,lift(.38),body*.95);
    col+=vec3(1.)*smoothstep(r*.45,0.,length(dd-vec2(-1.6,-1.8)*uDpr))*body*.6;
  }
  col+=lift(.92)*exp(-abs(depth)/(3.*uDpr))*exp(-pow((px.x-uGlare)/(190.*uDpr),2.))*.55;
  col+=lift(.8)*exp(-abs(depth)/(1.6*uDpr))*.75;
  col+=uLiq*exp(-abs(depth)/(26.*uDpr))*.22;
  gl_FragColor=vec4(col,1.);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Any CSS colour -> linear-ish 0-1 rgb, via a 1px canvas. */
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

const NO_DROP = "a, button, input, textarea, select, label, [data-no-drop]";

export function Submerged({
  lines = ["Below", "the surface."],
  as: Tag = "h1",
  mode = "drain",
  level = "auto",
  progress,
  root,
  fit = true,
  fontFamily = "inherit",
  fontWeight = 800,
  letterSpacing = "-0.035em",
  lineHeight = 0.86,
  background = "#070707",
  ink = "#f1f1f1",
  liquid = "#8d8d92",
  deep = "#0b0b0c",
  interactive = true,
  idle = true,
  headlineStyle,
  className,
  style,
  children,
}: SubmergedProps) {
  const host = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const prog = useRef<number | undefined>(progress);
  const linesKey = lines.join("\n");

  useEffect(() => {
    prog.current = progress;
  }, [progress]);

  useEffect(() => {
    const el = host.current;
    const heading = head.current;
    if (!el || !heading) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // The canvas is created here (not in JSX) so a remount never inherits a lost context.
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    Object.assign(cv.style, { position: "absolute", inset: "0", width: "100%", height: "100%", zIndex: "0", pointerEvents: "none" });
    const gl = cv.getContext("webgl", { antialias: false, premultipliedAlpha: false, alpha: false });
    if (!gl) return;

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const program = gl.createProgram()!;
    try {
      gl.attachShader(program, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
    } catch (e) {
      console.warn("[Submerged]", e);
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
    const uRes = u("uRes"), uTime = u("uTime"), uLevel = u("uLevel"), uDpr = u("uDpr"), uRip = u("uRip");
    const uTilt = u("uTilt"), uGlare = u("uGlare"), uDrop = u("uDrop");
    gl.uniform3fv(u("uBg"), rgb(background));
    gl.uniform3fv(u("uInk"), rgb(ink));
    gl.uniform3fv(u("uLiq"), rgb(liquid));
    gl.uniform3fv(u("uDeep"), rgb(deep));

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const text = document.createElement("canvas");

    let W = 1, H = 1, dpr = 1, base = 0;
    const spans = () => [...heading.querySelectorAll<HTMLElement>("[data-line]")];

    /** Fit lines to the width: each line edge to edge on wide boxes, one shared size on narrow ones. */
    const fitLines = () => {
      const all = spans();
      if (!fit || !all.length) return;
      const cs = getComputedStyle(heading);
      const avail = heading.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const fits = all.map((s) => {
        s.style.fontSize = "100px";
        return (100 * avail) / Math.max(1, s.getBoundingClientRect().width);
      });
      const uniform = Math.min(...fits);
      let sizes = el.clientWidth < 768 ? fits.map(() => uniform) : fits;
      // never let the block take more than ~62% of the box height
      const total = sizes.reduce((a, v) => a + v * lineHeight, 0);
      const cap = el.clientHeight * 0.62;
      if (total > cap) sizes = sizes.map((v) => (v * cap) / total);
      all.forEach((s, i) => (s.style.fontSize = `${sizes[i]}px`));
    };

    /** Paint the (invisible) HTML headline into the texture at exactly its laid-out position. */
    const paintText = () => {
      const g = text.getContext("2d")!;
      text.width = W;
      text.height = H;
      g.clearRect(0, 0, W, H);
      g.fillStyle = "#fff";
      const box = el.getBoundingClientRect();
      for (const s of spans()) {
        const r = s.getBoundingClientRect();
        const cs = getComputedStyle(s);
        const st = parseFloat(cs.fontStretch);
        const ctx = g as CanvasRenderingContext2D & { fontStretch: string; letterSpacing: string };
        g.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * dpr}px ${cs.fontFamily}`;
        if ("fontStretch" in g) ctx.fontStretch = st <= 80 || cs.fontStretch === "condensed" ? "condensed" : st <= 90 ? "semi-condensed" : "normal";
        if ("letterSpacing" in g) ctx.letterSpacing = `${(parseFloat(cs.letterSpacing) || 0) * dpr}px`;
        g.textBaseline = "alphabetic";
        const str = s.textContent ?? "";
        const m = g.measureText(str);
        const y = (r.top - box.top) * dpr + (r.height * dpr + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        g.fillText(str, (r.left - box.left) * dpr, y);
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, text);
    };

    const resize = () => {
      fitLines();
      const r = el.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, r.width < 700 ? 1.5 : 2);
      W = Math.max(1, Math.round(r.width * dpr));
      H = Math.max(1, Math.round(r.height * dpr));
      cv.width = W;
      cv.height = H;
      gl.viewport(0, 0, W, H);
      const all = spans();
      const last = all[all.length - 1];
      if (level === "auto" && last) {
        const lr = last.getBoundingClientRect();
        base = (lr.top - r.top + lr.height * 0.56) * dpr;
      } else {
        base = clamp01(typeof level === "number" ? level : 0.55) * H;
      }
      paintText();
      dirty = true;
    };

    // ripples: [x, start, strength, -]; droplets: [x, y, start, alive]
    const rip = new Float32Array(32);
    const drops = new Float32Array(16);
    let ripI = 0, dropI = 0, lastRip = 0, lastX = -1;
    const t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;
    let tilt = 0, tiltV = 0, tiltTarget = 0, glare = -9999, glareTarget = -9999, lvl = 0;
    let lastInput = -10, nextAuto = 1.2;

    const addDrop = (x: number, y: number, t: number) => {
      const fall = y < lvl ? Math.sqrt((2 * (lvl - y)) / (2600 * dpr)) : 0;
      if (fall > 0) {
        drops.set([x, y, t, 1], dropI * 4);
        dropI = (dropI + 1) % 4;
      }
      // the ring is scheduled for the moment the droplet lands
      rip.set([x, t + fall, 1.4, 0], ripI * 4);
      ripI = (ripI + 1) % 8;
    };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) {
        lastX = -1;
        return;
      }
      const x = (e.clientX - r.left) * dpr;
      const t = now();
      lastInput = t;
      const speed = lastX < 0 ? 0 : Math.abs(x - lastX);
      if (lastX >= 0) tiltTarget = Math.max(-0.05, Math.min(0.05, (-(x - lastX) / W) * 2.2));
      glareTarget = x;
      lastX = x;
      if (t - lastRip < 0.12 || speed < 6 * dpr) return;
      lastRip = t;
      rip.set([x, t, Math.min(1, speed / (60 * dpr)) * 0.9, 0], ripI * 4);
      ripI = (ripI + 1) % 8;
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest(NO_DROP)) return;
      const r = el.getBoundingClientRect();
      lastInput = now();
      addDrop((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, lastInput);
    };

    const target = () => {
      const p = prog.current;
      if (typeof p === "number") return clamp01(p);
      const r = el.getBoundingClientRect();
      const box = root?.current ?? null;
      const vpTop = box ? box.getBoundingClientRect().top : 0;
      const vpH = box ? box.clientHeight : innerHeight;
      const top = r.top - vpTop;
      return mode === "drain" ? clamp01(-top / (r.height * 0.75)) : clamp01((top - vpH * 0.05) / (vpH * 0.75));
    };

    let raf = 0, visible = false, dead = false, ready = false, dirty = true, drawn = -1;
    let drain = target();
    const frame = () => {
      raf = 0;
      if (!visible || dead || !ready) return;
      const t = now();
      drain += (target() - drain) * (reduce ? 1 : 0.12);
      lvl = mode === "drain" ? base - drain * (base + 80 * dpr) : base + drain * (H - base + 40 * dpr);
      if (reduce) {
        // static water: draw only when the level or size changes
        if (dirty || Math.abs(lvl - drawn) > 0.5) {
          dirty = false;
          drawn = lvl;
          draw(0);
        }
        raf = requestAnimationFrame(frame);
        return;
      }
      if (idle && t - lastInput > 2.5) {
        glareTarget = W * (0.5 + 0.38 * Math.sin(t * 0.35));
        if (t > nextAuto && lvl > 60 * dpr) {
          addDrop(W * (0.12 + Math.random() * 0.76), lvl * (0.25 + Math.random() * 0.35), t);
          nextAuto = t + 1.4 + Math.random() * 1.8;
        }
      }
      // critically damped spring for the tilt, so the surface settles without wobbling forever
      tiltV += ((tiltTarget - tilt) * 90 - tiltV * 19) / 60;
      tilt += tiltV / 60;
      tiltTarget *= 0.9;
      glare = glare < -9000 ? glareTarget : glare + (glareTarget - glare) * 0.08;
      draw(t);
      raf = requestAnimationFrame(frame);
    };
    const draw = (t: number) => {
      gl.uniform2f(uRes, W, H);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uDpr, dpr);
      gl.uniform1f(uLevel, lvl);
      gl.uniform1f(uTilt, tilt);
      gl.uniform1f(uGlare, glare);
      gl.uniform4fv(uDrop, drops);
      gl.uniform4fv(uRip, rip);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const kick = () => {
      if (!raf && visible && ready && !dead) raf = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        kick();
      },
      { root: root?.current ?? null },
    );
    let ro: ResizeObserver | null = null;
    const prevBg = el.style.background;
    const prevColor = heading.style.color;

    const start = () => {
      if (dead) return;
      el.insertBefore(cv, el.firstChild);
      resize();
      // the shader now draws everything: hide the CSS fallback, keep the HTML text for a11y/selection
      el.style.background = "transparent";
      heading.style.color = "transparent";
      ready = true;
      ro = new ResizeObserver(() => resize());
      ro.observe(el);
      io.observe(el);
      kick();
    };
    if (document.fonts?.ready) document.fonts.ready.then(start);
    else start();

    if (interactive && !reduce) {
      window.addEventListener("pointermove", onMove, { passive: true });
      el.addEventListener("pointerdown", onDown);
    }
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro?.disconnect();
      window.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.style.background = prevBg;
      heading.style.color = prevColor;
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
    // linesKey: repaint when the text changes
  }, [linesKey, mode, level, root, fit, background, ink, liquid, deep, interactive, idle, lineHeight]);

  const surfaceAt = typeof level === "number" ? `${(clamp01(level) * 100).toFixed(1)}%` : "58%";

  return (
    <div
      ref={host}
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        minHeight: "100%",
        // CSS fallback until (or if never) WebGL takes over
        background: `linear-gradient(to bottom, ${background} 0%, ${background} ${surfaceAt}, ${liquid} ${surfaceAt}, ${deep} 100%)`,
        color: ink,
        ...style,
      }}
    >
      <Tag
        ref={head}
        style={{
          position: "relative",
          zIndex: 1,
          margin: 0,
          padding: "clamp(40px, 9vw, 150px) 3.2% 0",
          fontFamily,
          fontWeight,
          letterSpacing,
          lineHeight,
          color: ink,
          ...headlineStyle,
        }}
      >
        {lines.map((l, i) => (
          <span key={i} data-line="" style={{ display: "block", width: "max-content", whiteSpace: "pre", fontSize: "clamp(48px, 12vw, 220px)" }}>
            {l}
          </span>
        ))}
      </Tag>
      {children != null && <div style={{ position: "relative", zIndex: 1, marginTop: "auto" }}>{children}</div>}
    </div>
  );
}
