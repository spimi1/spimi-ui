"use client";

import { useEffect, useImperativeHandle, useRef, type CSSProperties, type ElementType, type Ref } from "react";

/**
 * GlassType: a word cast in thick liquid glass over a moving backdrop.
 * The text is painted offscreen at device resolution and turned into a signed distance field
 * (exact Euclidean distance transform, computed once per text / size). A WebGL2 fullscreen
 * shader builds a height field from it (rounded bevel, slightly domed top), takes normals from
 * its gradient and refracts the backdrop through the letters with per-channel dispersion, a crisp
 * rim, a pointer-following specular, fresnel reflections and a caustic-lit shadow on the backdrop.
 * The glass is viscous: the pointer pushes a bulge and ripples through it, a press drops a droplet,
 * and on play the letters pour in left to right.
 */
export type GlassTypeHandle = {
  /** pour the letters in again */
  play: () => void;
};

export type GlassTypeProps = {
  /** the word (one line) */
  text?: string;
  /** element that holds the real, selectable text */
  as?: ElementType;
  /** CSS font-family (CSS variables are resolved before painting) */
  fontFamily?: string;
  /** font weight; heavy weights make the thickest glass */
  fontWeight?: number;
  /** tracking in em */
  letterSpacing?: number;
  /** scale the word to fill the box */
  fit?: boolean;
  /** font size in CSS px when `fit` is off */
  fontSize?: number;
  /** glass thickness: bevel width and height (1 = default) */
  thickness?: number;
  /** strength of the refraction (0 = flat window) */
  refraction?: number;
  /** colour split of the refraction (0 = none) */
  dispersion?: number;
  /** colour of the light: specular, rim and caustic */
  light?: string;
  /** "flow" bands, "stripes", or an image URL (needs CORS headers on another origin) */
  backdrop?: string;
  /** backdrop base colour, also the colour at the edges of the box */
  background?: string;
  /** colour of the bright bands in the backdrop */
  bands?: string;
  /** sparse first accent in the backdrop */
  accent?: string;
  /** sparse second accent in the backdrop */
  accent2?: string;
  /** backdrop flow and idle motion speed (0 = frozen backdrop) */
  speed?: number;
  /** delay between letters pouring in, ms */
  stagger?: number;
  /** pointer light, bulge, ripples and press droplets */
  interactive?: boolean;
  /** when untouched: a simulated pointer drifts through the word and droplets fall */
  idle?: boolean;
  /** when to pour in: on mount, when scrolled into view, or only via `ref.play()` / `playKey` */
  trigger?: "mount" | "in-view" | "manual";
  /** change this value to pour the letters in again */
  playKey?: string | number;
  /** imperative handle: `ref.current.play()` */
  ref?: Ref<GlassTypeHandle>;
  className?: string;
  style?: CSSProperties;
};

const VERT = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;

// Everything is computed in "em" space: origin at the centre of the ink, 1 = font size, y down.
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSdf;
uniform sampler2D uImg;
uniform vec2 uRes, uCenter, uSpan, uImgScale;
uniform float uFont, uTexel, uTime, uFlow, uIntro, uThick, uRefr, uDisp, uStagger, uMotion;
uniform int uMode, uCuts;
uniform vec3 uBase, uBands, uAccA, uAccB, uLight, uLamp;
uniform vec4 uBulge;
uniform vec4 uRip[8];
uniform float uCut[32];
out vec4 outColor;

// damped spring step response: the pour overshoots a little and settles
float spring(float t){
  if(t<=0.) return 0.;
  const float w=10.5, z=.4;
  float wd=w*sqrt(1.-z*z);
  return 1.-exp(-z*w*t)*(cos(wd*t)+z*w/wd*sin(wd*t));
}
float prog(float ex){
  if(uIntro>50.) return 1.;
  float idx=0.;
  for(int i=0;i<32;i++){ if(i>=uCuts) break; idx+=step(uCut[i],ex); }
  return spring(uIntro-idx*uStagger);
}
// r: signed distance (em, + inside); g: the same field heavily blurred, a crease-free "pillow"
vec2 sdf2(vec2 e){ return texture(uSdf,(e*uFont+uCenter)/uRes).rg; }
float sdf(vec2 e){ return sdf2(e).r; }

