"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  AmbientLight,
  BufferAttribute,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * BlobBuddy: a glossy liquid blob that lives in its box.
 * The body is a sphere displaced every frame: a slow liquid wobble, a bulge that reaches toward the
 * cursor, and a slosh against its acceleration. It squashes and stretches along its motion, drifts
 * toward the pointer, turns to look at it, blinks, squints happily when petted (hovered), jiggles
 * and hops when tapped, and can be grabbed and flung. Idle, it looks around and hops now and then.
 */
export type BlobBuddyProps = {
  color?: string;
  /** surface roughness under the clearcoat (0 = mirror, 1 = matte) */
  roughness?: number;
  metalness?: number;
  /** clearcoat strength (the wet gloss) */
  clearcoat?: number;
  /** soft fabric-like sheen colour on the edges; null for none */
  sheenColor?: string | null;
  eyes?: boolean;
  eyeColor?: string;
  /** body diameter as a share of the box's smaller side */
  size?: number;
  /** how far it drifts toward the pointer, as a share of the box (0 = stays put) */
  follow?: number;
  /** can be grabbed and flung */
  draggable?: boolean;
  /** soft contact shadow colour; null for none */
  shadowColor?: string | null;
  className?: string;
  style?: CSSProperties;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function BlobBuddy({
  color = "#f4f4f5",
  roughness = 0.22,
  metalness = 0,
  clearcoat = 1,
  sheenColor = "#fff6ec",
  eyes = true,
  eyeColor = "#070708",
  size = 0.56,
  follow = 0.14,
  draggable = true,
  shadowColor = "rgba(20,20,24,.32)",
  className,
  style,
}: BlobBuddyProps) {
  const host = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  // live-tunable values read every frame, so prop changes never rebuild the scene
  const opts = useRef({ size, follow, draggable });
  const mats = useRef<{ skin: MeshPhysicalMaterial; ink: MeshPhysicalMaterial } | null>(null);
  const look = useRef({ color, roughness, metalness, clearcoat, sheenColor, eyeColor });
  useEffect(() => {
    opts.current = { size, follow, draggable };
  }, [size, follow, draggable]);
  // material props: applied to the live materials, no rebuild
  useEffect(() => {
    look.current = { color, roughness, metalness, clearcoat, sheenColor, eyeColor };
    const m = mats.current;
    if (!m) return;
    m.skin.color.set(color);
    m.skin.roughness = roughness;
    m.skin.metalness = metalness;
    m.skin.clearcoat = clearcoat;
    m.skin.sheen = sheenColor ? 0.8 : 0;
    m.skin.sheenColor.set(sheenColor ?? "#ffffff");
    m.ink.color.set(eyeColor);
  }, [color, roughness, metalness, clearcoat, sheenColor, eyeColor]);

  useEffect(() => {
    const el = host.current!;
    const shadow = shadowRef.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL: the box stays empty
    }
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = NeutralToneMapping;
    const canvas = renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(canvas);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.75;
    const key = new DirectionalLight(0xfff2e4, 1.7);
    key.position.set(-2.5, 3.5, 4);
    const rim = new DirectionalLight(0xffe6cf, 0.6);
    rim.position.set(3, -1.5, 1.5);
    scene.add(key, rim, new AmbientLight(0xffffff, 0.35));

    const FOV = 28;
    const DIST = 6;
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
    camera.position.set(0, 0, DIST);
    const H = 2 * DIST * Math.tan((FOV * Math.PI) / 360); // visible world height at z = 0

    const L = look.current;
    const skin = new MeshPhysicalMaterial({
      color: new Color(L.color),
      roughness: L.roughness,
      metalness: L.metalness,
      clearcoat: L.clearcoat,
      clearcoatRoughness: 0.06,
      sheen: L.sheenColor ? 0.8 : 0,
      sheenRoughness: 0.4,
      sheenColor: new Color(L.sheenColor ?? "#ffffff"),
    });
    const ink = new MeshPhysicalMaterial({ color: new Color(L.eyeColor), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
    mats.current = { skin, ink };
    const shine = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const shineSoft = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, toneMapped: false });

    // body: a welded icosphere, so displacing vertices never tears seams
    let geo = new IcosahedronGeometry(1, 22);
    geo.deleteAttribute("normal");
    geo.deleteAttribute("uv");
    geo = mergeVertices(geo) as typeof geo;
    const posAttr = geo.getAttribute("position") as BufferAttribute;
    const count = posAttr.count;
    const base = new Float32Array(count * 3);
    const v = new Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(posAttr, i).normalize();
      base.set([v.x, v.y, v.z], i * 3);
    }
    posAttr.setUsage(DynamicDrawUsage);
    const ELL = new Vector3(1.05, 0.97, 0.88); // a bit wide, flatter front-to-back

    // root (position, scale) > swing (motion angle) > squash (stretch) > unswing > body (look)
    const root = new Group();
    const swing = new Group();
    const squash = new Group();
    const unswing = new Group();
    const bodyG = new Group();
    root.add(swing);
    swing.add(squash);
    squash.add(unswing);
    unswing.add(bodyG);
    scene.add(root);
    bodyG.add(new Mesh(geo, skin));

    // eyes ride the deformed surface, oriented along the ellipsoid normal
    const eyeGeo = new SphereGeometry(1, 32, 24);
    const dotGeo = new SphereGeometry(1, 16, 12);
    const eyeList: { g: Group; look: Group; n: Vector3 }[] = [];
    if (eyes) {
      for (const sx of [-1, 1]) {
        const n = new Vector3(sx * 0.33, 0.1, 0).setZ(Math.sqrt(1 - 0.33 * 0.33 - 0.01));
        const normal = new Vector3(n.x / ELL.x, n.y / ELL.y, n.z / ELL.z).normalize();
        const g = new Group();
        g.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
        const e = new Mesh(eyeGeo, ink);
        e.scale.set(0.11, 0.16, 0.065);
        const s1 = new Mesh(dotGeo, shine);
        s1.scale.setScalar(0.032);
        s1.position.set(0.035, 0.065, 0.055);
        const s2 = new Mesh(dotGeo, shineSoft);
        s2.scale.setScalar(0.014);
        s2.position.set(-0.03, -0.07, 0.05);
        const look = new Group();
        look.add(e, s1, s2);
        g.add(look);
        bodyG.add(g);
        eyeList.push({ g, look, n });
      }
    }

    let W = 1;
    let Hpx = 1;
    const resize = () => {
      W = Math.max(1, el.clientWidth);
      Hpx = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(W, Hpx, false);
      camera.aspect = W / Hpx;
      camera.updateProjectionMatrix();
      if (reduce) render(performance.now());
    };

    // positions and sizes in px, box space
    const pos = { x: 0, y: 0, vx: 0, vy: 0 };
    const sz = { s: 0, v: 0 };
    const mouse = { x: -9999, y: -9999, on: false, last: -1e9 };
    const gaze = { x: 0, y: 0 };
    const acc = new Vector3();
    const reachDir = new Vector3(0, 0, 1);
    let reachAmt = 0;
    let happy = 0;
    let jig = 0;
    let jigV = 0;
    let started = false;
    let nextBlink = performance.now() + 2200;
    let blinkUntil = 0;
    let nextHop = performance.now() + 5000;
    let drag: { id: number; dx: number; dy: number } | null = null;
    const qInv = new Quaternion();
    const tmp = new Vector3();
    const fine = matchMedia("(pointer: fine)").matches;

    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.on = true;
      mouse.last = performance.now();
    };
    const onDown = (e: PointerEvent) => {
      onMove(e);
      if (Math.hypot(mouse.x - pos.x, mouse.y - pos.y) > sz.s * 0.5) return;
      // a tap: jiggle, hop, blink
      jigV += 0.09;
      pos.vy -= 8;
      blinkUntil = performance.now() + 170;
      if (opts.current.draggable) {
        drag = { id: e.pointerId, dx: pos.x - mouse.x, dy: pos.y - mouse.y };
        el.setPointerCapture(e.pointerId);
        el.style.cursor = "grabbing";
      }
    };
    const onUp = (e: PointerEvent) => {
      if (drag && drag.id === e.pointerId) {
        drag = null;
        el.style.cursor = "";
        jigV += 0.05;
      }
    };
    const onLeave = () => {
      mouse.on = false;
    };

    const render = (now: number) => {
      tick(now, 1);
      renderer.render(scene, camera);
    };

    // f = frame factor (1 at 60 fps), so the per-frame spring constants hold at any refresh rate
    const tick = (now: number, f: number) => {
      const t = now / 1000;
      const o = opts.current;
      const cx = W / 2;
      const cy = Hpx / 2;
      const targetS = Math.min(W, Hpx) * clamp(o.size, 0.1, 0.95);
      if (!started) {
        Object.assign(pos, { x: cx, y: cy });
        sz.s = targetS;
        started = true;
      }
      const active = mouse.on && now - mouse.last < 5000;

      // where it wants to be: the centre, leaning toward the pointer, or under the grabbing hand
      let tx = cx;
      let ty = cy;
      const m = targetS * 0.55;
      if (drag) {
        tx = mouse.x + drag.dx;
        ty = mouse.y + drag.dy;
      } else if (active && fine) {
        tx = cx + clamp(mouse.x - cx, -W, W) * o.follow;
        ty = cy + clamp(mouse.y - cy, -Hpx, Hpx) * o.follow;
      } else {
        tx = cx + Math.sin(t * 0.43) * W * 0.035;
        ty = cy + Math.sin(t * 0.61 + 1) * Hpx * 0.025;
      }
      tx = clamp(tx, m, W - m);
      ty = clamp(ty, m, Hpx - m);

      // idle: an occasional happy hop
      if (!reduce && !active && !drag && now > nextHop) {
        jigV += 0.06;
        pos.vy -= 6;
        nextHop = now + 4500 + Math.random() * 4000;
      }

      const bob = reduce ? 0 : Math.sin(t * 1.4) * targetS * 0.03;
      const pvx = pos.vx;
      const pvy = pos.vy;
      const damp = Math.pow(0.8, f);
      pos.vx = (pos.vx + (tx - pos.x) * 0.06 * f) * damp;
      pos.vy = (pos.vy + (ty + bob - pos.y) * 0.06 * f) * damp;
      pos.x += pos.vx * f;
      pos.y += pos.vy * f;
      const ax = (pos.vx - pvx) / f;
      const ay = (pos.vy - pvy) / f;
      sz.v = (sz.v + (targetS - sz.s) * 0.07 * f) * Math.pow(0.78, f);
      sz.s = Math.max(16, sz.s + sz.v * f);
      const wpp = H / Hpx; // world units per px
      const pxToBody = 2 / sz.s; // body radius 1 = half the diameter
      root.position.set((pos.x - cx) * wpp, -(pos.y - cy) * wpp, 0);
      root.scale.setScalar(sz.s * 0.5 * wpp * 0.9);

      // squash & stretch along the motion (volume kept) + the tap jiggle
      const speed = Math.hypot(pos.vx, pos.vy);
      const st = 1 + Math.min(speed * 0.018, 0.34);
      const ang = Math.atan2(-pos.vy, pos.vx);
      jigV = (jigV - jig * 0.18 * f) * Math.pow(0.86, f);
      jig += jigV * f;
      swing.rotation.z = ang;
      squash.scale.set(st * (1 - jig * 0.5), (1 / st) * (1 + jig), 1 - jig * 0.3);
      unswing.rotation.z = -ang + Math.sin(t * 0.8) * 0.05 - clamp(pos.vx * 0.012, -0.22, 0.22);

      // the cursor in body space
      const mdx = (mouse.x - pos.x) * pxToBody;
      const mdy = -(mouse.y - pos.y) * pxToBody;
      const md = Math.hypot(mdx, mdy);
      const near = active && fine ? clamp(1 - (md - 1) / 1.6, 0, 1) : 0;
      const k = 1 - Math.pow(0.88, f);
      reachAmt += (near * (md > 0.95 ? 1 : 0.3) * (drag ? 0 : 1) - reachAmt) * k;
      const petting = active && md < 1;
      happy += ((petting ? 1 : 0) - happy) * k;
      if (!drag) el.style.cursor = petting && o.draggable ? "grab" : "";

      // gaze: toward the pointer, or glancing around when idle
      let lx: number;
      let ly: number;
      if (active) {
        lx = clamp(mdx / 3.2, -1, 1);
        ly = clamp(-mdy / 3.2, -1, 1);
      } else {
        lx = Math.sin(t * 0.5) * 0.35 + Math.sin(t * 1.3) * 0.1;
        ly = Math.sin(t * 0.37) * 0.18;
      }
      const lk = 1 - Math.pow(0.9, f);
      gaze.x += (lx - gaze.x) * lk;
      gaze.y += (ly - gaze.y) * lk;
      bodyG.rotation.y = gaze.x * 0.5;
      bodyG.rotation.x = gaze.y * 0.38;

      // body-space directions for the reach and the slosh
      bodyG.updateWorldMatrix(true, false);
      bodyG.getWorldQuaternion(qInv).invert();
      reachDir.lerp(tmp.set(mdx, mdy, 0.35).normalize().applyQuaternion(qInv), 0.2).normalize();
      acc.lerp(tmp.set(ax, -ay, 0).multiplyScalar(pxToBody * 2.2).clampLength(0, 0.32).applyQuaternion(qInv), 0.35);

      // displace the surface (the eyes sit on the same surface, so they never sink in)
      const arr = posAttr.array as Float32Array;
      const ra = reachAmt * 0.42;
      const wob = reduce ? 0 : 1;
      const rAt = (nx: number, ny: number, nz: number) => {
        let r = 1 + wob * (0.02 * Math.sin(3.1 * nx + t * 2.0) + 0.017 * Math.sin(2.7 * ny + t * 2.6 + 1) + 0.014 * Math.sin(3.3 * nz + t * 1.7 + 2));
        const rd = nx * reachDir.x + ny * reachDir.y + nz * reachDir.z;
        if (rd > 0 && ra > 0.001) {
          const q = rd * rd * rd * rd;
          r += ra * q * q;
        }
        return r - (nx * acc.x + ny * acc.y + nz * acc.z) * 0.9;
      };
      for (let i = 0; i < count; i++) {
        const nx = base[i * 3];
        const ny = base[i * 3 + 1];
        const nz = base[i * 3 + 2];
        const r = rAt(nx, ny, nz);
        arr[i * 3] = nx * r * ELL.x;
        arr[i * 3 + 1] = ny * r * ELL.y;
        arr[i * 3 + 2] = nz * r * ELL.z;
      }
      posAttr.needsUpdate = true;
      geo.computeVertexNormals();

      // eyes: look, blink, squint when petted
      if (now > nextBlink) {
        blinkUntil = now + 130;
        nextBlink = now + 2200 + Math.random() * 3800 + (Math.random() < 0.2 ? -1900 : 0);
      }
      const lid = !reduce && now < blinkUntil ? 0.08 : 1 - happy * 0.6;
      for (const e of eyeList) {
        const r = rAt(e.n.x, e.n.y, e.n.z) - 0.012;
        e.g.position.set(e.n.x * r * ELL.x, e.n.y * r * ELL.y, e.n.z * r * ELL.z);
        e.look.scale.set(1, lid, 1);
        e.look.position.set(gaze.x * 0.03, -gaze.y * 0.03, 0);
      }

      // soft contact shadow on the floor under the body: shrinks and fades as it rises
      if (shadowColor) {
        const floor = Math.min(Hpx - 4, cy + targetS * 0.56);
        const lift = clamp((floor - (pos.y + sz.s * 0.46)) / (targetS * 0.8), 0, 1);
        const w = sz.s * (0.82 - lift * 0.3) * (1 + jig * 0.6);
        shadow.style.transform = `translate3d(${(pos.x - w / 2).toFixed(1)}px, ${(floor - w * 0.11).toFixed(1)}px, 0)`;
        shadow.style.width = `${w.toFixed(1)}px`;
        shadow.style.height = `${(w * 0.22).toFixed(1)}px`;
        shadow.style.opacity = (0.95 - lift * 0.6 - clamp(speed / 30, 0, 0.3)).toFixed(2);
      }
    };

    let raf = 0;
    let last = performance.now();
    let visible = true;
    const loop = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const f = clamp((now - last) / (1000 / 60), 0.25, 3);
      last = now;
      tick(now, f);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      if (reduce || raf || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });
    io.observe(el);
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    render(performance.now());

    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    document.addEventListener("visibilitychange", wake);
    wake();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      document.removeEventListener("visibilitychange", wake);
      geo.dispose();
      eyeGeo.dispose();
      dotGeo.dispose();
      skin.dispose();
      ink.dispose();
      shine.dispose();
      shineSoft.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      el.style.cursor = "";
      mats.current = null;
    };
  }, [eyes, shadowColor]);

  return (
    <div
      ref={host}
      role="img"
      aria-label="A glossy blob character"
      className={className}
      style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", touchAction: "none", ...style }}
    >
      {shadowColor && (
        <div
          ref={shadowRef}
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            borderRadius: "50%",
            pointerEvents: "none",
            background: `radial-gradient(closest-side, ${shadowColor}, transparent)`,
            transform: "translate3d(-999px,-999px,0)",
          }}
        />
      )}
    </div>
  );
}
