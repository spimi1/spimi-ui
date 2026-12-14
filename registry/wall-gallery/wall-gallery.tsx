"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type WallGalleryProps = {
  /** Image URLs (need CORS headers on another origin). They repeat when there are more cards than images. */
  images: string[];
  /** Number of cards. Defaults to the number of images. */
  count?: number;
  /** Idle scroll speed (0 = still). Paused for reduced motion. */
  speed?: number;
  /** Card size multiplier. */
  cardSize?: number;
  /** Card width / height. Images are cover-fitted whatever their own aspect. */
  cardAspect?: number;
  /** Corner radius as a share of the card height. */
  cardRadius?: number;
  /** Spread of the fly-in start times across the cards, in seconds (intro, and the re-flow when the row count changes). */
  stagger?: number;
  /** Called with the card index and its image when a card is clicked. */
  onSelect?: (index: number, src: string) => void;
  /** Accessible description. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

const VERT = /* glsl */ `
attribute vec3 aFx;   // bend, dim, lift
attribute vec2 aImg;  // atlas cell, image aspect
uniform float uAspect;
uniform float uExpand;
uniform float uShadow;
varying vec2 vUv;
varying vec2 vLocal;
varying vec3 vN;
varying vec3 vView;
varying vec2 vImg;
varying vec3 vFx;
varying float vDepth;
void main() {
  vec3 p = position;
  p.xy *= uExpand;
  // velocity bend: the edges lag behind the centre (z is in card heights after the instance scale)
  float bx = 2.0 * p.x;
  float by = 2.0 * p.y;
  p.z -= aFx.x * (bx * bx + 0.25 * by * by);
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  if (uShadow > 0.5) {
    // the shadow sits behind its card along the view ray, a little lower; lifted cards cast it further
    float s = length(instanceMatrix[1].xyz);
    mv.y -= (0.07 + 0.16 * aFx.z) * s;
    mv.z -= (0.22 + 0.45 * aFx.z) * s;
  }
  // normal of the bent surface; instance scale is (aspect, 1, 1) * h, hence the 1/aspect^2
  vec3 n = vec3(8.0 * aFx.x * p.x / (uAspect * uAspect), 2.0 * aFx.x * p.y, 1.0);
  vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * n);
  vView = mv.xyz;
  vUv = uv;
  vLocal = p.xy * vec2(uAspect, 1.0);
  vImg = aImg;
  vFx = aFx;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const SD = /* glsl */ `
