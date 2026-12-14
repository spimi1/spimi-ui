"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  CapsuleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { DEFAULT_PLUSH_PALETTE, plushFor } from "./shape";

/**
 * FurPlush: a furry plush creature in real 3D, built from code. A 2D body outline picked by a seed is
 * extruded into a pillow, then covered in long fur made of stacked shells (dark roots, light tips,
 * drooping and swaying), with glossy bead eyes. Motion shows its state.
 * One shared WebGL renderer draws every plush on the page and copies frames into their 2D canvases,
 * so a grid of dozens costs one GL context.
 */
export type PlushState = "idle" | "working" | "thinking" | "waiting" | "blocked" | "done" | "paused";

export type FurPlushProps = {
  /** identity: the same seed always gives the same body, colour and eyes */
  seed: string;
  /** what it is doing; each state has its own motion */
  state?: PlushState;
  /** size in px; without it the plush fills its parent */
  size?: number;
  /** fur colours the seed picks from */
  palette?: string[];
  /** pin the fur colour instead of deriving it from the seed */
  color?: string;
  /** fur length, relative to the body (0.075 ≈ shaggy, 0.03 ≈ velvet) */
  furLength?: number;
  /** turns to look at the pointer in idle/done */
  followPointer?: boolean;
  /** accessible label */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

const BODY_VERT = /* glsl */ `
uniform float uShell;
uniform float uTime;
uniform float uFur;
varying vec3 vObj;
varying vec3 vView;
varying vec3 vNormal;
void main() {
  // each fur layer is pushed out along the normal; the tips droop and sway a little
  float h = uShell;
  vec3 pos = position + normal * h * uFur;
  pos.y -= h * h * uFur * 0.3;
  pos.x += sin(uTime * 1.6 + position.y * 9.0) * h * h * uFur * 0.1;
  vObj = position;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vView = mv.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const BODY_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLightDir;
uniform float uShell;
varying vec3 vObj;
varying vec3 vView;
varying vec3 vNormal;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(-vView);
  float diff = clamp((dot(n, normalize(uLightDir)) + 0.5) / 1.5, 0.0, 1.0);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
  // a hair = a cell of a 3D grid; the higher the layer, the thinner it gets (tapered tips)
  vec3 cell = vObj * 120.0;
  float rnd = hash3(floor(cell));
  float r = length(fract(cell) - 0.5);
  float level = uShell;
  if (level > 0.0) {
    float len = 0.55 + rnd * 0.45;
    if (level > len || r > 0.62 * (1.0 - level / len)) discard;
  }
  // darker roots, lighter warm tips
  vec3 col = mix(uColor * 0.72, uColor * 1.1, smoothstep(0.0, 0.9, level + 0.3));
  col *= 0.7 + 0.5 * diff;
  // the outline glows in the fur colour, never white (no bright frame)
  col += uColor * rim * 0.22;
  col *= 0.92 + rnd * 0.16;
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;

const SHELLS = 18;
const RT = 320;

type Model = { group: Group; body: Group; eyes: Mesh[]; dispose: () => void };
type Entry = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  key: string;
  build: () => Model;
  state: PlushState;
  follow: boolean;
  visible: boolean;
  phase: number;
  look: { x: number; y: number };
  nextBlink: number;
  blinkUntil: number;
};

function shapeGeometry(d: string) {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
  const shapes = data.paths.flatMap((p) => p.toShapes());
  const g = new ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: true, bevelThickness: 17, bevelSize: 9, bevelSegments: 9, curveSegments: 28 });
  g.scale(0.01, -0.01, 0.01);
  return g;
}

function buildModel(seed: string, palette: string[], pinned: string | undefined, fur: number, clock: { value: number }): Model {
  const { body, color, eyeShape } = plushFor(seed, palette);
  const geo = shapeGeometry(body.d);
  geo.computeBoundingBox();
  const c = new Vector3();
  geo.boundingBox!.getCenter(c);
  geo.translate(-c.x, -c.y, -c.z);
  geo.computeBoundingBox();
  const front = geo.boundingBox!.max.z;

  const group = new Group();
  const bodyGroup = new Group();
  const uColor = { value: new Color(pinned ?? color) };
  const mats: ShaderMaterial[] = [];
  for (let i = 0; i <= SHELLS; i++) {
    const mat = new ShaderMaterial({
      vertexShader: BODY_VERT,
      fragmentShader: BODY_FRAG,
      side: DoubleSide,
      uniforms: { uColor, uLightDir: { value: new Vector3(-0.5, 0.8, 0.9) }, uShell: { value: i / SHELLS }, uTime: clock, uFur: { value: fur } },
    });
    mats.push(mat);
    const m = new Mesh(geo, mat);
    m.renderOrder = i;
    bodyGroup.add(m);
  }

  // bead eyes where the face engine puts them, in its eye shape
  const eyeMat = new MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.18, metalness: 0.1 });
  const eyeGeo: BufferGeometry =
    eyeShape === 0 ? new SphereGeometry(0.066, 20, 14) : new CapsuleGeometry(0.045, eyeShape === 2 ? 0.07 : 0.06, 6, 12);
  const eyes: Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = new Mesh(eyeGeo, eyeMat);
    if (eyeShape === 2) eye.rotation.z = Math.PI / 2;
    eye.scale.set(1.12, 1.12, 0.56);
    eye.position.set((50 + side * body.spread) * 0.01 - c.x, -body.eyeY * 0.01 - c.y, front + 0.07);
    eye.userData.base = eye.scale.clone();
    bodyGroup.add(eye);
    eyes.push(eye);
  }

  group.add(bodyGroup);
  return {
    group,
    body: bodyGroup,
    eyes,
    dispose: () => {
      geo.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}

let manager: ReturnType<typeof createManager> | null = null;
const getManager = () => (manager ??= createManager());

function createManager() {
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(RT, RT, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff4e6, 0x6b5a48, 1.6));
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.16, 2.95);
  camera.lookAt(0, -0.02, 0);

  const clock = { value: 0 };
  const models = new Map<string, { model: Model; users: number }>();
  const entries = new Set<Entry>();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: -1, y: -1, at: -1e9 };
  const onPointer = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.at = performance.now();
  };
  addEventListener("pointermove", onPointer, { passive: true });

  // motion tells what it is doing (the same states as the flat avatars)
  const pose = (m: Model, e: Entry, t: number, now: number) => {
    const g = m.group;
    const b = m.body;
    const s = t + e.phase;
    g.position.set(0, 0, 0);
    g.rotation.set(0, 0, 0);
    b.scale.set(1, 1, 1);
    let lookX = Math.sin(s * 0.7) * 0.22;
    let lookY = Math.sin(s * 0.45) * 0.06;
    if (e.follow && now - pointer.at < 4000 && (e.state === "idle" || e.state === "done")) {
      const r = e.canvas.getBoundingClientRect();
      lookX = Math.max(-1, Math.min(1, (pointer.x - (r.left + r.width / 2)) / 500)) * 0.55;
      lookY = Math.max(-1, Math.min(1, (pointer.y - (r.top + r.height / 2)) / 500)) * 0.3;
    }
    e.look.x += (lookX - e.look.x) * 0.12;
    e.look.y += (lookY - e.look.y) * 0.12;
    g.rotation.y = e.look.x;
    g.rotation.x = e.look.y;
    let lid = 1;
    if (e.state === "working") {
      const q = Math.sin(s * 11);
      b.scale.set(1 + q * 0.05, 1 - q * 0.06, 1);
      g.rotation.x += 0.12;
      lid = 0.6;
    } else if (e.state === "waiting") {
      g.rotation.z = Math.sin(s * 2.4) * 0.14;
      g.rotation.y += Math.sin(s * 1.2) * 0.35;
    } else if (e.state === "thinking") {
      g.rotation.z = -0.16;
      g.rotation.x -= 0.22;
      g.position.y = Math.sin(s * 3) * 0.02;
    } else if (e.state === "done") {
      const hop = Math.max(0, Math.sin(s * 4.2));
      g.position.y = hop * hop * 0.16;
      b.scale.set(1 + (1 - hop) * 0.03, 1 - (1 - hop) * 0.03, 1);
    } else if (e.state === "blocked") {
      g.position.x = Math.sin(s * 30) * 0.02 * (Math.sin(s * 2) > 0.6 ? 1 : 0);
      lid = 0.3;
    } else if (e.state === "paused") {
      const br = Math.sin(s * 0.9) * 0.015;
      b.scale.set(1 - br * 0.4, 1 + br, 1);
      g.rotation.x += 0.1;
      lid = 0.25;
    } else {
      const br = Math.sin(s * 1.7) * 0.022;
      b.scale.set(1 - br * 0.4, 1 + br, 1);
    }
    // blink (beads squash flat for a moment)
    if (!reduce && now > e.nextBlink) {
      e.blinkUntil = now + 120;
      e.nextBlink = now + 2600 + Math.random() * 3200;
    }
    if (now < e.blinkUntil && lid > 0.5) lid = 0.1;
    for (const eye of m.eyes) {
      const base = eye.userData.base as Vector3;
      // the capsule lying sideways closes along its local x
      if (Math.abs(eye.rotation.z) > 0.1) eye.scale.set(base.x * lid, base.y, base.z);
      else eye.scale.set(base.x, base.y * lid, base.z);
    }
  };

  let raf = 0;
  let last = 0;
  const frame = (now: number) => {
    raf = 0;
    let any = false;
    // ~33 fps is plenty for fur and saves the main thread on big grids
    if (now - last >= 30) {
      last = now;
      const t = reduce ? 0 : now / 1000;
      clock.value = t;
      for (const e of entries) {
        if (!e.visible) continue;
        any = true;
        const w = e.canvas.width;
        const h = e.canvas.height;
        if (!w || !h) continue;
        let slot = models.get(e.key);
        if (!slot) {
          slot = { model: e.build(), users: 0 };
          models.set(e.key, slot);
        }
        const m = slot.model;
        scene.add(m.group);
        pose(m, e, t, now);
        renderer.render(scene, camera);
        scene.remove(m.group);
        e.ctx.clearRect(0, 0, w, h);
        e.ctx.drawImage(canvas, 0, 0, w, h);
      }
    } else {
      for (const e of entries) if (e.visible) any = true;
    }
    if (any && !reduce) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  let killTimer = 0;
  const dispose = () => {
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", onPointer);
    for (const { model } of models.values()) model.dispose();
    models.clear();
    renderer.dispose();
    renderer.forceContextLoss();
    manager = null;
  };

  return {
    add(e: Entry) {
      clearTimeout(killTimer);
      entries.add(e);
      const slot = models.get(e.key);
      if (slot) slot.users++;
      else models.set(e.key, { model: e.build(), users: 1 });
      wake();
    },
    remove(e: Entry) {
      entries.delete(e);
      const slot = models.get(e.key);
      if (slot && --slot.users <= 0) {
        slot.model.dispose();
        models.delete(e.key);
      }
      // the last plush is gone: free the GL context (deferred, so a quick remount reuses it)
      if (entries.size === 0) killTimer = window.setTimeout(dispose, 1000);
    },
    wake,
    clock,
  };
}

export function FurPlush({
  seed,
  state = "idle",
  size,
  palette = DEFAULT_PLUSH_PALETTE,
  color,
  furLength = 0.075,
  followPointer = true,
  label,
  className,
  style,
}: FurPlushProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const entry = useRef<Entry | null>(null);
  const paletteKey = palette.join(",");

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let mgr: ReturnType<typeof getManager>;
    try {
      mgr = getManager();
    } catch {
      return; // no WebGL: the canvas stays empty
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pal = paletteKey.split(",");
    const e: Entry = {
      canvas,
      ctx,
      key: `${seed}|${paletteKey}|${color ?? ""}|${furLength}`,
      build: () => buildModel(seed, pal, color, furLength, mgr.clock),
      state: "idle",
      follow: true,
      visible: false,
      phase: Math.random() * 10,
      look: { x: 0, y: 0 },
      nextBlink: performance.now() + 1000 + Math.random() * 3000,
      blinkUntil: 0,
    };
    entry.current = e;
    const fit = () => {
      const px = Math.min(RT, Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)));
      if (px > 0 && canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      mgr.wake();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const io = new IntersectionObserver(([i]) => {
      e.visible = i.isIntersecting;
      if (e.visible) mgr.wake();
    });
    io.observe(canvas);
    fit();
    mgr.add(e);
    return () => {
      ro.disconnect();
      io.disconnect();
      mgr.remove(e);
      entry.current = null;
    };
  }, [seed, paletteKey, color, furLength]);

  useEffect(() => {
    const e = entry.current;
    if (!e) return;
    e.state = state;
    e.follow = followPointer;
    manager?.wake();
  }, [state, followPointer, seed, paletteKey, color, furLength]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label ?? `${seed}, ${state}`}
      className={className}
      style={{ display: "block", width: size ?? "100%", height: size ?? "100%", aspectRatio: "1", ...style }}
    />
  );
}
