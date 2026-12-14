"use client";

import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import * as THREE from "three";

/**
 * DepthTunnel: a gallery hung along a corridor in space. Scrolling flies the camera forward past
 * frames on both walls; the camera follows on a spring, sways with the pointer, and speed shows up as
 * frames stretching along the flight axis plus a radial streak toward the vanishing point. Each frame
 * is a thin glass plate: bevelled rim that refracts and splits the image, fresnel edge, and glints
 * that slide across as you pass. One instanced draw for all frames, one for their floor reflection.
 */
export type DepthTunnelProps = {
  /** Image URLs (need CORS headers on another origin). Each is cover-fitted into a frame. */
  images: string[];
  /** Scroll container to read progress from; defaults to the window. */
  root?: RefObject<HTMLElement | null>;
  /** 0-1 override for the scroll progress. */
  progress?: number;
  /** Distance between consecutive frames along the corridor, in frame heights. */
  spacing?: number;
  /** Half width of the corridor, in frame heights. */
  spread?: number;
  /** Fog density, 0 (clear to the far end) to 1 (only the nearest frames). */
  fog?: number;
  /** Idle autoplay in frames per second (starts after 1.5 s without input); 0 turns it off. */
  speed?: number;
  /** Seconds between short forward surges during idle autoplay; 0 turns them off. */
  surge?: number;
  /** Strength of the speed effects (stretch, streak, colour split); 0 keeps everything crisp. */
  stretch?: number;
  /** Repeat the images forever; false stops at the first and last frame. */
  loop?: boolean;
  /** Background and fog colour. */
  background?: string;
  /** Glass plates (bevel, refraction, glints) instead of flat prints. */
  glass?: boolean;
  /** Frame width / height. */
  aspect?: number;
  /** Drag, wheel and arrow keys move through the corridor. */
  interactive?: boolean;
  /** Called with the image index of the frame at the focus point. */
  onActiveChange?: (index: number) => void;
  /** Accessible description. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

// world units: one frame is 1 tall
const MARGIN = 0.024; // clear glass around the image
const BEVEL = 0.045;
const RADIUS = 0.034;
const THICK = 0.032; // plate thickness
const FOCUS = 4.4; // distance from the camera to the active frame
const DEPTH = 26; // how far ahead frames exist
const MAX = 48;
const FLOOR_Y = -1.18;
const CEIL_Y = 2.3;

const FRAME_VERT = /* glsl */ `
attribute vec4 aCell;
attribute vec4 aInfo;
uniform float uMirror;
uniform float uFloorY;
uniform float uStretchZ;
varying vec2 vP;
varying vec3 vW;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vN;
varying vec3 vSideN;
varying float vSide;
varying float vDepth;
varying float vH;
varying vec4 vCell;
varying vec4 vInfo;
void main() {
  vP = position.xy;
  vSide = 1.0 - abs(normal.z);
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  // speed stretches every plate along the flight axis, the far half a little more
  float dz = w.z - c.z;
  w.z = c.z + dz * (1.0 + uStretchZ * (1.0 + 0.35 * sign(-dz)));
  vH = w.y - uFloorY;
  mat3 m = mat3(instanceMatrix);
  vRight = normalize(m * vec3(1.0, 0.0, 0.0));
  vUp = normalize(m * vec3(0.0, 1.0, 0.0));
  vN = normalize(m * vec3(0.0, 0.0, 1.0));
  vSideN = normalize(m * normal);
  if (uMirror > 0.5) {
    w.y = 2.0 * uFloorY - w.y;
    vRight.y = -vRight.y;
    vUp.y = -vUp.y;
    vN.y = -vN.y;
    vSideN.y = -vSideN.y;
  }
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  vCell = aCell;
  vInfo = aInfo;
  gl_Position = projectionMatrix * mv;
}`;

const FRAME_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec2 uHalf;
uniform float uMargin;
uniform float uRadius;
uniform float uBevel;
uniform float uGlass;
uniform float uMirror;
uniform vec3 uBg;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uLift;
varying vec2 vP;
varying vec3 vW;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vN;
varying vec3 vSideN;
varying float vSide;
varying float vDepth;
varying float vH;
varying vec4 vCell;
varying vec4 vInfo;

float sdRR(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// outward direction of the rounded rect at p
vec2 dirRR(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  vec2 g = (q.x > 0.0 && q.y > 0.0) ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  return g * vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
}
vec3 img(vec2 q) {
  vec2 ib = uHalf - uMargin;
  vec2 uv = clamp(q / (2.0 * ib) + 0.5, 0.0, 1.0);
  return texture2D(uAtlas, vCell.xy + uv * vCell.zw).rgb;
}
// studio lights seen in reflection: slanted strips beside the corridor and a ceiling wash.
// R changes with the view, so the strips slide across a plate as the camera passes it.
// Each strip is widened by its screen-space rate of change so it never thins below a pixel.
float strip(float x, float c, float w, float fw) {
  float we = sqrt(w * w + fw * fw);
  return exp(-pow((x - c) / we, 2.0)) * (w / we);
}
float env(vec3 R) {
  float az = atan(R.z, abs(R.x)) + R.y * 0.55;
  float fw = fwidth(az) * 1.2;
  float vert = smoothstep(0.9, 0.2, abs(R.y - 0.05));
  float s = strip(az, 0.50, 0.028, fw) + strip(az, 0.66, 0.035, fw) * 0.5 + strip(az, 1.30, 0.03, fw) * 0.6;
  return s * vert + smoothstep(0.5, 1.0, R.y) * 0.12;
}

void main() {
  vec3 V = normalize(cameraPosition - vW);
  float act = vInfo.x;
  float f = smoothstep(uFogStart, uFogEnd, vDepth);
  vec3 col;
  float alpha;

  if (vSide > 0.5) {
    // the plate's cut edge: a bright sliver of glass that flares at grazing angles
    vec3 N = normalize(vSideN);
    float ndv = abs(dot(N, V));
    float e = env(reflect(-V, N));
    vec3 edge = uBg * 2.2 + uLift * 3.0;
    col = mix(edge, vec3(1.0), (0.10 + 0.35 * pow(1.0 - ndv, 2.0) + 0.6 * e) * uGlass);
    col = mix(edge * 1.4, col, uGlass);
    alpha = mix(0.92, 0.85, uGlass) * vInfo.y;
  } else {
    float d = sdRR(vP, uHalf, uRadius);
    float aa = max(fwidth(d), 1e-4);
    float cov = clamp(0.5 - d / aa, 0.0, 1.0);
    if (cov <= 0.0) discard;

    vec2 g = dirRR(vP, uHalf, uRadius);
    float t = clamp(-d / uBevel, 0.0, 1.0);
    float s = 1.0 - t;
    float slope = s * sqrt(s) * uGlass; // rounded bevel: steep at the rim, flat inside

    vec3 F = vN;
    if (dot(F, V) < 0.0) F = -F;
    vec3 nl = normalize(vec3(g * slope * 1.4, 1.0));
    vec3 N = normalize(vRight * nl.x + vUp * nl.y + F * nl.z);

    // refraction through the bevel: the rim pulls the image outward and splits it
    float k = uBevel * 1.1 * slope * slope;
    vec2 qG = vP - g * k;
    vec3 im = vec3(img(vP - g * k * 1.22).r, img(qG).g, img(vP - g * k * 0.80).b);
    float di = sdRR(qG, uHalf - uMargin, max(uRadius - uMargin, 0.004));
    float aai = max(fwidth(di), 1e-4);
    float imask = clamp(0.5 - di / aai, 0.0, 1.0);

    float lum = dot(im, vec3(0.2126, 0.7152, 0.0722));
    im = mix(vec3(lum), im, mix(0.7, 1.0, act)) * mix(0.62, 1.0, act);
    // the print sits under the glass: a soft contact shadow along its edge
    im *= mix(1.0, 0.8, smoothstep(-0.025, 0.0, di) * uGlass);

    vec3 glassBody = uBg * 1.5 + uLift;
    col = mix(glassBody, im, imask);

    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fr = pow(1.0 - ndv, 4.0);
    float e = env(reflect(-V, N));
    // top bevel catches light, bottom bevel falls into shade
    float shade = dot(nl.xy, vec2(0.2, 0.95)) * slope;
    float rim = exp(d / (aa * 1.3)); // hairline at the very edge
    float spec = e * (0.07 + 0.75 * slope) + fr * 0.35 + rim * 0.22 + max(shade, 0.0) * 0.12;
    col = col * (1.0 + min(shade, 0.0) * 0.7 * uGlass) + spec * uGlass * mix(0.6, 1.0, act);
    alpha = cov * mix(mix(0.5, 1.0, 1.0 - uGlass), 1.0, imask) * vInfo.y;
  }

  if (uMirror > 0.5) alpha *= 0.085 * exp(-vH * 1.1);
  col = mix(col, uBg, f);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;


const FLOOR_VERT = /* glsl */ `
varying vec3 vW;
varying float vDepth;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FLOOR_FRAG = /* glsl */ `
uniform vec3 uBg;
uniform float uSpacing;
uniform float uSpread;
uniform float uSpeed;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uAmp;
varying vec3 vW;
varying float vDepth;
float line(float v, float w) {
  float fw = max(fwidth(v), 1e-5);
  float dd = abs(fract(v + 0.5) - 0.5);
  return clamp(1.0 - dd / (fw * w), 0.0, 1.0) * (1.0 - smoothstep(0.12, 0.45, fw));
}
void main() {
  // hairline grid: cross lines once per frame, rails under each wall and a faint centre pair
  float cross = line(vW.z / uSpacing, 1.0);
  float ax = abs(vW.x);
  float fx = max(fwidth(ax), 1e-5);
  float rail = clamp(1.0 - abs(ax - uSpread * 1.18) / fx, 0.0, 1.0)
             + 0.45 * clamp(1.0 - abs(ax - uSpread * 0.42) / fx, 0.0, 1.0);
  // dashes on the rails that lengthen into streaks with speed
  float dash = smoothstep(0.0, 0.08, fract(vW.z * 0.35)) * step(fract(vW.z * 0.35), mix(0.18, 0.96, uSpeed));
  float a = cross * 0.035 + rail * (0.05 + 0.2 * dash * (0.3 + 0.7 * uSpeed));
  float near = smoothstep(0.4, 2.6, vDepth);
  float f = smoothstep(uFogStart, uFogEnd, vDepth);
  // hairlines lighter than a dark background, darker than a light one
  vec3 ink = dot(uBg, vec3(0.2126, 0.7152, 0.0722)) > 0.25 ? vec3(0.0) : vec3(1.0);
  vec3 col = mix(uBg, ink, 0.55);
  gl_FragColor = vec4(col, a * near * (1.0 - f) * uAmp);
  #include <colorspace_fragment>
}`;

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uC;
uniform float uAmt;
uniform float uAsp;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 col;
  if (uAmt < 0.002) {
    col = texture2D(tScene, vUv).rgb;
  } else {
    // radial streak toward the vanishing point, longer and more split toward the screen edges
    vec2 d = vUv - uC;
    float L = length(d * vec2(uAsp, 1.0));
    float k = uAmt * 0.09 * smoothstep(0.06, 0.8, L);
    float ca = uAmt * 0.018 * L * L;
    float j = hash(gl_FragCoord.xy) / 12.0;
    vec3 acc = vec3(0.0);
    float ws = 0.0;
    for (int i = 0; i < 12; i++) {
      float f = float(i) / 12.0 + j;
      float sc = 1.0 - k * f;
      float w = 1.0 - 0.7 * f;
      acc.r += texture2D(tScene, uC + d * sc * (1.0 + ca)).r * w;
      acc.g += texture2D(tScene, uC + d * sc).g * w;
      acc.b += texture2D(tScene, uC + d * sc * (1.0 - ca)).b * w;
      ws += w;
    }
    col = acc / ws;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const hash = (k: number, salt: number) => {
  const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Slot = { x: number; y: number; ry: number; rx: number; rz: number };

// where frame k hangs: alternating walls, angled toward the centre, a few floating nearer the middle
function layout(k: number, spread: number): Slot {
  const side = k % 2 === 0 ? -1 : 1;
  const r = hash(k, 1);
  if (k % 7 === 4) {
    return { x: side * spread * (0.5 + 0.08 * r), y: 0.42 + 0.2 * hash(k, 3), ry: -side * (0.12 + 0.1 * r), rx: -0.04, rz: side * 0.02 };
  }
  return {
    x: side * spread * (0.94 + 0.12 * r),
    // salon hanging: every fourth frame sits a row higher
    y: (hash(k, 2) - 0.5) * 0.4 + (k % 4 === 2 ? 0.95 : k % 4 === 0 ? -0.12 : 0.1),
    // most hang flat-ish on the wall, about a quarter turn toward the corridor
    ry: -side * (k % 3 === 1 ? 0.6 + 0.16 * hash(k, 4) : 1.1 + 0.2 * hash(k, 4)),
    rx: (hash(k, 5) - 0.5) * 0.06,
    rz: (hash(k, 6) - 0.5) * 0.05,
  };
}

export function DepthTunnel({
  images,
  root,
  progress,
  spacing = 1.7,
  spread = 1.9,
  fog = 0.45,
  speed = 0.35,
  surge = 0,
  stretch = 1,
  loop = true,
  background = "#111113",
  glass = true,
  aspect = 16 / 11,
  interactive = true,
  onActiveChange,
  label,
  className,
  style,
}: DepthTunnelProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ root, progress, spacing, spread, fog, speed, surge, stretch, loop, background, glass, interactive, onActiveChange });
  const kick = useRef(() => {});
  useEffect(() => {
    live.current = { root, progress, spacing, spread, fog, speed, surge, stretch, loop, background, glass, interactive, onActiveChange };
    kick.current();
  });
  const key = images.join("\n");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const urls = key ? key.split("\n") : [];
    if (!urls.length) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const cv = renderer.domElement;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(cv);

    const bg = new THREE.Color(live.current.background);
    renderer.setClearColor(bg, 1);

    // atlas: every image cover-cropped into a cell, with a gutter so mips don't bleed
    const n = urls.length;
    const period = n % 2 ? n * 2 : n; // layout repeats with an even period so the walls keep alternating
    const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);
    let cw = 720;
    let ch = Math.round(cw / aspect);
    let cols = Math.max(1, Math.round(Math.sqrt((n * ch) / cw)));
    let rows = Math.ceil(n / cols);
    const fit = Math.min(1, maxTex / (cols * cw), maxTex / (rows * ch));
    cw = Math.floor(cw * fit);
    ch = Math.floor(ch * fit);
    if (cols * cw > maxTex) cols = Math.floor(maxTex / cw);
    rows = Math.ceil(n / cols);
    const G = 6;
    const atlas = document.createElement("canvas");
    atlas.width = cols * cw;
    atlas.height = rows * ch;
    const ctx = atlas.getContext("2d")!;
    const surface = new THREE.Color(live.current.background).lerp(new THREE.Color("#ffffff"), 0.07);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `#${surface.getHexString()}`;
      ctx.fillRect((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
    }
    const tex = new THREE.CanvasTexture(atlas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    const cells = Array.from({ length: n }, (_, i) => {
      const cx = i % cols;
      const cy = Math.floor(i / cols);
      return [(cx * cw + G) / atlas.width, 1 - (cy * ch + ch - G) / atlas.height, (cw - 2 * G) / atlas.width, (ch - 2 * G) / atlas.height];
    });
    let texDirty = false;
    let lastUpload = 0;
    const imgs = urls.map((src, i) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
        const w = cw / s;
        const h = ch / s;
        ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        texDirty = true;
        wake();
      };
      img.src = src;
      return img;
    });

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 80);
    camera.rotation.order = "YXZ";
    const half = new THREE.Vector2(aspect / 2 + MARGIN, 0.5 + MARGIN);
    // a thin extruded plate with rounded corners: caps carry the print, sides are the cut glass edge
    const shape = new THREE.Shape();
    {
      const hx = half.x;
      const hy = half.y;
      const r = RADIUS;
      shape.moveTo(-hx + r, -hy);
      shape.lineTo(hx - r, -hy);
      shape.absarc(hx - r, -hy + r, r, -Math.PI / 2, 0, false);
      shape.lineTo(hx, hy - r);
      shape.absarc(hx - r, hy - r, r, 0, Math.PI / 2, false);
      shape.lineTo(-hx + r, hy);
      shape.absarc(-hx + r, hy - r, r, Math.PI / 2, Math.PI, false);
      shape.lineTo(-hx, -hy + r);
      shape.absarc(-hx + r, -hy + r, r, Math.PI, Math.PI * 1.5, false);
    }
    const ext = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false, curveSegments: 5 });
    ext.translate(0, 0, -THICK);
    // sides first, caps last: the cap then blends over its own edge instead of z-fighting it
    const geo = new THREE.BufferGeometry();
    {
      const groups = [...ext.groups].sort((a, b) => (b.materialIndex ?? 0) - (a.materialIndex ?? 0));
      for (const name of ["position", "normal"]) {
        const src = ext.getAttribute(name) as THREE.BufferAttribute;
        const out = new Float32Array(src.count * 3);
        let o = 0;
        for (const g of groups) {
          const part = (src.array as Float32Array).subarray(g.start * 3, (g.start + g.count) * 3);
          out.set(part, o);
          o += part.length;
        }
        geo.setAttribute(name, new THREE.BufferAttribute(out, 3));
      }
      ext.dispose();
    }
    const aCell = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    const aInfo = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    aCell.setUsage(THREE.DynamicDrawUsage);
    aInfo.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aCell", aCell);
    geo.setAttribute("aInfo", aInfo);

    const shared = {
      uAtlas: { value: tex },
      uHalf: { value: half },
      uMargin: { value: MARGIN },
      uRadius: { value: RADIUS },
      uBevel: { value: BEVEL },
      uGlass: { value: live.current.glass ? 1 : 0 },
      uBg: { value: bg.clone() },
      uFogStart: { value: 2 },
      uFogEnd: { value: 20 },
      uFloorY: { value: FLOOR_Y },
      uStretchZ: { value: 0 },
      uLift: { value: 0.012 },
    };
    const frameMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uMirror: { value: 0 } },
      vertexShader: FRAME_VERT,
      fragmentShader: FRAME_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    });
    const mirrorMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uMirror: { value: 1 } },
      vertexShader: FRAME_VERT,
      fragmentShader: FRAME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide, // mirrored, so the winding flips
    });
    const frames = new THREE.InstancedMesh(geo, frameMat, MAX);
    frames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    frames.frustumCulled = false;
    frames.renderOrder = 2;
    const mirror = new THREE.InstancedMesh(geo, mirrorMat, MAX);
    mirror.instanceMatrix = frames.instanceMatrix;
    mirror.frustumCulled = false;
    mirror.renderOrder = 0;

    const floorGeo = new THREE.PlaneGeometry(40, DEPTH + 14);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uBg: shared.uBg,
        uFogStart: shared.uFogStart,
        uFogEnd: shared.uFogEnd,
        uSpacing: { value: 1 },
        uSpread: { value: 1 },
        uSpeed: { value: 0 },
        uAmp: { value: 1 },
      },
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = FLOOR_Y;
    floor.frustumCulled = false;
    floor.renderOrder = 1;
    // the same hairlines overhead, fainter, close the corridor without drawing walls
    const ceilMat = floorMat.clone();
    ceilMat.uniforms = { ...floorMat.uniforms, uAmp: { value: 0.32 } };
    ceilMat.side = THREE.BackSide;
    const ceil = new THREE.Mesh(floorGeo, ceilMat);
    ceil.position.y = CEIL_Y;
    ceil.frustumCulled = false;
    ceil.renderOrder = 1;
    scene.add(mirror, floor, ceil, frames);

    // post pass: radial streak + colour split, then sRGB out
    const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType, depthBuffer: true });
    const postGeo = new THREE.BufferGeometry();
    postGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    postGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const postMat = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: rt.texture }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uAmt: { value: 0 }, uAsp: { value: 1 } },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const post = new THREE.Mesh(postGeo, postMat);
    post.frustumCulled = false;
    const postScene = new THREE.Scene();
    postScene.add(post);
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    let W = 1;
    let H = 1;
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      // DPR capped at 2 and to ~2.4 MP so the post pass stays cheap on integrated GPUs
      const dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.4e6 / (W * H)));
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
      const asp = W / H;
      camera.aspect = asp;
      // keep at least ~64 deg horizontally so narrow boxes still see both walls
      camera.fov = Math.max(50, (2 * Math.atan(Math.tan((32 * Math.PI) / 180) / asp) * 180) / Math.PI);
      camera.updateProjectionMatrix();
      postMat.uniforms.uAsp.value = asp;
    };
    resize();

    // positions are in frames
    const st = {
      pos: 0,
      vel: 0,
      offset: 0,
      fling: 0,
      auto: 0,
      autoT: 0,
      base: 0,
      lastRaw: null as number | null,
      fx: 0,
      sx: 0,
      sy: 0,
      svx: 0,
      svy: 0,
      px: 0,
      py: 0,
      lastPointer: -1e9,
      lastInput: -1e9,
      glass: live.current.glass ? 1 : 0,
      active: -1,
      time: 0,
    };
    let drag: { id: number; x: number; y: number; t: number; v: number } | null = null;

    const readRaw = () => {
      const o = live.current;
      if (o.progress !== undefined && o.progress !== null) return Math.min(1, Math.max(0, o.progress));
      const box = o.root?.current;
      if (box) {
        const m = box.scrollHeight - box.clientHeight;
        return m > 0 ? box.scrollTop / m : 0;
      }
      const m = document.documentElement.scrollHeight - innerHeight;
      return m > 0 ? scrollY / m : 0;
    };
    const span = () => (live.current.loop ? period : Math.max(0, n - 1));
    const target = () => st.base + st.offset;
    const input = () => {
      st.lastInput = performance.now();
      wake();
    };

    const onDown = (e: PointerEvent) => {
      if (!live.current.interactive || drag || e.button > 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), v: 0 };
      st.fling = 0;
      el.setPointerCapture(e.pointerId);
      el.style.cursor = "grabbing";
      input();
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      st.px = ((e.clientX - r.left) / r.width) * 2 - 1;
      st.py = ((e.clientY - r.top) / r.height) * 2 - 1;
      st.lastPointer = performance.now();
      if (!drag || drag.id !== e.pointerId) {
        input();
        return;
      }
      const now = performance.now();
      const d = (-(e.clientY - drag.y) - 0.6 * (e.clientX - drag.x)) / (Math.min(W, H) * 0.34);
      st.offset += d;
      const dt = Math.max(1, now - drag.t) / 1000;
      drag.v = drag.v * 0.6 + (d / dt) * 0.4;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.t = now;
      input();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      st.fling = performance.now() - drag.t < 80 ? Math.max(-14, Math.min(14, drag.v)) : 0;
      drag = null;
      el.style.cursor = "";
      input();
    };
    const onWheel = (e: WheelEvent) => {
      const o = live.current;
      if (!o.interactive) return;
      // if a scroll container drives the camera, let the wheel scroll it natively
      if (o.progress === undefined || o.progress === null) {
        const box = o.root?.current;
        const scrollable = box ? box.scrollHeight > box.clientHeight + 1 : document.documentElement.scrollHeight > innerHeight + 1;
        if (scrollable) {
          input();
          return;
        }
      }
      e.preventDefault();
      const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      st.offset += ((e.deltaY + e.deltaX) * px) / (H * 0.9);
      input();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!live.current.interactive) return;
      const dir = e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "PageDown" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "PageUp" ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      const t = target();
      st.offset += Math.round(t) + dir - t;
      st.fling = 0;
      input();
    };
    const onLeave = () => {
      st.lastPointer = -1e9;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("keydown", onKey);
    const scrollTarget: HTMLElement | Window = live.current.root?.current ?? window;
    const onScroll = () => wake();
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eul = new THREE.Euler(0, 0, 0, "YXZ");
    const vpos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const vp = new THREE.Vector3();
    const list: { k: number; ahead: number }[] = [];

    let raf = 0;
    let last = 0;
    let visible = true;
    let first = true;

    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      st.time += dt;
      const o = live.current;
      const s = Math.max(0.6, o.spacing);

      // scroll / progress base, unwrapped in loop mode so jumping from the end back to 0 is seamless
      const raw = readRaw() * span();
      if (st.lastRaw === null) st.lastRaw = raw;
      let db = raw - st.lastRaw;
      st.lastRaw = raw;
      const sp = span();
      if (o.loop && sp > 0) db -= Math.round(db / sp) * sp;
      if (Math.abs(db) > 1e-6) st.lastInput = now;
      st.base += db;

      // idle autoplay (with an occasional surge so the speed effects show)
      const idle = !reduce && !drag && o.speed !== 0 && now - st.lastInput > 1500;
      if (idle) st.autoT += dt;
      else st.autoT = 0;
      st.auto += ((idle ? o.speed : 0) - st.auto) * (1 - Math.exp(-dt * (idle ? 1.2 : 8)));
      let bump = 0;
      if (idle && o.surge > 0 && st.autoT > 2.2) {
        const T = 1.9;
        const ph = (st.autoT - 2.2) % Math.max(o.surge, T + 0.5);
        if (ph < T) bump = Math.sign(o.speed) * 4.2 * Math.sin((Math.PI * ph) / T) ** 2;
      }
      st.offset += (st.auto + bump) * dt;
      if (!drag && st.fling) {
        st.offset += st.fling * dt;
        st.fling *= Math.exp(-dt * 3.2);
        if (Math.abs(st.fling) < 0.01) st.fling = 0;
      }
      if (!o.loop) {
        const t = Math.min(n - 1, Math.max(0, target()));
        st.offset = t - st.base;
      }

      // camera spring (slightly underdamped so it lands with a little give)
      const goal = target();
      if (first) {
        st.pos = goal;
        first = false;
      }
      if (reduce) {
        st.pos += (goal - st.pos) * (1 - Math.exp(-dt * 5));
        st.vel = 0;
      } else {
        const K = 40;
        const C = 2 * Math.sqrt(K) * 0.84;
        const steps = Math.ceil(dt / (1 / 120));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          st.vel += (K * (goal - st.pos) - C * st.vel) * h;
          st.pos += st.vel * h;
        }
      }

      // speed effects: fast attack, slow release
      const vu = Math.abs(st.vel) * s;
      const fxGoal = reduce ? 0 : smooth(1.0, 9, vu) * Math.max(0, o.stretch);
      st.fx += (fxGoal - st.fx) * (1 - Math.exp(-dt * (fxGoal > st.fx ? 10 : 3.5)));

      // sway: real pointer while it's around, otherwise a slow figure-eight
      const real = now - st.lastPointer < 1500;
      const tx = reduce ? 0 : real ? st.px : 0.55 * Math.sin(st.time * 0.23);
      const ty = reduce ? 0 : real ? st.py : 0.4 * Math.sin(st.time * 0.31 + 1.2);
      const KS = 9;
      const CS = 2 * Math.sqrt(KS);
      st.svx += (KS * (tx - st.sx) - CS * st.svx) * dt;
      st.svy += (KS * (ty - st.sy) - CS * st.svy) * dt;
      st.sx += st.svx * dt;
      st.sy += st.svy * dt;

      st.glass += ((o.glass ? 1 : 0) - st.glass) * (1 - Math.exp(-dt * 6));

      const camZ = -st.pos * s + FOCUS;
      camera.position.set(st.sx * 0.22, 0.2 - st.sy * 0.12, camZ);
      camera.rotation.set(-0.075 + st.sy * 0.05, -st.sx * 0.075, -st.sx * 0.022 - st.svx * 0.01);
      camera.updateMatrixWorld();

      // frames in view, sorted far to near so the glass blends correctly
      list.length = 0;
      let k0 = Math.ceil(st.pos - (FOCUS + 1.8) / s);
      let k1 = Math.floor(st.pos + (DEPTH - FOCUS) / s);
      if (!o.loop) {
        k0 = Math.max(0, k0);
        k1 = Math.min(n - 1, k1);
      }
      for (let k = k0; k <= k1 && list.length < MAX; k++) list.push({ k, ahead: FOCUS + (k - st.pos) * s });
      list.sort((a, b) => b.ahead - a.ahead);
      for (let i = 0; i < list.length; i++) {
        const { k, ahead } = list[i];
        const L = layout(mod(k, period), o.spread);
        eul.set(L.rx, L.ry, L.rz, "YXZ");
        q.setFromEuler(eul);
        vpos.set(L.x, L.y, -k * s);
        m4.compose(vpos, q, one);
        frames.setMatrixAt(i, m4);
        const c = cells[mod(k, n)];
        aCell.setXYZW(i, c[0], c[1], c[2], c[3]);
        const act = Math.exp(-(((k - st.pos) / 0.75) ** 2));
        const alpha = (1 - smooth(DEPTH - 4, DEPTH, ahead)) * smooth(-1.6, 0.4, ahead);
        aInfo.setXYZW(i, act, alpha, 0, 0);
      }
      frames.count = mirror.count = list.length;
      frames.instanceMatrix.needsUpdate = true;
      aCell.needsUpdate = true;
      aInfo.needsUpdate = true;

      const active = mod(Math.round(st.pos), n);
      if (active !== st.active) {
        st.active = active;
        o.onActiveChange?.(active);
      }

      bg.set(o.background);
      renderer.setClearColor(bg, 1);
      shared.uBg.value.copy(bg);
      shared.uLift.value = bg.r + bg.g + bg.b > 1.2 ? -0.03 : 0.012;
      shared.uGlass.value = st.glass;
      const fog = Math.min(1, Math.max(0, o.fog));
      shared.uFogEnd.value = DEPTH * (1.15 - 0.72 * fog);
      shared.uFogStart.value = FOCUS * (1.2 - 0.6 * fog);
      shared.uStretchZ.value = st.fx * 0.65;
      floorMat.uniforms.uSpacing.value = s;
      floorMat.uniforms.uSpread.value = o.spread;
      floorMat.uniforms.uSpeed.value = Math.min(1, st.fx);
      floor.position.z = ceil.position.z = camZ - (DEPTH + 14) / 2 + 5;

      vp.set(camera.position.x, camera.position.y, camZ - 1000).project(camera);
      postMat.uniforms.uC.value.set(vp.x * 0.5 + 0.5, vp.y * 0.5 + 0.5);
      postMat.uniforms.uAmt.value = st.fx;

      if (texDirty && now - lastUpload > 120) {
        tex.needsUpdate = true;
        texDirty = false;
        lastUpload = now;
      }

      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);

      const settled =
        !drag &&
        !idle &&
        st.fling === 0 &&
        Math.abs(goal - st.pos) < 1e-4 &&
        Math.abs(st.vel) < 1e-4 &&
        st.fx < 1e-3 &&
        Math.abs(st.svx) + Math.abs(st.svy) < 1e-4 &&
        Math.abs(tx - st.sx) + Math.abs(ty - st.sy) < 1e-4 &&
        Math.abs(st.glass - (o.glass ? 1 : 0)) < 1e-3 &&
        !texDirty;
      // with motion on, the idle sway keeps it alive; reduced motion sleeps once settled (scroll/input wake it)
      if (visible && (!reduce || !settled)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    wake();
    kick.current = wake;

    const ro = new ResizeObserver(() => {
      resize();
      wake();
    });
    ro.observe(el);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) wake();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
      }
    });
    io.observe(el);

    return () => {
      kick.current = () => {};
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("keydown", onKey);
      scrollTarget.removeEventListener("scroll", onScroll);
      imgs.forEach((i) => {
        i.onload = null;
      });
      geo.dispose();
      floorGeo.dispose();
      postGeo.dispose();
      frameMat.dispose();
      mirrorMat.dispose();
      floorMat.dispose();
      ceilMat.dispose();
      postMat.dispose();
      tex.dispose();
      rt.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
    };
  }, [key, aspect]);

  return (
    <div
      ref={host}
      className={className}
      tabIndex={interactive ? 0 : undefined}
      role="region"
      aria-roledescription="carousel"
      aria-label={label ?? `Gallery corridor, ${images.length} images`}
      style={{
        position: "relative",
        overflow: "hidden",
        background,
        touchAction: progress === undefined ? "pan-y" : "none",
        cursor: interactive ? "grab" : undefined,
        outline: "none",
        ...style,
      }}
    />
  );
}