float waves(vec2 e){
  if(uMotion<.5) return 0.;
  vec2 b=e-uBulge.xy;
  float w=uBulge.z*exp(-dot(b,b)/(uBulge.w*uBulge.w));
  for(int i=0;i<8;i++){
    vec4 r=uRip[i];
    float age=uTime-r.z;
    if(r.w<=0.||age<0.||age>3.5) continue;
    float x=length(e-r.xy)-age*.85;
    w+=r.w*exp(-age*1.05)*sin(x*18.)*exp(-x*x*7.);
  }
  if(uIntro>0.&&uIntro<4.){
    float x=e.x-mix(uSpan.x-.5,uSpan.y+.5,clamp(uIntro/1.7,0.,1.));
    w+=.8*exp(-x*x*8.)*sin(x*10.)*(1.-smoothstep(.9,3.4,uIntro));
  }
  return w;
}

float bevelW(float p){ return min(.06,.034*uThick)*mix(2.4,1.,clamp(p,0.,1.)); }
// pouring: the edge starts inside the strokes and swells out (a touch past rest on the overshoot)
float grow(float p){ return .1*(1.-max(p,0.)); }

float heightAt(vec2 e,float p,out float dE){
  float w=waves(e);
  vec2 f=sdf2(e);
  float gr=grow(p)-w*.01;
  dE=f.r-gr;
  float B=bevelW(p);
  float s=clamp(dE/B,0.,1.);
  float h=sqrt(1.-(1.-s)*(1.-s));
  float pil=smoothstep(-.01,.1,f.g-gr*.8);
  pil=pil*pil*(3.-2.*pil);
  return (h*.58+pil*.42)*.13*uThick*max(p,0.)*smoothstep(-.5,.5,dE*uFont) + w*.06*uThick*smoothstep(0.,B,dE);
}

vec3 backdrop(vec2 px){
  if(uMode==2) return texture(uImg,(px/uRes-.5)*uImgScale+.5).rgb;
  vec2 q=(px-uRes*.5)/uRes.y;
  float t=uFlow;
  float m, broad, ph;
  if(uMode==1){
    float wob=.03*sin(q.y*3.5+t*.5)+.015*sin(q.y*8.-t*.8);
    ph=(q.x*.94+q.y*.34+wob)*34.-t*1.1;
    m=smoothstep(-.15,.15,sin(ph));
    broad=.35+.65*smoothstep(-.6,.9,sin(q.x*1.7-q.y*1.2+t*.18));
  }else{
    // slowly flowing bands: a domain-warped stripe field, bright lines thinner than the dark gaps
    vec2 w=q*1.1;
    w+=.3*vec2(sin(w.y*1.9+t*.3),sin(w.x*1.6-t*.25));
    w+=.11*vec2(sin(w.y*3.7-t*.45+1.3),sin(w.x*3.3+t*.38));
    float f=w.x*1.1+w.y*.8;
    ph=f*52.+t*.5;
    m=smoothstep(.45,.7,sin(ph));
    broad=.14+.86*smoothstep(-.6,.9,sin(f*2.4-t*.21+w.y*1.5));
  }
  // two soft pools of light drift behind the word: through the glass they read as bright lenses
  vec2 g1=q-vec2(.42*sin(t*.07+.5),.1*sin(t*.11)); vec2 g2=q-vec2(.45*sin(t*.06+3.1),.12*cos(t*.09+1.));
  float pool=exp(-dot(g1,g1)*7.)*.55+exp(-dot(g2,g2)*9.)*.4;
  vec3 c=mix(uBase,uBands,clamp(m*broad*.9+pool*(.3+.25*m)+broad*broad*.05,0.,1.));
  // sparse accents: two small drifting pools that tint only a few bright lines
  vec2 ca=vec2(.5*sin(t*.11+1.),.24*cos(t*.13)); float ma=exp(-dot(q-ca,q-ca)*26.);
  vec2 cb=vec2(.56*sin(t*.08+3.7),.22*sin(t*.12+2.)); float mb=exp(-dot(q-cb,q-cb)*38.);
  c=mix(c,uAccA*(.55+.45*broad),ma*m*.9);
  c=mix(c,uAccB*(.55+.45*broad),mb*m*.9);
  float v=smoothstep(1.05,.2,length(q*vec2(.62,1.)));
  return mix(uBase,c,.2+.8*v);
}