float sdCard(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec2 uGrid;
uniform vec2 uPad;
uniform float uAspect;
uniform float uRadius;
uniform vec2 uFade;
varying vec2 vUv;
varying vec2 vLocal;
varying vec3 vN;
varying vec3 vView;
varying vec2 vImg;
varying vec3 vFx;
varying float vDepth;
${SD}
void main() {
  float sd = sdCard(vLocal, vec2(uAspect, 1.0) * 0.5, uRadius);
  float alpha = clamp(0.5 - sd / max(fwidth(sd), 1e-5), 0.0, 1.0);
  if (alpha < 0.004) discard;
  bool front = gl_FrontFacing;
  vec2 uv = vUv;
  if (!front) uv.x = 1.0 - uv.x;
  float ia = vImg.y;
  vec2 k = ia > uAspect ? vec2(uAspect / ia, 1.0) : vec2(1.0, ia / uAspect);
  uv = (uv - 0.5) * k + 0.5;
  uv.y = 1.0 - uv.y;
  float id = vImg.x + 0.5;
  vec2 cell = vec2(floor(mod(id, uGrid.x)), floor(id / uGrid.x));
  vec3 col = texture2D(uAtlas, (cell + uPad + uv * (1.0 - 2.0 * uPad)) / uGrid).rgb;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

  vec3 N = normalize(vN);
  if (!front) N = -N;
  vec3 V = normalize(-vView);
  float facing = clamp(dot(N, V), 0.0, 1.0);
  col *= 0.8 + 0.2 * facing;
  // glossy print: a soft key light that slides over the card as it turns or bends
  vec3 H = normalize(normalize(vec3(-0.35, 0.8, 0.5)) + V);
  float nh = max(dot(N, H), 0.0);
  vec3 spec = vec3(pow(nh, 70.0) * 0.28 + pow(nh, 9.0) * 0.035);

  // thickness: a darker band at the border and a hairline of light just inside it
  float edge = smoothstep(-0.05, 0.0, sd);
  col *= 1.0 - 0.32 * edge;
  float hair = smoothstep(-0.034, -0.024, sd) * (1.0 - smoothstep(-0.02, -0.01, sd));
  col += hair * 0.07 * (0.6 + 0.4 * clamp(vLocal.y * 2.0, -1.0, 1.0));

  if (!front) col = mix(col, vec3(luma), 0.45) * 0.72;

  float d = smoothstep(uFade.x, uFade.y, vDepth);
  col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), 0.5 * d);
  col *= 1.0 - 0.3 * d;
  col *= 1.0 - 0.3 * vFx.y;
  col *= 1.0 + 0.06 * vFx.z;
  gl_FragColor = vec4(col + spec * (1.0 - 0.6 * d), alpha);
  #include <colorspace_fragment>
}`;

const SHADOW_FRAG = /* glsl */ `
uniform float uAspect;
uniform float uRadius;
uniform float uStrength;
uniform vec2 uFade;
varying vec2 vLocal;
varying vec3 vFx;
varying float vDepth;
${SD}
void main() {
  float sd = sdCard(vLocal, vec2(uAspect, 1.0) * 0.5, uRadius);
  float soft = 0.12 + 0.22 * vFx.z;
  float a = 1.0 - smoothstep(-soft, soft * 1.4, sd);
  float d = smoothstep(uFade.x, uFade.y, vDepth);
  a *= uStrength * (1.0 - 0.55 * d) * (1.0 - 0.35 * vFx.z);
  gl_FragColor = vec4(0.03, 0.03, 0.04, a);
}`;

const CSS = `.wg-root{outline:none}.wg-root:focus-visible{box-shadow:inset 0 0 0 2px rgba(21,57,255,.55)}`;

const FOV = 30;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
const K = 2.2; // scroll in world units per unit of drive.Y

type Geo = {
  w: number; // card width
  px: number; // column pitch
  py: number; // row pitch
  rows: number;
  cols: number;
  ext: [number, number]; // half extents to frame
};

function geo(n: number, sz: number, A: number, boxAspect: number): Geo {
  const w = 0.9 * sz;
  const px = w * 1.1;
  const py = (w / A) * 1.17;
  // most rows that still leave the wall wider than the box, so its wrapping ends stay out of view
  let rows = 2;
  for (let r = Math.min(6, Math.floor(n / 2)); r > 2; r--) {
    const half = (Math.ceil(n / r) * px) / 2 - px * 0.9;
    if (half >= (((r * py) / 2 + 0.25) / 0.85) * boxAspect * 1.08) {
      rows = r;
      break;
    }
  }
  const cols = Math.ceil(n / rows);
  return { w, px, py, rows, cols, ext: [Math.max(1, (cols * px) / 2 - px * 0.9), (rows * py) / 2 + 0.25] };
}

type Drive = { Y: number; T: number; t: number };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (x: number, m: number) => ((x % m) + m) % m;

const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const UP = new Vector3(0, 1, 0);

function face(q: Quaternion, n: Vector3, up: Vector3) {
  _z.copy(n).normalize();
  _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  q.setFromRotationMatrix(_m);
}

/** Target pose of card i. Returns its scale (card height in world units). */
function place(i: number, n: number, g: Geo, A: number, d: Drive, p: Vector3, q: Quaternion): number {
  // cards spread evenly over the rows (rows may differ by one card, so their pitch differs a hair)
  const row = Math.min(g.rows - 1, Math.floor((i * g.rows) / n));
  const r0 = Math.ceil((row * n) / g.rows);
  const inRow = Math.ceil(((row + 1) * n) / g.rows) - r0;
  const W = g.cols * g.px;
  const pitch = W / Math.max(1, inRow);
  const x = wrap((i - r0) * pitch + (row % 2) * pitch * 0.5 + d.Y * K + W / 2, W) - W / 2;
  const ph = 0.85 * x + 1.15 * d.t + row * 1.1;
  const c = 0.045;
  const z = c * x * x + 0.17 * Math.sin(ph);
  const dz = 2 * c * x + 0.17 * 0.85 * Math.cos(ph);
  p.set(x, ((g.rows - 1) / 2 - row) * g.py + 0.05 * Math.sin(0.7 * x + d.t * 0.9), z);
  _z.set(-dz, 0.06 * Math.cos(ph), 1);
  face(q, _z, UP);
  _q.setFromEuler(_e.set(-0.04 + d.T * 0.6, 0, 0));
  p.applyQuaternion(_q);
  q.premultiply(_q);
  // shrink to nothing at both ends so the wrap is never seen
  const f = Math.abs(x) / (W / 2);
  return (g.w / A) * (1 - smooth(0.8, 1, f));
}

type Card = {
  p: Vector3; // pose without hover
  q: Quaternion;
  s: number;
  prev: Vector3; // rendered position last frame
  p0: Vector3; // morph start
  q0: Quaternion;
  s0: number;
  off: Vector3; // control point offset of the curved path
  tumble: number;
  delay: number;
  k: number; // spring progress 0..1 (overshoots)
  kv: number;
  b: number; // bend
  bv: number;
  hov: number;
  dim: number;
};

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * WallGallery: image cards in rows on a wavy, gently curved wall in 3D that scrolls sideways without end.
 * The cards fly in on curved, staggered spring paths and re-flow the same way when a resize changes the row
 * count. Drag (or a horizontal swipe) scrolls with inertia and tips the wall, hover lifts a card toward you
 * and dims the rest, click selects. One instanced mesh draws all cards, a second their soft shadows.
 */
export function WallGallery({
  images,
  count,
  speed = 1,
  cardSize = 1,
  cardAspect = 16 / 11,
  cardRadius = 0.07,
  stagger = 0.6,
  onSelect,
  label,
  className,
  style,
}: WallGalleryProps) {
  const stage = useRef<HTMLDivElement>(null);
  const live = useRef({ speed, cardSize, cardAspect, cardRadius, stagger, onSelect, images });
  const keyRef = useRef<(k: string) => boolean>(() => false);
  const kickRef = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = { speed, cardSize, cardAspect, cardRadius, stagger, onSelect, images };
  });

  const n = Math.max(1, Math.min(200, Math.round(count ?? images.length) || 1));
  const key = `${n}\n${images.join("\n")}`;

  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const urls = key.split("\n").slice(1).filter(Boolean);
    const N = Number(key.split("\n")[0]);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      return;
    }
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const cv = renderer.domElement;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(cv);

    const scene = new Scene();
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);

    // atlas: one cell per image, stretched; the shader cover-fits with the real image aspect
    const m = Math.max(1, urls.length);
    const gx = Math.ceil(Math.sqrt(m));
    const gy = Math.ceil(m / gx);
    const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);
    const CW = Math.floor(Math.min(560, maxTex / gx));
    const CH = Math.floor(Math.min(CW / 1.4545, maxTex / gy));
    const atlas = document.createElement("canvas");
    atlas.width = gx * CW;
    atlas.height = gy * CH;
    const ctx = atlas.getContext("2d")!;
    for (let k = 0; k < m; k++) {
      ctx.fillStyle = ["#c9c9cb", "#c2c2c5", "#cfcfd1"][k % 3];
      ctx.fillRect((k % gx) * CW, Math.floor(k / gx) * CH, CW, CH);
    }
    const tex = new CanvasTexture(atlas);
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const geom = new PlaneGeometry(1, 1, 18, 12);
    const aFx = new InstancedBufferAttribute(new Float32Array(N * 3), 3);
    aFx.setUsage(DynamicDrawUsage);
    const aImg = new InstancedBufferAttribute(new Float32Array(N * 2), 2);
    for (let i = 0; i < N; i++) aImg.setXY(i, i % m, 16 / 11);
    geom.setAttribute("aFx", aFx);
    geom.setAttribute("aImg", aImg);

    const shared = {
      uAspect: { value: 16 / 11 },
      uRadius: { value: 0.07 },
      uFade: { value: new Vector2(6, 12) },
    };
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: DoubleSide,
      alphaToCoverage: true,
      uniforms: {
        ...shared,
        uExpand: { value: 1 },
        uShadow: { value: 0 },
        uAtlas: { value: tex },
        uGrid: { value: new Vector2(gx, gy) },
        uPad: { value: new Vector2(6 / CW, 6 / CH) },
      },
    });
    const shadowMat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: SHADOW_FRAG,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { ...shared, uExpand: { value: 1.5 }, uShadow: { value: 1 }, uStrength: { value: 0.26 } },
    });
    const cards = new InstancedMesh(geom, mat, N);
    cards.instanceMatrix.setUsage(DynamicDrawUsage);
    cards.frustumCulled = false;
    const shadows = new InstancedMesh(geom, shadowMat, N);
    shadows.instanceMatrix = cards.instanceMatrix;
    shadows.frustumCulled = false;
    shadows.renderOrder = 1;
    scene.add(cards, shadows);

    let texDirty = false;
    const imgs = urls.map((src, k) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        ctx.drawImage(img, (k % gx) * CW, Math.floor(k / gx) * CH, CW, CH);
        const asp = img.naturalWidth / Math.max(1, img.naturalHeight);
        for (let i = k; i < N; i += m) aImg.setY(i, asp);
        aImg.needsUpdate = true;
        texDirty = true;
        wake();
      };
      img.src = src;
      return img;
    });

    const C: Card[] = Array.from({ length: N }, (_, i) => ({
      p: new Vector3(),
      q: new Quaternion(),
      s: 0,
      prev: new Vector3(),
      p0: new Vector3((hash(i) - 0.5) * 0.4, (hash(i + 9) - 0.5) * 0.4, 0),
      q0: new Quaternion(),
      s0: 0,
      off: new Vector3(),
      tumble: 0,
      delay: 0,
      k: 0,
      kv: 0,
      b: 0,
      bv: 0,
      hov: 0,
      dim: 0,
    }));
    const drive: Drive = { Y: 0, T: 0, t: 0 };
    let morphAt = 0;
    let morphDir = 1;
    let shownRows = 0;
    let vY = 0;
    let vT = 0;
    let camD = 10;
    let camV = 0;
    let clock = 0;
    let W = 1;
    let H = 1;
    let hovered = -1;
    const ndc = new Vector2(9, 9);
    const ray = new Raycaster();
    const tp = new Vector3();
    const tq = new Quaternion();
    const tmp = new Vector3();
    const tmp2 = new Vector3();
    const sv = new Vector3();
    const mtx = new Matrix4();
    let g = geo(N, 1, 16 / 11, 1.6);

    const resize = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    };
    resize();

    // every card gets a curved path and a start delay; on a re-flow the delays sweep across the screen
    // (alternating direction) so it reads as a wave
    const morph = (intro: boolean) => {
      const o = live.current;
      morphAt = clock;
      morphDir = -morphDir;
      for (let i = 0; i < N; i++) {
        const c = C[i];
        if (!intro) {
          c.p0.copy(c.p);
          c.q0.copy(c.q);
          c.s0 = c.s;
        }
        place(i, N, g, o.cardAspect, drive, tp, tq);
        if (intro) c.q0.copy(tq);
        tmp.copy(c.p0).project(camera);
        const sx = Math.max(-1, Math.min(1, tmp.x));
        const order = morphDir > 0 ? (sx + 1) / 2 : (1 - sx) / 2;
        c.delay = intro
          ? (hash(i * 3.1) * 0.5 + (i / N) * 0.5) * o.stagger * 0.75
          : o.stagger * (order * 0.8 + hash(i * 7.7 + clock) * 0.2);
        // bulge outward from the centre, toward the camera, plus a sideways swirl
        tmp.addVectors(c.p0, tp).multiplyScalar(0.5);
        const dist = c.p0.distanceTo(tp);
        if (tmp.lengthSq() < 0.09) tmp.set(hash(i) - 0.5, hash(i + 3) - 0.5, 0.3);
        tmp.normalize();
        tmp2.crossVectors(tmp, UP);
        if (tmp2.lengthSq() < 1e-4) tmp2.set(1, 0, 0);
        tmp2.normalize();
        const amt = Math.min(1.8, 0.35 + dist * 0.32);
        c.off
          .copy(tmp)
          .multiplyScalar(amt * (0.45 + 0.6 * hash(i * 1.7 + clock)))
          .addScaledVector(tmp2, amt * (hash(i * 2.3 + clock) - 0.5) * 1.3)
          .add(sv.set(0, 0, amt * (0.1 + 0.3 * hash(i * 4.1 + clock))));
        c.tumble = (hash(i * 5.3 + clock) - 0.5) * 1.4;
        c.k = reduce ? 1 : 0;
        c.kv = 0;
      }
    };

    let held: { id: number; x: number; y: number; t: number; vx: number; vy: number; moved: boolean; type: string } | null = null;
    const worldPerPx = () => (2 * camD * TAN) / H;
    const setNdc = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const pick = () => {
      cards.computeBoundingSphere();
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(cards, false)[0];
      return hit && hit.instanceId !== undefined && C[hit.instanceId].s > 0.05 ? hit.instanceId : -1;
    };
    const tip = (a: number) => {
      drive.T = Math.max(-0.45, Math.min(0.45, drive.T + a));
    };
    const onDown = (e: PointerEvent) => {
      if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0, moved: false, type: e.pointerType };
      host.setPointerCapture(e.pointerId);
      setNdc(e);
      vY = 0;
      vT = 0;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      setNdc(e);
      if (!held || held.id !== e.pointerId) {
        wake();
        return;
      }
      const now = performance.now();
      const dx = e.clientX - held.x;
      const dy = e.clientY - held.y;
      if (!held.moved && Math.hypot(dx, dy) < 5) return;
      if (!held.moved) {
        held.moved = true;
        host.style.cursor = "grabbing";
      }
      const k = worldPerPx();
      const aY = (dx * k) / K;
      const aT = (dy * k) / (K * 2.2);
      drive.Y += aY;
      tip(aT);
      const dtt = Math.max(1, now - held.t) / 1000;
      held.vx = held.vx * 0.55 + (aY / dtt) * 0.45;
      held.vy = held.vy * 0.55 + (aT / dtt) * 0.45;
      held.x = e.clientX;
      held.y = e.clientY;
      held.t = now;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return;
      const h = held;
      held = null;
      host.style.cursor = "";
      if (h.moved) {
        const idle = performance.now() - h.t > 90;
        vY = idle ? 0 : Math.max(-9, Math.min(9, h.vx));
        vT = idle ? 0 : Math.max(-40, Math.min(40, h.vy));
      } else {
        setNdc(e);
        const i = pick();
        const o = live.current;
        if (i >= 0 && o.onSelect && o.images.length) o.onSelect(i, o.images[i % o.images.length]);
      }
      if (h.type !== "mouse") ndc.set(9, 9);
      wake();
    };
    const onLeave = () => {
      ndc.set(9, 9);
      wake();
    };
    // horizontal wheel / trackpad swipe spins; vertical wheel stays with the page
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2) return;
      e.preventDefault();
      drive.Y -= (e.deltaX * worldPerPx()) / K;
      vY = 0;
      wake();
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("wheel", onWheel, { passive: false });

    const FRICTION = 2.6;
    keyRef.current = (k: string) => {
      if (k !== "ArrowLeft" && k !== "ArrowRight") return false;
      // an impulse that coasts about one column under the friction below
      vY += (k === "ArrowRight" ? 1 : -1) * (g.px / K) * FRICTION;
      wake();
      return true;
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    let first = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(1 / 20, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt;
      const o = live.current;
      if (!reduce) drive.t += dt;
      const A = Math.max(0.3, o.cardAspect);
      shared.uAspect.value = A;
      shared.uRadius.value = Math.max(0, Math.min(0.5, o.cardRadius));

      g = geo(N, Math.max(0.2, o.cardSize), A, W / H);
      if (first) {
        first = false;
        shownRows = g.rows;
        if (reduce) for (const c of C) c.k = 1;
        else morph(true);
      } else if (g.rows !== shownRows) {
        shownRows = g.rows;
        morph(false);
      }

      const drift = reduce ? 0 : o.speed;
      if (!held) {
        const fr = Math.exp(-dt * FRICTION);
        vY *= fr;
        vT *= fr;
        drive.Y += vY * dt + drift * 0.1 * dt;
        tip(vT * dt);
        drive.T *= Math.exp(-dt * 2.2);
      }

      // + 0.45: the curved ends of the wall reach toward the camera
      const fit = 1.1 * Math.max(g.ext[1] / TAN, g.ext[0] / (TAN * (W / H))) + 0.45;
      const cw = 5.2;
      camV += ((fit - camD) * cw * cw - 2 * cw * camV) * dt;
      camD += camV * dt;
      if (reduce) camD = fit;
      camera.position.set(0, 0, camD);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      shared.uFade.value.set(camD - g.ext[0] * 0.6, camD + g.ext[0] * 1.1);

      hovered = !held && ndc.x < 2 ? pick() : -1;
      host.style.cursor = held?.moved ? "grabbing" : hovered >= 0 && o.onSelect ? "pointer" : "grab";

      const ws = 7.5;
      const wz = 0.58;
      let busy = held !== null || Math.abs(vY) + Math.abs(vT) > 1e-4 || drift !== 0;
      for (let i = 0; i < N; i++) {
        const c = C[i];
        const s = place(i, N, g, A, drive, tp, tq);
        if (c.k < 1 || c.kv !== 0) {
          busy = true;
          if (clock - morphAt >= c.delay) {
            // underdamped spring on the path parameter: it overshoots a little and settles
            const sub = 3;
            for (let j = 0; j < sub; j++) {
              const h = dt / sub;
              c.kv += ((1 - c.k) * ws * ws - 2 * wz * ws * c.kv) * h;
              c.k += c.kv * h;
            }
            if (Math.abs(1 - c.k) < 1e-4 && Math.abs(c.kv) < 1e-3) {
              c.k = 1;
              c.kv = 0;
            }
          }
          const k = c.k;
          const kc = Math.min(1, Math.max(0, k));
          const u = 1 - k;
          // quadratic bezier p0 -> (mid + off) -> live target; past k = 1 it overshoots along the arrival tangent
          tmp.addVectors(c.p0, tp).multiplyScalar(0.5).add(c.off);
          c.p.copy(c.p0).multiplyScalar(u * u).addScaledVector(tmp, 2 * u * k).addScaledVector(tp, k * k);
          c.q.slerpQuaternions(c.q0, tq, kc);
          const arc = Math.sin(Math.PI * kc);
          c.q.multiply(_q.setFromEuler(_e.set(arc * c.tumble, arc * c.tumble * 0.5, (k - kc) * 2.5 * c.tumble)));
          c.s = (c.s0 + (s - c.s0) * kc) * (1 - 0.1 * arc);
        } else {
          c.p.copy(tp);
          c.q.copy(tq);
          c.s = s;
        }

        const ht = i === hovered ? 1 : 0;
        const dtg = hovered >= 0 && i !== hovered ? 1 : 0;
        c.hov += (ht - c.hov) * (1 - Math.exp(-dt * 10));
        c.dim += (dtg - c.dim) * (1 - Math.exp(-dt * 7));
        if (Math.abs(ht - c.hov) > 1e-3 || Math.abs(dtg - c.dim) > 1e-3) busy = true;
        tmp.copy(c.p);
        if (c.hov > 1e-3) {
          tmp2.copy(camera.position).sub(c.p).normalize();
          tmp.addScaledVector(tmp2, c.hov * c.s * 0.9);
        }
        const scale = c.s * (1 + 0.06 * c.hov);

        // bend from velocity, through a loose spring so it wobbles out when the card stops
        sv.copy(tmp).sub(c.prev);
        c.prev.copy(tmp);
        let bt = 0;
        if (!reduce && sv.lengthSq() < 1.2) {
          sv.divideScalar(dt);
          tmp2.set(0, 0, 1).applyQuaternion(c.q);
          const vn = sv.dot(tmp2);
          const vin = Math.sqrt(Math.max(0, sv.lengthSq() - vn * vn));
          bt = Math.max(-0.2, Math.min(0.2, vn * 0.035 + vin * 0.022));
        }
        const bw = 15;
        c.bv += ((bt - c.b) * bw * bw - 2 * 0.32 * bw * c.bv) * dt;
        c.b += c.bv * dt;
        if (Math.abs(c.b) > 1e-3 || Math.abs(c.bv) > 1e-2) busy = true;

        mtx.compose(tmp, c.q, sv.set(scale * A, scale, scale));
        cards.setMatrixAt(i, mtx);
        aFx.setXYZ(i, c.b, c.dim, c.hov);
      }
      cards.instanceMatrix.needsUpdate = true;
      aFx.needsUpdate = true;
      if (texDirty) {
        tex.needsUpdate = true;
        texDirty = false;
      }
      renderer.render(scene, camera);
      if (visible && (busy || !reduce)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };
    wake();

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
    kickRef.current = wake;

    return () => {
      kickRef.current = () => {};
      keyRef.current = () => false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("wheel", onWheel);
      imgs.forEach((im) => {
        im.onload = null;
        im.src = "";
      });
      geom.dispose();
      mat.dispose();
      shadowMat.dispose();
      tex.dispose();
      cards.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
    };
  }, [key]);

  // props that only change numbers still need a frame when the loop is parked (reduced motion)
  useEffect(() => {
    kickRef.current();
  });

  return (
    <div
      className={`wg-root${className ? ` ${className}` : ""}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={label ?? `Wall of ${n} images`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (keyRef.current(e.key)) e.preventDefault();
      }}
      style={{ position: "relative", overflow: "hidden", ...style }}
    >
      <style>{CSS}</style>
      <div ref={stage} style={{ position: "absolute", inset: 0, touchAction: "none", cursor: "grab" }} />
    </div>
  );
}
