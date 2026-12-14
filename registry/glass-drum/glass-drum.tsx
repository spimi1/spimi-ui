"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";

/**
 * Glass drum: images hang on a slowly spinning, tilted cylinder, and a thick
 * slab of liquid glass floats in front of it. The drum is drawn into an MSAA
 * render target; one fullscreen pass then lays the slab over it: a height field
 * from the distance to its edge gives the normal, the scene is refracted through
 * it per colour channel, and a fresnel rim, a specular streak, an inner shadow
 * and a drop shadow finish the glass. The slab is a spring: it stretches and
 * leans with the spin and wobbles back to rest.
 */

export type GlassDrumProps = {
  /** Image URLs (need CORS headers on another origin). They repeat around the ring. */
  images: string[];
  /** Cards around the ring (images repeat to fill it). Defaults to the number of images, kept within 10–12. */
  count?: number;
  /** Ring radius as a share of the box width (the ring also stays inside the box height). */
  radius?: number;
  /** Camera angle above the ring, in degrees. More shows more of the back row. */
  tilt?: number;
  /** Idle pace in degrees per second (negative turns the other way). Paused for reduced motion. */
  speed?: number;
  /** Idle motion: "step" rests on each card and springs to the next, "spin" turns continuously. */
  autoplay?: "step" | "spin";
  /** Show the glass slab. */
  glass?: boolean;
  /** Glass width relative to the front card. */
  glassWidth?: number;
  /** Glass height relative to the front card. */
  glassHeight?: number;
  /** Refraction strength, 0 (flat window) to 2. */
  refraction?: number;
  /** Colour split between the red and blue channels, 0 to 1. */
  dispersion?: number;
  /** Glass body colour: a faint wash over what is seen through it (white = clear). */
  tint?: string;
  /** Card width / height. Images are cover-fitted whatever their own aspect. */
  cardAspect?: number;
  /** Card corner radius as a share of the card height. */
  cardRadius?: number;
  /** Space between cards as a share of the card pitch. */
  gap?: number;
  /** Background colour, or "transparent". */
  background?: string;
  /** Let vertical wheel / trackpad scroll spin the drum (and stop the page from scrolling over it). Horizontal scroll always spins. */
  wheel?: boolean;
  /** The glass drifts a little toward the pointer. */
  followPointer?: boolean;
  /** Called with the image index of the card under the glass when it changes. */
  onChange?: (index: number) => void;
  /** Accessible description of the gallery. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// cards: a plane bent onto a unit cylinder, one instance per card
const CARD_VERT = `
attribute float aSlot;
attribute float aCell;
attribute float aAspect;
uniform float uTheta;
uniform float uPitch;
uniform float uW;     // card arc, radians (radius 1)
uniform float uH;     // card height
uniform float uVel;   // -1..1
varying vec2 vUv;
varying float vCell;
varying float vAspect;
varying float vFace;
varying float vSheen;
void main() {
  vUv = uv;
  vCell = aCell;
  vAspect = aAspect;
  float stretch = 1.0 + 0.07 * abs(uVel);
  float ang = aSlot * uPitch + uTheta + position.x * uW * stretch;
  vec3 wp = vec3(sin(ang), position.y * uH, cos(ang));
  vec4 mv = modelViewMatrix * vec4(wp, 1.0);
  vec3 vn = normalize(normalMatrix * vec3(sin(ang), 0.0, cos(ang)));
  vec3 vd = normalize(-mv.xyz);
  vFace = dot(vn, vd);
  // a key light up and to the left: a soft sheen slides over each card as it turns
  vec3 L = normalize(vec3(-0.55, 0.45, 0.7));
  vSheen = pow(max(dot(vn, normalize(L + vd)), 0.0), 18.0);
  gl_Position = projectionMatrix * mv;
}`;

const CARD_FRAG = `
uniform sampler2D uAtlas;
uniform vec2 uAtlasSize;
uniform float uCols;
uniform float uCellS;
uniform float uCellP;
uniform float uGut;
uniform float uAspect;  // card w / h
uniform float uCorner;  // share of the height
uniform float uVel;
varying vec2 vUv;
varying float vCell;
varying float vAspect;
varying float vFace;
varying float vSheen;
vec2 cellUv(vec2 uv) {
  uv = clamp(uv, 0.0, 1.0);
  vec2 o = vec2(mod(vCell, uCols), floor(vCell / uCols + 1e-3)) * uCellP + uGut;
  return (o + vec2(uv.x, 1.0 - uv.y) * uCellS) / uAtlasSize;
}
vec3 tex(vec2 uv) { return texture2D(uAtlas, cellUv(uv)).rgb; }
void main() {
  vec2 hb = vec2(uAspect, 1.0) * 0.5;
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 dd = abs(q) - hb + uCorner;
  float sd = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - uCorner;
  float aa = max(fwidth(sd), 1e-5);
  float alpha = clamp(0.5 - sd / aa, 0.0, 1.0);
  if (alpha <= 0.001) discard;
  float rim = 1.0 - smoothstep(0.0, 2.5 * aa, -sd);
  if (!gl_FrontFacing) {
    // the back of a card: plain card stock with only a faint, blurred glow of its image
    vec3 glow = texture2D(uAtlas, cellUv(vec2(0.5)), 6.0).rgb;
    vec3 back = vec3(0.0103, 0.0103, 0.013) + glow * 0.02 + rim * 0.006;
    gl_FragColor = vec4(back * mix(1.0, 0.6, smoothstep(0.0, 0.9, -vFace)), alpha);
    return;
  }
  vec2 uv = vUv;
  // cover-fit the image into the card
  vec2 s = vAspect > uAspect ? vec2(uAspect / vAspect, 1.0) : vec2(1.0, vAspect / uAspect);
  uv = 0.5 + (uv - 0.5) * s;
  // speed smears the print sideways and splits red from blue
  float o = uVel * 0.016;
  vec3 c;
  c.r = tex(uv - vec2(o, 0.0)).r;
  c.g = tex(uv).g;
  c.b = tex(uv + vec2(o, 0.0)).b;
  c = mix(c, (tex(uv - vec2(o * 2.2, 0.0)) + tex(uv + vec2(o * 2.2, 0.0))) * 0.5, 0.35 * abs(uVel));
  c *= mix(0.2, 1.0, smoothstep(0.05, 0.95, vFace));
  c += vSheen * 0.07;
  // a hairline of light on the card edge
  c += 0.05 * rim * smoothstep(0.2, 0.9, vFace);
  gl_FragColor = vec4(c, alpha);
}`;

const POST_VERT = `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// the glass, in device px with y up
const POST_FRAG = `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform vec2 uC;       // centre
uniform vec2 uB;       // half size
uniform float uR;      // corner radius
uniform float uLean;
uniform float uBevel;
uniform float uRefr;
uniform float uDisp;
uniform float uMag;
uniform vec3 uTint;
uniform float uVis;
uniform float uWob;
uniform float uTime;
uniform float uDpr;
uniform vec3 uBg;
uniform float uHasBg;

vec4 scene(vec2 px) {
  vec2 h = 0.5 / uRes;
  return texture2D(tScene, clamp(px / uRes, h, 1.0 - h));
}
// rounded box with squircle corners, plus a liquid ripple on the outline
float sdGlass(vec2 p) {
  vec2 q = abs(p) - uB + uR;
  vec2 m = max(q, 0.0);
  float l = pow(pow(m.x, 4.0) + pow(m.y, 4.0), 0.25);
  float d = l + min(max(q.x, q.y), 0.0) - uR;
  float a = atan(p.y, p.x + 1e-3);
  return d + uWob * (0.6 * sin(a * 3.0 + uTime * 6.3) + 0.4 * sin(a * 5.0 - uTime * 8.7));
}
vec2 toGlass(vec2 rel, float cs, float sn) { return vec2(cs * rel.x + sn * rel.y, -sn * rel.x + cs * rel.y); }
vec2 toScreen(vec2 q, float cs, float sn) { return uC + vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y); }

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec4 base = scene(frag);
  vec4 outc = base;
  vec2 rel = frag - uC;
  // the slab and its shadow live in a box around the centre; skip everything else
  vec2 reach = uB * 1.3 + vec2(0.0, 0.8 * uB.y);
  if (uVis > 0.001 && abs(rel.x) < reach.x && abs(rel.y) < reach.y) {
    float cs = cos(uLean);
    float sn = sin(uLean);
    vec2 p = toGlass(rel, cs, sn);
    float sd = sdGlass(p);
    // drop shadow straight down, plus a tight contact shade at the outline
    float soft = 0.26 * uB.y;
    float sdS = sdGlass(toGlass(rel + vec2(0.0, 0.1 * uB.y), cs, sn));
    float sh = (1.0 - smoothstep(-soft, soft * 1.6, sdS)) * 0.55;
    sh += (1.0 - smoothstep(0.0, 0.06 * uB.y, sd)) * 0.18;
    sh = clamp(sh, 0.0, 0.8) * uVis;
    outc = vec4(base.rgb * (1.0 - sh), sh + base.a * (1.0 - sh));
    float mask = clamp(0.5 - sd, 0.0, 1.0);
    if (mask > 0.0) {
      // height field: flat top, quarter-round bevel; its slope tilts the normal
      vec2 e = vec2(1.0, 0.0);
      vec2 g = vec2(sdGlass(p + e.xy) - sdGlass(p - e.xy), sdGlass(p + e.yx) - sdGlass(p - e.yx));
      vec2 inward = -g / max(length(g), 1e-5);
      float d = max(-sd, 0.0);
      float t = clamp(d / uBevel, 0.0, 1.0);
      float u = 1.0 - t;
      float h = sqrt(max(1.0 - u * u, 0.0));
      float slope = u / max(h, 0.16);
      vec3 n = normalize(vec3(-inward * slope, 1.0));
      // refraction (index 1.5) through a convex rim: the bevel squeezes the content
      // beneath it toward the middle, so the glass stays clear up to its edge
      vec3 T = refract(vec3(0.0, 0.0, -1.0), n, 0.6667);
      vec2 bend = T.xy / max(-T.z, 0.3) * uBevel * (0.5 + 0.9 * h) * uRefr;
      float mag = 1.0 + (uMag - 1.0) * uRefr;
      float k = uDisp * 0.075;
      vec2 pr = p / (mag * (1.0 + k * 0.35)) + bend * (1.0 - k);
      vec2 pg = p / mag + bend;
      vec2 pb = p / (mag * (1.0 - k * 0.35)) + bend * (1.0 + k);
      vec4 sg = scene(toScreen(pg, cs, sn));
      vec3 col = vec3(scene(toScreen(pr, cs, sn)).r, sg.g, scene(toScreen(pb, cs, sn)).b);
      float a = sg.a;
      // clear glass: content keeps its brightness, the tint only adds a faint body colour
      col = col * mix(vec3(1.0), uTint, 0.25) * 1.04 + uTint * 0.0025;
      vec2 q = p / uB;
      col *= 1.0 + 0.03 * q.y;
      // faint inner shadow along the lower edge
      float low = smoothstep(0.1, 1.0, inward.y) * (1.0 - smoothstep(0.0, uBevel * 1.3, d));
      col *= 1.0 - 0.12 * low;
      // fresnel: the rim mirrors a soft studio, bright above, dark below
      float F = 0.04 + 0.96 * pow(1.0 - n.z, 5.0);
      vec3 rv = reflect(vec3(0.0, 0.0, -1.0), n);
      float env = mix(0.0, 0.9, smoothstep(-0.2, 0.9, rv.y));
      col += env * F * 0.6;
      a = mix(a, 1.0, F * 0.8);
      // one fixed light: a specular kick on the bevel and a soft streak across the top
      vec3 L = normalize(vec3(-0.55, 0.7, 0.5));
      float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 40.0) * 0.7 * pow(1.0 - t, 1.5);
      float sl = dot(q, normalize(vec2(1.0, 0.85)));
      float streak = exp(-pow((sl + 0.42) / 0.13, 2.0)) * 0.022 * t;
      streak += exp(-pow((sl + 0.7) / 0.035, 2.0)) * 0.018 * t;
      // a crisp bright edge, strongest on the lit side
      float lit = max(dot(-inward, normalize(vec2(-0.55, 0.7))), 0.0);
      float edge = (1.0 - smoothstep(0.0, 1.8 * uDpr, d)) * (0.18 + 0.6 * lit);
      // the bevel holds a little light, more on the lit side
      edge += pow(1.0 - t, 2.0) * (0.003 + 0.05 * lit);
      vec3 add = vec3(spec + streak + edge);
      col += add;
      a = clamp(a + spec + streak + edge + 0.03, 0.0, 1.0);
      a = max(a, max(col.r, max(col.g, col.b)));
      outc = mix(outc, vec4(col, a), mask * smoothstep(0.0, 0.35, uVis));
    }
  }
  if (uHasBg > 0.5) outc = vec4(outc.rgb + uBg * (1.0 - outc.a), 1.0);
  gl_FragColor = linearToOutputTexel(outc);
}`;

type Live = Required<Omit<GlassDrumProps, "images" | "count" | "onChange" | "label" | "className" | "style">>;

export function GlassDrum({
  images,
  count,
  radius = 0.46,
  tilt = 19,
  speed = 10,
  autoplay = "step",
  glass = true,
  glassWidth = 1.08,
  glassHeight = 1.07,
  refraction = 1,
  dispersion = 0.45,
  tint = "#ffffff",
  cardAspect = 0.86,
  cardRadius = 0.06,
  gap = 0.17,
  background = "transparent",
  wheel = false,
  followPointer = true,
  onChange,
  label,
  className,
  style,
}: GlassDrumProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<Live>({
    radius, tilt, speed, autoplay, glass, glassWidth, glassHeight, refraction, dispersion, tint,
    cardAspect, cardRadius, gap, background, wheel, followPointer,
  });
  const change = useRef(onChange);
  const kick = useRef(() => {});
  useEffect(() => {
    live.current = {
      radius, tilt, speed, autoplay, glass, glassWidth, glassHeight, refraction, dispersion, tint,
      cardAspect, cardRadius, gap, background, wheel, followPointer,
    };
    change.current = onChange;
    kick.current();
  });
  const key = images.join("\n");
  const n0 = images.length;
  const slots = Math.round(clamp(count ?? clamp(n0, 10, 12), 3, 48));

  useEffect(() => {
    const host = root.current;
    const urls = key ? key.split("\n") : [];
    if (!host || !urls.length) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL: the box stays empty
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const cv = renderer.domElement;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(cv);

    const N = slots;
    const pitch = TAU / N;
    const nImg = urls.length;

    // atlas: every image stretched into a square cell; the shader restores its aspect
    const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);
    const cols = Math.ceil(Math.sqrt(nImg));
    const rows = Math.ceil(nImg / cols);
    const GUT = 8;
    const cellS = Math.max(64, Math.min(512, Math.floor(maxTex / cols) - 2 * GUT, Math.floor(maxTex / rows) - 2 * GUT));
    const cellP = cellS + 2 * GUT;
    const atlas = document.createElement("canvas");
    atlas.width = cols * cellP;
    atlas.height = rows * cellP;
    const ctx = atlas.getContext("2d")!;
    for (let k = 0; k < nImg; k++) {
      // placeholder: a graphite card with a soft light falloff
      const x = (k % cols) * cellP;
      const y = Math.floor(k / cols) * cellP;
      const gr = ctx.createLinearGradient(x, y, x + cellP, y + cellP);
      gr.addColorStop(0, "#3a3a3e");
      gr.addColorStop(1, "#202023");
      ctx.fillStyle = gr;
      ctx.fillRect(x, y, cellP, cellP);
    }
    const tex = new CanvasTexture(atlas);
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false;
    tex.generateMipmaps = true;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const plane = new PlaneGeometry(1, 1, 48, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute("position", plane.getAttribute("position"));
    geo.setAttribute("uv", plane.getAttribute("uv"));
    const aSlot = new Float32Array(N);
    const aCell = new Float32Array(N);
    const aAspect = new Float32Array(N).fill(1);
    for (let i = 0; i < N; i++) {
      aSlot[i] = i;
      aCell[i] = i % nImg;
    }
    const aspectAttr = new InstancedBufferAttribute(aAspect, 1);
    geo.setAttribute("aSlot", new InstancedBufferAttribute(aSlot, 1));
    geo.setAttribute("aCell", new InstancedBufferAttribute(aCell, 1));
    geo.setAttribute("aAspect", aspectAttr);
    geo.instanceCount = N;

    const cardMat = new ShaderMaterial({
      vertexShader: CARD_VERT,
      fragmentShader: CARD_FRAG,
      side: DoubleSide,
      alphaToCoverage: true,
      uniforms: {
        uTheta: { value: 0 },
        uPitch: { value: pitch },
        uW: { value: 0.4 },
        uH: { value: 0.3 },
        uVel: { value: 0 },
        uAtlas: { value: tex },
        uAtlasSize: { value: [atlas.width, atlas.height] },
        uCols: { value: cols },
        uCellS: { value: cellS },
        uCellP: { value: cellP },
        uGut: { value: GUT },
        uAspect: { value: 1.4 },
        uCorner: { value: 0.06 },
      },
    });
    const drum = new Mesh(geo, cardMat);
    drum.frustumCulled = false;
    const scene = new Scene();
    scene.add(drum);
    const cam = new PerspectiveCamera(30, 1, 0.05, 60);

    const rt = new WebGLRenderTarget(1, 1, { samples: 4, colorSpace: SRGBColorSpace });
    const postGeo = new PlaneGeometry(2, 2);
    const pu = {
      tScene: { value: rt.texture },
      uRes: { value: [1, 1] },
      uC: { value: [0, 0] },
      uB: { value: [1, 1] },
      uR: { value: 1 },
      uLean: { value: 0 },
      uBevel: { value: 1 },
      uRefr: { value: 1 },
      uDisp: { value: 0.4 },
      uMag: { value: 1.08 },
      uTint: { value: new Color(1, 1, 1) },
      uVis: { value: 0 },
      uWob: { value: 0 },
      uTime: { value: 0 },
      uDpr: { value: 1 },
      uBg: { value: new Color(0, 0, 0) },
      uHasBg: { value: 0 },
    };
    const postMat = new ShaderMaterial({ vertexShader: POST_VERT, fragmentShader: POST_FRAG, uniforms: pu, depthTest: false, depthWrite: false });
    const post = new Mesh(postGeo, postMat);
    post.frustumCulled = false;
    const postScene = new Scene();
    postScene.add(post);
    const postCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    let dirty = true;
    const imgs = urls.map((src, k) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        const x = (k % cols) * cellP;
        const y = Math.floor(k / cols) * cellP;
        // stretched over the gutter first, so mip levels bleed the image's own edge
        ctx.drawImage(img, x, y, cellP, cellP);
        ctx.drawImage(img, x + GUT, y + GUT, cellS, cellS);
        const asp = img.naturalWidth / Math.max(1, img.naturalHeight);
        for (let i = 0; i < N; i++) if (i % nImg === k) aAspect[i] = asp;
        aspectAttr.needsUpdate = true;
        tex.needsUpdate = true;
        dirty = true;
      };
      img.src = src;
      return img;
    });

    // layout: fit the ring into the box, find the front card on screen
    let W = 1;
    let H = 1;
    let dpr = 1;
    let pxPerRad = 300; // how far (css px) the front card moves per radian
    const front = { x: 0, y: 0, w: 100, h: 70 }; // css px, y down
    const fitKey = { w: 0, h: 0, tilt: -1, radius: -1, aspect: -1, gap: -1 };
    const v = new Vector3();
    const P = (x: number, y: number, z: number) => v.set(x, y, z).project(cam);
    const fit = () => {
      const o = live.current;
      const tl = clamp(o.tilt, 0, 45) * DEG;
      const cw = pitch * (1 - clamp(o.gap, 0, 0.8));
      const ch = cw / clamp(o.cardAspect, 0.3, 4);
      cardMat.uniforms.uW.value = cw;
      cardMat.uniforms.uH.value = ch;
      cardMat.uniforms.uAspect.value = (2 * Math.sin(cw / 2)) / ch;
      cam.aspect = W / H;
      cam.clearViewOffset();
      // tall boxes let the ring run past the sides, so the cards stay readable
      const wantX = clamp(o.radius, 0.1, 1) * 2 * clamp(Math.sqrt(H / W), 1, 1.5);
      let dist = 5;
      let y0 = 0;
      let y1 = 0;
      for (let it = 0; it < 5; it++) {
        cam.position.set(0, Math.sin(tl), Math.cos(tl)).multiplyScalar(dist);
        cam.lookAt(0, 0, 0);
        cam.updateMatrixWorld();
        cam.updateProjectionMatrix();
        let xm = 0;
        y0 = Infinity;
        y1 = -Infinity;
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * TAU;
          for (const yy of [-ch / 2, ch / 2]) {
            P(Math.sin(a), yy, Math.cos(a));
            xm = Math.max(xm, Math.abs(v.x));
            y0 = Math.min(y0, v.y);
            y1 = Math.max(y1, v.y);
          }
        }
        dist *= Math.max(xm / wantX, (y1 - y0) / (2 * 0.8));
      }
      // centre the ring vertically
      cam.setViewOffset(W, H, 0, ((-(y0 + y1) / 2) * H) / 2, W, H);
      cam.updateProjectionMatrix();
      const c = P(0, 0, 1);
      const cx = c.x;
      const cy = c.y;
      const xr = P(Math.sin(cw / 2), 0, Math.cos(cw / 2)).x;
      const yt = P(0, ch / 2, 1).y;
      const yb = P(0, -ch / 2, 1).y;
      front.x = (cx * 0.5 + 0.5) * W;
      front.y = (0.5 - cy * 0.5) * H;
      front.w = (xr - cx) * W;
      front.h = ((yt - yb) / 2) * H;
      const xs = P(Math.sin(0.01), 0, Math.cos(0.01)).x;
      pxPerRad = Math.max(1, (((xs - cx) / 2) * W) / 0.01);
      fitKey.w = W;
      fitKey.h = H;
      fitKey.tilt = o.tilt;
      fitKey.radius = o.radius;
      fitKey.aspect = o.cardAspect;
      fitKey.gap = o.gap;
    };

    const resize = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      // DPR cap 2, and keep the multisampled target under ~2.6 Mpx
      dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / (W * H)));
      dpr = Math.max(dpr, 0.5);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
      pu.uRes.value = [Math.round(W * dpr), Math.round(H * dpr)];
      pu.uDpr.value = dpr;
      fit();
      dirty = true;
    };
    resize();

    let theta = 0;
    let omega = 0;
    type Phase = "auto" | "drag" | "wheel" | "glide" | "snap" | "rest";
    let phase: Phase = "auto";
    let target = 0;
    let restT = 0;
    let autoT = 0;
    let soft = false; // the current snap is an autoplay step, not the user's
    let wheelT = 0;
    let dragVel = 0;
    const hist: { t: number; th: number }[] = [];
    // glass springs: squash, lean, offset, visibility
    const sp = { sq: 0, sqv: 0, ln: 0, lnv: 0, ox: 0, oxv: 0, oy: 0, oyv: 0, vis: 0, visv: 0 };
    let hover: { x: number; y: number } | null = null;
    let time = 0;
    let lastIdx = -1;

    const nearest = (th: number) => Math.round(th / pitch) * pitch;

    let held: { id: number; x: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
      held = { id: e.pointerId, x: e.clientX };
      host.setPointerCapture(e.pointerId);
      host.style.cursor = "grabbing";
      phase = "drag";
      soft = false;
      dragVel = omega;
      hist.length = 0;
      hist.push({ t: performance.now(), th: theta });
      wake();
    };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      hover = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (held && held.id === e.pointerId) {
        const dx = e.clientX - held.x;
        held.x = e.clientX;
        theta += dx / pxPerRad;
        const now = performance.now();
        hist.push({ t: now, th: theta });
        while (hist.length > 2 && now - hist[0].t > 100) hist.shift();
        const h0 = hist[0];
        if (now - h0.t > 4) dragVel = (theta - h0.th) / ((now - h0.t) / 1000);
        dirty = true;
      }
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return;
      held = null;
      host.style.cursor = "";
      const now = performance.now();
      const h0 = hist[0];
      const recent = h0 && now - hist[hist.length - 1].t < 60;
      omega = recent ? clamp(dragVel, -14, 14) : 0;
      phase = "glide";
      soft = false;
      wake();
    };
    const onLeave = () => {
      hover = null;
    };
    const onWheel = (e: WheelEvent) => {
      const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horiz && !live.current.wheel) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      const d = (horiz ? e.deltaX : e.deltaY) * unit;
      const dth = -d / pxPerRad;
      theta += dth;
      if (phase !== "wheel") dragVel = 0;
      dragVel = dragVel * 0.75 + (dth * 60) * 0.25;
      phase = "wheel";
      soft = false;
      wheelT = 0;
      dirty = true;
      wake();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const base = phase === "snap" ? target : nearest(theta);
      target = base + (e.key === "ArrowRight" ? -pitch : pitch);
      phase = "snap";
      soft = false;
      wake();
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("keydown", onKey);

    const tint = new Color(1, 1, 1);
    let tintKey = "";
    let bgKey = "\0";
    let raf = 0;
    let last = 0;
    let visible = true;

    const spring = (x: number, xv: number, to: number, k: number, c: number, dt: number) => {
      const a = k * (to - x) - c * xv;
      xv += a * dt;
      return [x + xv * dt, xv] as const;
    };

    const step = (dt: number) => {
      const o = live.current;
      // positive speed brings the next card in from the right
      const w0 = reduce ? 0 : -clamp(o.speed, -360, 360) * DEG;
      if (phase === "auto") {
        if (o.autoplay === "spin") {
          omega += (w0 - omega) * (1 - Math.exp(-dt * 1.4));
          theta += omega * dt;
        } else {
          // step: dwell on a card, then spring to the next; the average pace is `speed`
          omega *= Math.exp(-dt * 8);
          theta += omega * dt;
          autoT += dt;
          const dwell = Math.max(0.6, pitch / Math.max(1e-3, Math.abs(w0)) - 0.75);
          if (w0 !== 0 && autoT > dwell) {
            target = nearest(theta) + Math.sign(w0) * pitch;
            phase = "snap";
            soft = true;
            autoT = 0;
          }
        }
      } else if (phase === "drag") {
        dragVel *= Math.exp(-dt * 6);
        omega = dragVel;
      } else if (phase === "wheel") {
        wheelT += dt;
        omega = dragVel;
        dragVel *= Math.exp(-dt * 4);
        if (wheelT > 0.14) phase = "glide";
      } else if (phase === "glide") {
        omega *= Math.exp(-dt * 1.7);
        theta += omega * dt;
        if (Math.abs(omega) < 1.3) {
          // land on the card the glide was heading for
          target = nearest(theta + omega * 0.32);
          phase = "snap";
        }
      } else if (phase === "snap") {
        const k = soft ? 30 : 46;
        omega += (k * (target - theta) - 2 * 0.7 * Math.sqrt(k) * omega) * dt;
        theta += omega * dt;
        if (Math.abs(target - theta) < 1e-4 && Math.abs(omega) < 2e-3) {
          theta = target;
          omega = 0;
          phase = soft ? "auto" : "rest";
          restT = 0;
          autoT = 0;
        }
      } else if (phase === "rest") {
        restT += dt;
        if (w0 !== 0 && restT > 2.6) {
          phase = "auto";
          autoT = 0;
        }
      }
      // keep theta bounded without a visible jump
      if (Math.abs(theta) > 1e4) {
        const wrap = Math.round(theta / TAU) * TAU;
        theta -= wrap;
        target -= wrap;
      }

      // liquid: squash / lean with the spin, an underdamped spring wobbles it back
      const vn = Math.tanh(omega / 3);
      const calm = reduce ? 0 : 1;
      [sp.sq, sp.sqv] = spring(sp.sq, sp.sqv, calm * 0.34 * Math.abs(vn), 190, 7.5, dt);
      [sp.ln, sp.lnv] = spring(sp.ln, sp.lnv, calm * -0.075 * vn, 150, 8, dt);
      let tx = calm * 0.05 * vn * front.w;
      let ty = 0;
      if (o.followPointer && !reduce) {
        if (hover) {
          tx += clamp((hover.x - front.x) * 0.06, -0.06 * front.w, 0.06 * front.w);
          ty += clamp((hover.y - front.y) * 0.06, -0.06 * front.h, 0.06 * front.h);
        } else {
          // idle: a slow simulated hand
          tx += Math.sin(time * 0.41) * 0.035 * front.w;
          ty += Math.sin(time * 0.57 + 1.3) * 0.04 * front.h;
        }
      }
      [sp.ox, sp.oxv] = spring(sp.ox, sp.oxv, tx, 90, 11, dt);
      [sp.oy, sp.oyv] = spring(sp.oy, sp.oyv, ty, 90, 11, dt);
      [sp.vis, sp.visv] = spring(sp.vis, sp.visv, o.glass ? 1 : 0, 140, reduce ? 24 : 13, dt);
    };

    const render = () => {
      const o = live.current;
      if (fitKey.w !== W || fitKey.h !== H || fitKey.tilt !== o.tilt || fitKey.radius !== o.radius || fitKey.aspect !== o.cardAspect || fitKey.gap !== o.gap) fit();
      if (o.tint !== tintKey) {
        tintKey = o.tint;
        try {
          tint.set(o.tint || "#ffffff");
        } catch {
          tint.set(1, 1, 1);
        }
        pu.uTint.value.copy(tint);
      }
      if (o.background !== bgKey) {
        bgKey = o.background;
        const none = !o.background || o.background === "transparent";
        pu.uHasBg.value = none ? 0 : 1;
        if (!none) pu.uBg.value.set(o.background);
      }
      const vn = Math.tanh(omega / 6);
      cardMat.uniforms.uTheta.value = theta;
      cardMat.uniforms.uVel.value = reduce ? 0 : vn;
      cardMat.uniforms.uCorner.value = clamp(o.cardRadius, 0, 0.5);

      // the slab: squashed wider and thinner, area roughly kept
      const vis = clamp(sp.vis, 0, 1.2);
      const size = 0.72 + 0.28 * vis;
      const s = Math.max(-0.2, sp.sq);
      const bw = (front.w / 2) * clamp(o.glassWidth, 0.2, 3) * size * (1 + s);
      const bh = ((front.h / 2) * clamp(o.glassHeight, 0.2, 3) * size) / (1 + s * 0.85);
      const short = Math.min(bw, bh);
      pu.uC.value = [(front.x + sp.ox) * dpr, (H - front.y - sp.oy) * dpr];
      pu.uB.value = [bw * dpr, bh * dpr];
      pu.uR.value = short * 0.62 * dpr;
      pu.uBevel.value = short * 0.44 * dpr;
      pu.uLean.value = sp.ln;
      pu.uRefr.value = clamp(o.refraction, 0, 2);
      pu.uDisp.value = clamp(o.dispersion, 0, 1);
      pu.uVis.value = Math.max(0, sp.vis);
      pu.uWob.value = Math.min(0.035, Math.abs(sp.sqv) * 0.02) * short * dpr;
      pu.uTime.value = time;

      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);

      const idx = (((Math.round(-theta / pitch) % N) + N) % N) % nImg;
      if (idx !== lastIdx) {
        const first = lastIdx < 0;
        lastIdx = idx;
        if (!first) change.current?.(idx);
      }
    };

    const settled = () =>
      (phase === "rest" || (phase === "auto" && Math.abs(omega) < 1e-4)) &&
      !held &&
      Math.abs(sp.sqv) + Math.abs(sp.lnv) + Math.abs(sp.oxv) + Math.abs(sp.oyv) + Math.abs(sp.visv) < 1e-3 &&
      Math.abs(sp.vis - (live.current.glass ? 1 : 0)) < 1e-3;

    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      time += dt;
      // fixed substeps keep the springs stable on slow frames
      const nSub = Math.ceil(dt / (1 / 120));
      for (let i = 0; i < nSub; i++) step(dt / nSub);
      render();
      dirty = false;
      // alive while visible, unless reduced motion has nothing left to move
      const keep = visible && (!reduce || !settled() || dirty);
      if (keep) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    wake();
    kick.current = () => {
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
      if (visible) wake();
    });
    io.observe(host);

    return () => {
      kick.current = () => {};
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("wheel", onWheel);
      host.removeEventListener("keydown", onKey);
      imgs.forEach((i) => (i.onload = null));
      plane.dispose();
      geo.dispose();
      cardMat.dispose();
      tex.dispose();
      rt.dispose();
      postGeo.dispose();
      postMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
    };
  }, [key, slots]);

  return (
    <div
      ref={root}
      className={["gdrum", className].filter(Boolean).join(" ")}
      role="region"
      aria-roledescription="carousel"
      aria-label={label ?? `Gallery of ${n0} images, use the arrow keys to turn`}
      tabIndex={0}
      style={{ position: "relative", overflow: "hidden", touchAction: "pan-y", cursor: "grab", outline: "none", ...style }}
    >
      <style>{`.gdrum:focus-visible{box-shadow:inset 0 0 0 2px rgba(255,255,255,.55)}`}</style>
    </div>
  );
}