// backdrop with the shadow of the glass: dark under the bevels, a caustic where the top focuses light
vec3 lit(vec2 e,float sk){
  vec3 c=backdrop(e*uFont+uCenter);
  vec2 toL=uLamp.xy-e;
  float k=length(toL);
  vec2 se=e+toL/max(k,1e-3)*(.03+.028*min(k,3.))*uThick;
  float p=prog(se.x);
  if(p<=0.) return c;
  float ds=sdf(se)-grow(p);
  float B=bevelW(p);
  float a=clamp(p,0.,1.);
  // the bevel bends light away (dark band), the top lets it through and focuses a bright line
  float ring=smoothstep(-.06,-.005,ds)*(1.-smoothstep(B*.5,B*1.4,ds));
  float caus=exp(-pow((ds-B*1.6)/(B*.5),2.));
  c*=1.-.42*ring*a*sk;
  c+=uLight*caus*.1*a*(.3+c);
  return c;
}

float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 e=(px-uCenter)/uFont;
  float dither=(hash(px)-.5)/255.;
  float pr=prog(e.x);
  vec3 bg=lit(e,1.);
  float d0=sdf(e);
  if(d0<-.08||pr<=0.){ outColor=vec4(bg+dither,1.); return; }

  float dE;
  float H=heightAt(e,pr,dE);
  float cov=clamp(dE*uFont+.5,0.,1.);
  // a dark contact line hugging the outside of the glass gives the edge definition on bright bands
  bg*=1.-.4*exp(min(dE,0.)*uFont/2.2)*(1.-cov)*clamp(pr,0.,1.);
  if(cov<=0.){ outColor=vec4(bg+dither,1.); return; }

  float t=uTexel*1.25, dd;
  float hx=heightAt(e+vec2(t,0.),pr,dd)-heightAt(e-vec2(t,0.),pr,dd);
  float hy=heightAt(e+vec2(0.,t),pr,dd)-heightAt(e-vec2(0.,t),pr,dd);
  vec3 N=normalize(vec3(-hx/(2.*t),-hy/(2.*t),1.));

  // refraction through a slab sitting a little above the backdrop, one ray per colour channel
  vec3 rr=refract(vec3(0.,0.,-1.),N,1./1.5);
  // most of the bending happens at the bevel; the top stays a clear window with a gentle lens
  float bevelK=mix(1.,.45,smoothstep(bevelW(pr),bevelW(pr)*2.5,dE));
  vec2 off=rr.xy/max(-rr.z,.35)*(H+.06)*bevelK;
  float ol=length(off);
  off*=uRefr*.11/(.11+ol);
  float sp=.16*uDisp;
  vec3 col=vec3(lit(e+off*(1.-sp),.45).r,lit(e+off,.45).g,lit(e+off*(1.+sp),.45).b);

  vec3 P=vec3(e,H);
  vec3 L=normalize(uLamp-P);
  vec3 V=vec3(0.,0.,1.);
  vec3 Hv=normalize(L+V);
  float nh=max(dot(N,Hv),0.);
  float spec=pow(nh,150.)*1.6+pow(nh,16.)*.16;
  float fres=pow(1.-N.z,2.2);
  vec3 R=reflect(-V,N);
  vec3 env=mix(vec3(.1),vec3(.95),smoothstep(-.4,.9,-R.y));
  env=mix(env,lit(e+R.xy*.3,1.),.4);

  col=col*.94+.035;
  col*=.82+.18*N.z;
  col+=uLight*.07*max(dot(N,L),0.);
  col=mix(col,env,clamp(fres*.8,0.,.82));
  col+=uLight*spec;
  vec2 nOut=N.xy/max(length(N.xy),1e-4);
  float facing=max(dot(nOut,normalize(uLamp.xy-e+1e-4)),0.);
  float rim=exp(-max(dE,0.)*uFont/1.25);
  col+=uLight*rim*(.22+.6*facing)*clamp(pr,0.,1.);

  outColor=vec4(mix(bg,col,cov)+dither,1.);
}`;

/** Any CSS colour -> 0-1 rgb, via a 1px canvas. */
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

const INF = 1e20;

/** 1D squared distance transform (lower envelope of parabolas, Felzenszwalb & Huttenlocher). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = q - v[k];
    d[q] = r * r + f[v[k]];
  }
}

/** In-place 2D squared EDT of a grid (0 = feature, INF = empty). */
function edt2d(grid: Float64Array, w: number, h: number) {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[o + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[o + x] = d[x];
  }
}

/**
 * Signed distance (texels, positive inside) from an anti-aliased coverage mask. Edge pixels seed
 * both transforms with their sub-pixel offset, so the zero line follows the true outline.
 */
function signedField(alpha: Uint8ClampedArray, w: number, h: number) {
  const n = w * h;
  const toIn = new Float64Array(n);
  const toOut = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = alpha[i * 4 + 3] / 255;
    if (a >= 0.999) {
      toIn[i] = 0;
      toOut[i] = INF;
    } else if (a <= 0.001) {
      toIn[i] = INF;
      toOut[i] = 0;
    } else {
      const o = Math.max(0, 0.5 - a);
      const ii = Math.max(0, a - 0.5);
      toIn[i] = o * o;
      toOut[i] = ii * ii;
    }
  }
  edt2d(toIn, w, h);
  edt2d(toOut, w, h);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(toOut[i]) - Math.sqrt(toIn[i]);
  return out;
}

/** Separable box blur (radius 1), run twice: rounds the corners of the field so normals are smooth. */
function soften(src: Float32Array, w: number, h: number) {
  const tmp = new Float32Array(src.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w; x++) {
        const a = src[o + Math.max(0, x - 1)];
        const c = src[o + Math.min(w - 1, x + 1)];
        tmp[o + x] = (a + src[o + x] + c) / 3;
      }
    }
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, y - 1) * w;
      const dn = Math.min(h - 1, y + 1) * w;
      const o = y * w;
      for (let x = 0; x < w; x++) src[o + x] = (tmp[up + x] + tmp[o + x] + tmp[dn + x]) / 3;
    }
  }
}

/** Separable running-sum box blur of radius r, `passes` times (3 passes ~ a gaussian). */
function boxBlur(src: Float32Array, w: number, h: number, r: number, passes: number) {
  const line = new Float32Array(w);
  const copy = new Float32Array(src.length);
  const acc = new Float64Array(w);
  const k = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let i = 0; i < w; i++) line[i] = src[o + i];
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += line[i < 0 ? 0 : i >= w ? w - 1 : i];
      for (let i = 0; i < w; i++) {
        src[o + i] = acc * k;
        const ia = i + r + 1;
        const ib = i - r;
        acc += line[ia >= w ? w - 1 : ia] - line[ib < 0 ? 0 : ib];
      }
    }
    // vertical pass row by row (cache friendly): one running sum per column
    copy.set(src);
    acc.fill(0);
    for (let j = -r; j <= r; j++) {
      const o = (j < 0 ? 0 : j >= h ? h - 1 : j) * w;
      for (let x = 0; x < w; x++) acc[x] += copy[o + x];
    }
    for (let i = 0; i < h; i++) {
      const o = i * w;
      const ia = (i + r + 1 >= h ? h - 1 : i + r + 1) * w;
      const ib = (i - r < 0 ? 0 : i - r) * w;
      for (let x = 0; x < w; x++) {
        src[o + x] = acc[x] * k;
        acc[x] += copy[ia + x] - copy[ib + x];
      }
    }
  }
}

type Live = {
  text: string;
  fontWeight: number;
  letterSpacing: number;
  fit: boolean;
  fontSize: number;
  thickness: number;
  refraction: number;
  dispersion: number;
  speed: number;
  stagger: number;
  interactive: boolean;
  idle: boolean;
  mode: number;
  colors: { base: number[]; bands: number[]; a: number[]; b: number[]; light: number[] } | null;
};

type Api = { rebuild: () => void; play: () => void; setImage: (img: HTMLImageElement | null) => void };

export function GlassType({
  text = "Glass",
  as: Tag = "h2",
  fontFamily = "inherit",
  fontWeight = 800,
  letterSpacing = -0.02,
  fit = true,
  fontSize = 160,
  thickness = 1,
  refraction = 1,
  dispersion = 1,
  light = "#ffffff",
  backdrop = "flow",
  background = "#111113",
  bands = "#e6e6e8",
  accent = "#1539ff",
  accent2 = "#fe8500",
  speed = 1,
  stagger = 90,
  interactive = true,
  idle = true,
  trigger = "mount",
  playKey,
  ref,
  className,
  style,
}: GlassTypeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLElement>(null);
  const api = useRef<Api | null>(null);
  const isImage = backdrop !== "flow" && backdrop !== "stripes";
  const live = useRef<Live>({
    text,
    fontWeight,
    letterSpacing,
    fit,
    fontSize,
    thickness,
    refraction,
    dispersion,
    speed,
    stagger,
    interactive,
    idle,
    mode: backdrop === "stripes" ? 1 : 0,
    colors: null,
  });

  useImperativeHandle(ref, () => ({ play: () => api.current?.play() }), []);

  // numbers and colours are read every frame, so changing them never rebuilds the scene
  useEffect(() => {
    const L = live.current;
    Object.assign(L, { thickness, refraction, dispersion, speed, stagger, interactive, idle });
    L.mode = backdrop === "stripes" ? 1 : backdrop === "flow" ? 0 : L.mode;
    L.colors = { base: rgb(background), bands: rgb(bands), a: rgb(accent), b: rgb(accent2), light: rgb(light) };
  }, [thickness, refraction, dispersion, speed, stagger, interactive, idle, backdrop, background, bands, accent, accent2, light]);

  // text and font changes rebuild the distance field in the same GL context
  useEffect(() => {
    Object.assign(live.current, { text, fontWeight, letterSpacing, fit, fontSize });
    api.current?.rebuild();
  }, [text, fontWeight, letterSpacing, fit, fontSize, fontFamily]);

  useEffect(() => {
    const el = rootRef.current;
    const tag = tagRef.current;
    if (!el || !tag) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // created here (not in JSX) so a remount never inherits a lost context
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    Object.assign(cv.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", pointerEvents: "none" });
    const gl = cv.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "high-performance" });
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
    } catch (err) {
      console.warn("[GlassType]", err);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    gl.useProgram(program);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const U: Record<string, WebGLUniformLocation | null> = {};
    for (const n of [
      "uSdf", "uImg", "uRes", "uCenter", "uSpan", "uImgScale", "uFont", "uTexel", "uTime", "uFlow", "uIntro", "uThick",
      "uRefr", "uDisp", "uStagger", "uMotion", "uMode", "uCuts", "uBase", "uBands", "uAccA", "uAccB", "uLight", "uLamp",
      "uBulge", "uRip", "uCut",
    ])
      U[n] = gl.getUniformLocation(program, n);
    gl.uniform1i(U.uSdf, 0);
    gl.uniform1i(U.uImg, 1);

    const mkTex = (unit: number) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const sdfTex = mkTex(0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array([-1, -1]));
    const imgTex = mkTex(1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    let img: HTMLImageElement | null = null;

    const oc = document.createElement("canvas");
    const g = oc.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D & { letterSpacing: string };

    let cw = 1, ch = 1, dpr = 1, fsDev = 100, texel = 0.01, built = false;
    let spanL = -1, spanR = 1;
    const cuts = new Float32Array(32);
    let nCuts = 0;

    const imgScale = () => {
      if (!img) return [1, 1];
      const a = cw / ch;
      const ia = img.naturalWidth / Math.max(1, img.naturalHeight);
      return a > ia ? [1, ia / a] : [a / ia, 1];
    };

    const build = () => {
      const L = live.current;
      const r = el.getBoundingClientRect();
      const Wc = Math.max(1, r.width);
      const Hc = Math.max(1, r.height);
      dpr = Math.min(devicePixelRatio || 1, 2);
      // keep very large boxes inside a sane pixel budget
      if (Wc * Hc * dpr * dpr > 4.6e6) dpr = Math.max(1, Math.sqrt(4.6e6 / (Wc * Hc)));
      cw = Math.max(1, Math.round(Wc * dpr));
      ch = Math.max(1, Math.round(Hc * dpr));
      cv.width = cw;
      cv.height = ch;
      gl.viewport(0, 0, cw, ch);

      const family = getComputedStyle(tag).fontFamily || "sans-serif";
      const str = L.text.trim() ? L.text : " ";
      const font = (px: number) => `${L.fontWeight} ${px}px ${family}`;
      g.font = font(100);
      if ("letterSpacing" in g) g.letterSpacing = `${L.letterSpacing * 100}px`;
      const m0 = g.measureText(str);
      const inkW = Math.max(1, m0.actualBoundingBoxLeft + m0.actualBoundingBoxRight);
      const inkH = Math.max(1, m0.actualBoundingBoxAscent + m0.actualBoundingBoxDescent);
      const fs = L.fit ? Math.min((Wc * 0.86 * 100) / inkW, (Hc * 0.64 * 100) / inkH) : L.fontSize;
      tag.style.fontSize = `${fs}px`;
      fsDev = fs * dpr;

      // the field is computed at most ~1000 texels wide; linear filtering keeps edges crisp
      const s = Math.min(1, 1000 / Math.max(cw, ch));
      const sw = Math.max(8, Math.round(cw * s));
      const shh = Math.max(8, Math.round(ch * s));
      oc.width = sw;
      oc.height = shh;
      const em = fsDev * s;
      g.font = font(em);
      if ("letterSpacing" in g) g.letterSpacing = `${L.letterSpacing * em}px`;
      g.textBaseline = "alphabetic";
      g.textAlign = "left";
      g.fillStyle = "#fff";
      const m = g.measureText(str);
      const x = sw / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
      const y = shh / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.clearRect(0, 0, sw, shh);
      g.fillText(str, x, y);
      spanL = (x - m.actualBoundingBoxLeft - sw / 2) / em;
      spanR = (x + m.actualBoundingBoxRight - sw / 2) / em;

      // letter boundaries for the left-to-right pour (spaces do not take a slot)
      const chars = Array.from(str);
      nCuts = 0;
      let acc = "";
      for (let i = 0; i < chars.length - 1 && nCuts < 32; i++) {
        acc += chars[i];
        if (/\s/.test(chars[i + 1]) || /\s/.test(chars[i])) continue;
        const adv = g.measureText(acc).width - L.letterSpacing * em * 0.5;
        cuts[nCuts++] = (x + adv - sw / 2) / em;
      }

      // the distance work only covers the ink plus a margin; farther away the field is just "far outside"
      const mg = 0.4 * em;
      const rx0 = Math.max(0, Math.floor(x - m.actualBoundingBoxLeft - mg));
      const rx1 = Math.min(sw, Math.ceil(x + m.actualBoundingBoxRight + mg));
      const ry0 = Math.max(0, Math.floor(y - m.actualBoundingBoxAscent - mg));
      const ry1 = Math.min(shh, Math.ceil(y + m.actualBoundingBoxDescent + mg));
      const rw = Math.max(1, rx1 - rx0);
      const rh = Math.max(1, ry1 - ry0);
      const field = signedField(g.getImageData(rx0, ry0, rw, rh).data, rw, rh);
      for (let i = 0; i < field.length; i++) field[i] = Math.max(-1, Math.min(1, field[i] / em));
      soften(field, rw, rh);
      // pillow: the field clamped and blurred by ~0.045em, so the domed top has no medial creases
      const pil = new Float32Array(field.length);
      for (let i = 0; i < field.length; i++) pil[i] = Math.max(-0.03, Math.min(0.2, field[i]));
      boxBlur(pil, rw, rh, Math.max(1, Math.round(0.045 * em)), 3);
      const rg = new Float32Array(sw * shh * 2);
      for (let i = 0; i < sw * shh; i++) {
        rg[i * 2] = -1;
        rg[i * 2 + 1] = -0.03;
      }
      for (let yy = 0; yy < rh; yy++) {
        for (let xx = 0; xx < rw; xx++) {
          const si = yy * rw + xx;
          const di = ((yy + ry0) * sw + xx + rx0) * 2;
          rg[di] = field[si];
          rg[di + 1] = pil[si];
        }
      }
      texel = 1 / em;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sdfTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, sw, shh, 0, gl.RG, gl.FLOAT, rg);
      built = true;
      dirty = true;
    };

    // ripples: [x, y, start, amplitude] in em
    const rip = new Float32Array(32);
    let ripI = 0;
    const addRipple = (x: number, y: number, t: number, a: number) => {
      rip.set([x, y, t, a], ripI * 4);
      ripI = (ripI + 1) % 8;
    };

    const t0 = performance.now();
    const clock = () => (performance.now() - t0) / 1000;
    let playStart: number | null = null;
    let played = false;
    const play = () => {
      playStart = clock();
      played = true;
      dirty = true;
      kick();
    };

    const ptr = { x: 0, y: 0, on: false, at: -10 };
    const lamp = { x: -0.6, y: -0.9 };
    const bulge = { x: 0, y: 0, amp: 0, vel: 0 };
    let prevBx = 0, prevBy = 0, lastRip = -1, nextDrop = 2.2, flow = 0, lastT = 0;
    let sim = { x: 0, y: 0 }, prevSim = { x: 0, y: 0 };

    const toEm = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      return { x: ((cx - r.left) * dpr - cw / 2) / fsDev, y: ((cy - r.top) * dpr - ch / 2) / fsDev, r };
    };
    const onMove = (ev: PointerEvent) => {
      if (!live.current.interactive) return;
      const p = toEm(ev.clientX, ev.clientY);
      const m = 40;
      const inside = ev.clientX > p.r.left - m && ev.clientX < p.r.right + m && ev.clientY > p.r.top - m && ev.clientY < p.r.bottom + m;
      if (!inside) {
        ptr.on = false;
        return;
      }
      const t = clock();
      if (ptr.on) {
        const sp = Math.hypot(p.x - ptr.x, p.y - ptr.y) / Math.max(1 / 120, t - ptr.at);
        if (sp > 0.5 && t - lastRip > 0.1) {
          lastRip = t;
          addRipple(p.x, p.y, t, Math.min(0.7, sp * 0.09));
        }
      }
      ptr.x = p.x;
      ptr.y = p.y;
      ptr.on = true;
      ptr.at = t;
      kick();
    };
    const onLeave = () => (ptr.on = false);
    const onDown = (ev: PointerEvent) => {
      if (!live.current.interactive) return;
      const p = toEm(ev.clientX, ev.clientY);
      const t = clock();
      ptr.at = t;
      addRipple(p.x, p.y, t, 1.5);
      bulge.vel -= 6;
      kick();
    };

    let raf = 0, visible = false, dead = false, dirty = true;
    const frame = () => {
      raf = 0;
      if (dead || !visible || !built) return;
      const L = live.current;
      const t = clock();
      const dt = Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      const motion = !reduce;
      if (motion) flow += dt * L.speed;

      // where the light and the bulge want to be
      let tx = -0.15 * (spanR - spanL), ty = -0.95;
      const idleNow = !ptr.on || t - ptr.at > 2.4;
      if (ptr.on && !idleNow) {
        tx = ptr.x;
        ty = ptr.y;
      } else if (L.idle && motion) {
        const k = t * 0.45 * Math.max(0.3, L.speed);
        prevSim = sim;
        sim = {
          x: (spanL + spanR) / 2 + ((spanR - spanL) / 2) * 0.92 * Math.sin(k),
          y: -0.06 + 0.24 * Math.sin(k * 2.3 + 0.7),
        };
        tx = sim.x;
        ty = sim.y;
        const sp = Math.hypot(sim.x - prevSim.x, sim.y - prevSim.y) / Math.max(dt, 1e-3);
        if (sp > 0.4 && t - lastRip > 0.16) {
          lastRip = t;
          addRipple(sim.x, sim.y, t, Math.min(0.45, sp * 0.06));
        }
        if (t > nextDrop) {
          nextDrop = t + 2.6 + Math.random() * 2.2;
          addRipple(spanL + Math.random() * (spanR - spanL), -0.1 + (Math.random() - 0.5) * 0.4, t, 1.1);
          bulge.vel -= 3;
        }
      }
      if (motion) {
        // the light trails the pointer softly and sits above it
        const kl = 1 - Math.exp(-dt * 5);
        lamp.x += (tx - lamp.x) * kl;
        lamp.y += (ty - 0.22 - lamp.y) * kl;
        // viscous bulge: follows slower than the light, its height springs with the speed
        const kb = 1 - Math.exp(-dt * 6);
        bulge.x += (tx - bulge.x) * kb;
        bulge.y += (ty - bulge.y) * kb;
        const bs = Math.hypot(bulge.x - prevBx, bulge.y - prevBy) / Math.max(dt, 1e-3);
        prevBx = bulge.x;
        prevBy = bulge.y;
        const target = Math.min(0.6, bs * 0.25);
        bulge.vel += ((target - bulge.amp) * 110 - bulge.vel * 8.5) * dt;
        bulge.amp += bulge.vel * dt;
      }

      if (!motion && !dirty) {
        raf = requestAnimationFrame(frame);
        return;
      }
      dirty = false;
      const intro = !motion
        ? 99
        : playStart !== null
          ? t - playStart
          : !played && trigger === "manual"
            ? 99
            : -1;
      const c = L.colors;
      gl.uniform2f(U.uRes, cw, ch);
      gl.uniform2f(U.uCenter, cw / 2, ch / 2);
      gl.uniform2f(U.uSpan, spanL, spanR);
      const isc = imgScale();
      gl.uniform2f(U.uImgScale, isc[0], isc[1]);
      gl.uniform1f(U.uFont, fsDev);
      gl.uniform1f(U.uTexel, texel);
      gl.uniform1f(U.uTime, t);
      gl.uniform1f(U.uFlow, flow + 7);
      gl.uniform1f(U.uIntro, intro);
      gl.uniform1f(U.uThick, Math.max(0.05, L.thickness));
      gl.uniform1f(U.uRefr, L.refraction);
      gl.uniform1f(U.uDisp, L.dispersion);
      gl.uniform1f(U.uStagger, L.stagger / 1000);
      gl.uniform1f(U.uMotion, motion ? 1 : 0);
      gl.uniform1i(U.uMode, img && L.mode === 2 ? 2 : L.mode === 1 ? 1 : 0);
      gl.uniform1i(U.uCuts, nCuts);
      if (c) {
        gl.uniform3fv(U.uBase, c.base);
        gl.uniform3fv(U.uBands, c.bands);
        gl.uniform3fv(U.uAccA, c.a);
        gl.uniform3fv(U.uAccB, c.b);
        gl.uniform3fv(U.uLight, c.light);
      }
      gl.uniform3f(U.uLamp, lamp.x, lamp.y, 1.5);
      gl.uniform4f(U.uBulge, bulge.x, bulge.y, Math.max(-1.5, Math.min(1.5, bulge.amp)), 0.32);
      gl.uniform4fv(U.uRip, rip);
      gl.uniform1fv(U.uCut, cuts);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && visible && built && !dead) {
        lastT = clock();
        raf = requestAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && built && !played && trigger === "in-view") play();
      kick();
    });
    // the field costs tens of ms: rebuild once the box stops changing (the canvas just stretches meanwhile)
    let pending = 0;
    let firstRo = true;
    const ro = new ResizeObserver(() => {
      if (firstRo) {
        firstRo = false;
        return;
      }
      clearTimeout(pending);
      pending = window.setTimeout(() => {
        if (!dead && built) {
          build();
          kick();
        }
      }, 140);
    });

    const prevColor = tag.style.color;
    const rebuild = () => {
      if (dead || !built) return;
      build();
      kick();
    };
    const onFonts = () => rebuild();
    const start = () => {
      if (dead) return;
      el.insertBefore(cv, el.firstChild);
      build();
      // the shader draws the word now: hide the fallback ink, keep the DOM text for a11y and selection
      tag.style.color = "transparent";
      if (trigger === "mount") play();
      ro.observe(el);
      io.observe(el);
      kick();
    };
    api.current = {
      rebuild,
      play,
      setImage: (im) => {
        img = im;
        live.current.mode = im ? 2 : live.current.mode === 2 ? 0 : live.current.mode;
        if (im) {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, imgTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        }
        dirty = true;
        kick();
      },
    };
    if (document.fonts?.ready) document.fonts.ready.then(start);
    else start();
    document.fonts?.addEventListener?.("loadingdone", onFonts);

    window.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      dead = true;
      api.current = null;
      cancelAnimationFrame(raf);
      clearTimeout(pending);
      io.disconnect();
      ro.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", onFonts);
      window.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerleave", onLeave);
      tag.style.color = prevColor;
      gl.deleteTexture(sdfTex);
      gl.deleteTexture(imgTex);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [trigger]);

  // image backdrop: load it, fall back to the flow field until (or if never) it arrives
  useEffect(() => {
    if (!isImage) {
      api.current?.setImage(null);
      return;
    }
    let off = false;
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => !off && api.current?.setImage(im);
    im.src = backdrop;
    return () => {
      off = true;
    };
  }, [backdrop, isImage]);

  // a new playKey pours the word in again, whatever the trigger
  const lastKey = useRef(playKey);
  useEffect(() => {
    if (lastKey.current === playKey) return;
    lastKey.current = playKey;
    api.current?.play();
  }, [playKey]);

  return (
    <div
      ref={rootRef}
      className={className}
      style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background, touchAction: "pan-y", ...style }}
    >
      <Tag
        ref={tagRef}
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          margin: 0,
          zIndex: 1,
          whiteSpace: "pre",
          lineHeight: 1,
          fontFamily,
          fontWeight,
          letterSpacing: `${letterSpacing}em`,
          fontSize: "min(22vw, 40vh)",
          color: bands,
        }}
      >
        {text}
      </Tag>
    </div>
  );
}
