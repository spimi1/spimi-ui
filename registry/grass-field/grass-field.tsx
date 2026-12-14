"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

/**
 * GrassField: a game-style meadow. Tens of thousands of instanced blades in clumps with broken
 * colour, waves of wind and gusts rolling across, little flowers on stems, and the cursor parting
 * the grass where it moves. Far grass fades into the haze colour (aerial perspective).
 * With no pointer over it, an invisible wanderer walks through the field so the parting stays visible.
 */
export type GrassFieldProps = {
  /** blade colour at the root */
  baseColor?: string;
  /** blade colour at the tip */
  tipColor?: string;
  /** colour of the dry, straw-like tips mixed in */
  dryColor?: string;
  /** soil showing between blades */
  groundColor?: string;
  /** distance fog; match it to whatever is behind the field (sky / page) */
  hazeColor?: string;
  /** flower petal colours, picked at random */
  flowerColors?: string[];
  flowerCenter?: string;
  /** blade count multiplier (1 = 42k blades on wide boxes, 16k on narrow ones) */
  density?: number;
  /** number of flowers (scaled down on narrow boxes) */
  flowers?: number;
  /** wind strength multiplier */
  wind?: number;
  /** wind speed multiplier */
  windSpeed?: number;
  /** radius of the parted circle, world units (the field is ~20 deep) */
  partRadius?: number;
  /** "auto": the pointer parts the grass, a wanderer takes over when it is away; "pointer" | "wander" | "off" */
  cursor?: "auto" | "pointer" | "wander" | "off";
  className?: string;
  style?: CSSProperties;
};

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

const WIND = /* glsl */ `
uniform float uTime;
uniform float uWind;
uniform vec2 uMouse;
uniform float uPart;
vec3 windBend(vec3 w, vec3 root, float h, float k) {
  // waves rolling across the field + a shiver + gusts
  float wave = sin(uTime * 1.1 + root.x * 0.35 + root.z * 0.22) * 0.5
             + sin(uTime * 2.6 + root.x * 1.6 - root.z * 1.2) * 0.14;
  float gust = smoothstep(0.35, 1.0, noise(vec2(root.x * 0.12 - uTime * 0.55, root.z * 0.12)));
  float bend = (wave * 0.16 + gust * 0.42) * h * h * k * uWind;
  w.x += bend;
  w.z += bend * 0.25;
  w.y -= abs(bend) * 0.22 * h;
  // the cursor pushes blades away from it, tips the most
  vec2 d = w.xz - uMouse;
  float push = smoothstep(uPart, 0.0, length(d)) * h * h * k * 0.8;
  w.xz += normalize(d + vec2(0.0001)) * push;
  w.y -= push * 0.5;
  return w;
}
`;

const BLADE_VERT = /* glsl */ `
${NOISE}
${WIND}
attribute vec3 aOffset;
attribute float aAngle;
attribute float aScale;
attribute float aTint;
attribute float aCurve;
varying float vH;
varying float vTint;
varying float vDist;
varying float vPatch;
varying float vLight;
void main() {
  vec3 p = position;
  float h = p.y;
  // clumps: low-frequency noise makes patches of taller and shorter grass
  float patchN = noise(aOffset.xz * 0.35);
  float scale = aScale * (0.7 + patchN * 0.75);
  p.y *= scale;
  p.x += aCurve * h * h * scale * 0.35;
  float c = cos(aAngle);
  float s = sin(aAngle);
  p = vec3(c * p.x, p.y, s * p.x);
  vec3 w = windBend(p + aOffset, aOffset, h, scale);
  vH = h;
  vTint = aTint;
  vPatch = patchN;
  vLight = 0.75 + 0.25 * abs(sin(aAngle + 0.6));
  vec4 mv = modelViewMatrix * vec4(w, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const BLADE_FRAG = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uDry;
uniform vec3 uHaze;
uniform float uFar;
varying float vH;
varying float vTint;
varying float vDist;
varying float vPatch;
varying float vLight;
void main() {
  vec3 tip = mix(uTip, uDry, smoothstep(0.86, 1.0, vTint) * 0.85);
  tip = mix(tip, tip * vec3(0.86, 1.04, 0.9), vPatch);
  vec3 base = uBase * (0.75 + vTint * 0.3);
  vec3 col = mix(base, tip, pow(vH, 1.15));
  col *= mix(0.55, 1.08, vH) * vLight;
  col += vec3(0.1, 0.09, 0.02) * pow(vH, 6.0);
  // a touch of posterisation reads as painted rather than noisy
  col = mix(col, floor(col * 7.0 + 0.5) / 7.0, 0.3);
  float fog = smoothstep(uFar * 0.42, uFar, vDist);
  col = mix(col, uHaze, fog * 0.8);
  gl_FragColor = vec4(col, 1.0);
}
`;

const FLOWER_VERT = /* glsl */ `
${NOISE}
${WIND}
attribute vec3 aOffset;
attribute float aSize;
attribute vec3 aColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vDist;
void main() {
  // the head rides the same wind and parting as a blade of its stem height
  vec3 stem = windBend(aOffset, vec3(aOffset.x, 0.0, aOffset.z), 1.0, aOffset.y * 1.6);
  vec4 mv = modelViewMatrix * vec4(stem, 1.0);
  mv.xy += position.xy * aSize;
  vUv = position.xy;
  vColor = aColor;
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FLOWER_FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform vec3 uCenter;
uniform float uFar;
varying vec2 vUv;
varying vec3 vColor;
varying float vDist;
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x);
  float petals = 0.36 + 0.14 * cos(a * 5.0);
  if (r > petals) discard;
  vec3 col = r < 0.13 ? uCenter : vColor;
  float fog = smoothstep(uFar * 0.42, uFar, vDist);
  gl_FragColor = vec4(mix(col, uHaze, fog * 0.8), 1.0);
}
`;

const GROUND_VERT = /* glsl */ `
varying float vDist;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const GROUND_FRAG = /* glsl */ `
uniform vec3 uGround;
uniform vec3 uHaze;
uniform float uFar;
varying float vDist;
void main() {
  float fog = smoothstep(uFar * 0.42, uFar, vDist);
  float edge = 1.0 - smoothstep(uFar * 0.86, uFar * 0.98, vDist);
  gl_FragColor = vec4(mix(uGround * 0.55, uHaze, fog * 0.8), edge);
}
`;

function bladeGeometry() {
  const seg = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < seg; i++) {
    const t = i / seg;
    const half = 0.055 * Math.pow(1 - t, 0.8);
    pos.push(-half, t, 0, half, t, 0);
  }
  pos.push(0, 1, 0);
  for (let i = 0; i < seg - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const last = (seg - 1) * 2;
  idx.push(last, last + 1, seg * 2);
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function quadGeometry() {
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

type Live = {
  uniforms: {
    uHaze: { value: Color };
    uWind: { value: number };
    uPart: { value: number };
    uCenter: { value: Color };
    uBase: { value: Color };
    uTip: { value: Color };
    uDry: { value: Color };
    uGround: { value: Color };
  };
  speed: number;
  cursor: NonNullable<GrassFieldProps["cursor"]>;
  redraw: () => void;
};

export function GrassField({
  baseColor = "#2d5a1c",
  tipColor = "#b4da64",
  dryColor = "#e2c86c",
  groundColor = "#24501a",
  hazeColor = "#d6d8a2",
  flowerColors = ["#fffff8", "#ffdb4d", "#ffbdcc", "#fffff8"],
  flowerCenter = "#fac733",
  density = 1,
  flowers = 520,
  wind = 1,
  windSpeed = 1,
  partRadius = 1.3,
  cursor = "auto",
  className,
  style,
}: GrassFieldProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef<Live | null>(null);
  const flowerKey = flowerColors.join(",");

  // heavy setup: only geometry-shaping props restart it
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stop: (() => void) | undefined;
    // start after the first paint, so shader compilation never blocks the page
    const timer = window.setTimeout(() => {
      stop = init(el, live, { density, flowers, flowerColors: flowerKey.split(",") });
    }, 60);
    return () => {
      window.clearTimeout(timer);
      stop?.();
      live.current = null;
    };
  }, [density, flowers, flowerKey]);

  // cheap props: pushed into the running scene
  useEffect(() => {
    const apply = () => {
      const l = live.current;
      if (!l) return false;
      const u = l.uniforms;
      u.uBase.value.set(baseColor);
      u.uTip.value.set(tipColor);
      u.uDry.value.set(dryColor);
      u.uGround.value.set(groundColor);
      u.uHaze.value.set(hazeColor);
      u.uCenter.value.set(flowerCenter);
      u.uWind.value = wind;
      u.uPart.value = partRadius;
      l.speed = windSpeed;
      l.cursor = cursor;
      l.redraw();
      return true;
    };
    if (apply()) return;
    const t = window.setInterval(() => apply() && window.clearInterval(t), 50);
    return () => window.clearInterval(t);
  }, [baseColor, tipColor, dryColor, groundColor, hazeColor, flowerCenter, wind, windSpeed, partRadius, cursor, density, flowers, flowerKey]);

  return <div ref={host} className={className} aria-hidden="true" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", ...style }} />;
}

function init(
  el: HTMLDivElement,
  live: { current: Live | null },
  opts: { density: number; flowers: number; flowerColors: string[] },
): (() => void) | undefined {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    return; // no WebGL: whatever is behind the box stays
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.setClearColor(0x000000, 0);
  const cv = renderer.domElement;
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  el.appendChild(cv);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);
  camera.position.set(0, 1.35, 6.4);
  camera.lookAt(0, 0.12, 0);

  const near = 5.3;
  const far = -15;
  const shared = {
    uTime: { value: 0 },
    uWind: { value: 1 },
    uMouse: { value: new Vector2(99, 99) },
    uPart: { value: 1.3 },
    uHaze: { value: new Color() },
    uFar: { value: camera.position.z - far },
  };
  const uBase = { value: new Color() };
  const uTip = { value: new Color() };
  const uDry = { value: new Color() };
  const uGround = { value: new Color() };
  const uCenter = { value: new Color() };
  const blades = new ShaderMaterial({ vertexShader: BLADE_VERT, fragmentShader: BLADE_FRAG, side: DoubleSide, uniforms: { ...shared, uBase, uTip, uDry } });
  const flowersMat = new ShaderMaterial({ vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, uniforms: { ...shared, uCenter } });
  const groundMat = new ShaderMaterial({
    vertexShader: GROUND_VERT,
    fragmentShader: GROUND_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: { uGround, uHaze: shared.uHaze, uFar: shared.uFar },
  });

  const bladeGeo = bladeGeometry();
  const flowerGeo = quadGeometry();
  const groundGeo = new PlaneGeometry(80, near - far + 2);
  const groundMesh = new Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, -0.01, (near + far) / 2);
  groundMesh.renderOrder = -1;
  const bladeMesh = new Mesh(bladeGeo, blades);
  const flowerMesh = new Mesh(flowerGeo, flowersMat);
  bladeMesh.frustumCulled = false;
  flowerMesh.frustumCulled = false;
  scene.add(groundMesh, bladeMesh, flowerMesh);

  const rnd = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const tanX = (aspect: number) => Math.tan(((camera.fov / 2) * Math.PI) / 180) * aspect * 1.12;
  const fill = (aspect: number, wide: boolean) => {
    const tx = tanX(aspect);
    const spread = (z: number) => (camera.position.z - z) * tx + 0.4;
    // blades: denser close to the camera
    const count = Math.max(1000, Math.round((wide ? 42000 : 16000) * opts.density));
    const off = new Float32Array(count * 3);
    const ang = new Float32Array(count);
    const scl = new Float32Array(count);
    const tint = new Float32Array(count);
    const curve = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const z = near - (near - far) * Math.pow(rnd(i + 1), 1.85);
      off[i * 3] = (rnd(i + 7.3) * 2 - 1) * spread(z);
      off[i * 3 + 2] = z;
      ang[i] = rnd(i + 3.1) * Math.PI;
      scl[i] = 0.3 + rnd(i + 5.7) * 0.5 + (z > 2.5 ? 0.1 : 0);
      tint[i] = rnd(i + 9.9);
      curve[i] = rnd(i + 2.2) * 2 - 1;
    }
    bladeGeo.setAttribute("aOffset", new InstancedBufferAttribute(off, 3));
    bladeGeo.setAttribute("aAngle", new InstancedBufferAttribute(ang, 1));
    bladeGeo.setAttribute("aScale", new InstancedBufferAttribute(scl, 1));
    bladeGeo.setAttribute("aTint", new InstancedBufferAttribute(tint, 1));
    bladeGeo.setAttribute("aCurve", new InstancedBufferAttribute(curve, 1));
    bladeGeo.instanceCount = count;

    const fc = Math.max(0, Math.round(opts.flowers * (wide ? 1 : 0.32)));
    const fOff = new Float32Array(Math.max(1, fc) * 3);
    const fSize = new Float32Array(Math.max(1, fc));
    const fCol = new Float32Array(Math.max(1, fc) * 3);
    const palette = (opts.flowerColors.length ? opts.flowerColors : ["#ffffff"]).map((c) => new Color(c));
    for (let i = 0; i < fc; i++) {
      const z = near - 0.4 - (near - 0.4 - far * 0.7) * Math.pow(rnd(i + 51), 1.6);
      fOff[i * 3] = (rnd(i + 61) * 2 - 1) * spread(z);
      fOff[i * 3 + 1] = 0.2 + rnd(i + 71) * 0.28;
      fOff[i * 3 + 2] = z;
      fSize[i] = 0.07 + rnd(i + 81) * 0.05;
      const c = palette[Math.floor(rnd(i + 91) * palette.length)];
      fCol.set([c.r, c.g, c.b], i * 3);
    }
    flowerGeo.setAttribute("aOffset", new InstancedBufferAttribute(fOff, 3));
    flowerGeo.setAttribute("aSize", new InstancedBufferAttribute(fSize, 1));
    flowerGeo.setAttribute("aColor", new InstancedBufferAttribute(fCol, 3));
    flowerGeo.instanceCount = fc;
    flowerMesh.visible = fc > 0;
  };

  // the parting point: smoothed toward the pointer or toward a wanderer walking through the field
  const pointer = { x: 99, z: 99, at: -1e9 };
  const mouse = new Vector2(99, 99);
  const goal = new Vector2();
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const hit = new Vector3();
  const ndc = new Vector2();
  const onMove = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (Math.abs(ndc.x) > 1.05 || Math.abs(ndc.y) > 1.05) return;
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(ground, hit)) {
      pointer.x = hit.x;
      pointer.z = hit.z;
      pointer.at = performance.now();
    }
  };

  let simT = 0;
  let lastNow = performance.now();
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    const l = live.current;
    simT += dt * (l?.speed ?? 1);
    shared.uTime.value = simT;
    const mode = l?.cursor ?? "auto";
    const usePointer = (mode === "pointer" || mode === "auto") && now - pointer.at < 1600;
    let tx = 99;
    let tz = 99;
    if (usePointer) {
      tx = pointer.x;
      tz = pointer.z;
    } else if (mode === "auto" || mode === "wander") {
      // a lazy walk through the mid field (where a parting reads best), always inside the visible width
      const s = now / 1000;
      const z = -1.5 + Math.sin(s * 0.41) * 1.0;
      const half = (camera.position.z - z) * tanX(camera.aspect) / 1.12;
      tx = (Math.sin(s * 0.29) * 0.72 + Math.sin(s * 0.83 + 1.3) * 0.18) * half;
      tz = z;
    }
    // far away = no parting; jump there instead of sweeping across the field
    if (tx === 99) mouse.set(99, 99);
    else if (mouse.x === 99) mouse.set(tx, tz);
    else mouse.lerp(goal.set(tx, tz), 1 - Math.exp(-dt * (usePointer ? 14 : 4)));
    shared.uMouse.value.copy(mouse);
  };
  const draw = () => renderer.render(scene, camera);

  let aspect = 0;
  let wide = true;
  const resize = () => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 760 ? 1.5 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const nextWide = w >= 760;
    // re-scatter only on a clearly different shape (phone rotation, big resize)
    if (Math.abs(camera.aspect - aspect) / (aspect || 1) > 0.2 || nextWide !== wide) {
      aspect = camera.aspect;
      wide = nextWide;
      fill(aspect, wide);
    }
    draw();
  };

  let raf = 0;
  let visible = true;
  const loop = (now: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    step(now);
    draw();
    raf = requestAnimationFrame(loop);
  };
  const wake = () => {
    if (visible && !reduce && !document.hidden && !raf) {
      lastNow = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    wake();
  });
  io.observe(el);
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  live.current = {
    uniforms: { uHaze: shared.uHaze, uWind: shared.uWind, uPart: shared.uPart, uCenter, uBase, uTip, uDry, uGround },
    speed: 1,
    cursor: "auto",
    redraw: () => {
      if (reduce) draw();
    },
  };
  resize();
  if (!reduce) addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("visibilitychange", wake);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    removeEventListener("pointermove", onMove);
    document.removeEventListener("visibilitychange", wake);
    bladeGeo.dispose();
    flowerGeo.dispose();
    groundGeo.dispose();
    blades.dispose();
    flowersMat.dispose();
    groundMat.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    cv.remove();
  };
}
