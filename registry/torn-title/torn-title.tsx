"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type ElementType,
  type Ref,
} from "react";

/**
 * TornTitle: a heading that rips into place. The text sits behind a torn-paper SVG
 * filter (turbulent displacement + grit holes); on play the displacement starts at
 * a violent multiple of its resting strength and settles, the turbulence seed is
 * re-rolled every 60ms so the tear crackles, and the letters flicker on in a random
 * stepped order.
 */
export type TornTitleHandle = {
  /** play the tear-in again */
  play: () => void;
};

export type TornTitleProps = {
  text: string;
  as?: ElementType;
  /** length of the tear settling, ms */
  duration?: number;
  /** when to play: on mount, when scrolled into view, or only via `ref.play()` / `playKey` */
  trigger?: "mount" | "in-view" | "manual";
  /** change this value to replay the tear-in */
  playKey?: string | number;
  /** displacement at the start, as a multiple of the resting one */
  tear?: number;
  /** resting roughness of the edges, in em of the font size */
  roughness?: number;
  /** amount of grit holes punched into the letters, 0-1 (0 = none) */
  grit?: number;
  /** soft drop shadow under the torn letters */
  shadow?: boolean;
  /** delay between letters starting to flicker, ms */
  stagger?: number;
  /** imperative handle: `ref.current.play()` */
  ref?: Ref<TornTitleHandle>;
  className?: string;
  style?: CSSProperties;
};

// stepped flicker of each letter: opacity and a sideways jolt (in % of the letter width)
const OPACITY = [0, 1, 0.1, 0.9, 0.25, 1];
const JOLT = [-16, 10, -6, 3, 0, 0];
const FLICKER = 600;
const SEG = FLICKER / (OPACITY.length - 1);

export function TornTitle({
  text,
  as: Tag = "h1",
  duration = 1900,
  trigger = "mount",
  playKey,
  tear = 16,
  roughness = 0.026,
  grit = 0.5,
  shadow = true,
  stagger = 100,
  ref,
  className,
  style,
}: TornTitleProps) {
  const id = `torn-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const el = useRef<HTMLElement>(null);
  const disp = useRef<SVGFEDisplacementMapElement>(null);
  const warp = useRef<SVGFETurbulenceElement>(null);
  const gritT = useRef<SVGFETurbulenceElement>(null);
  const playRef = useRef<() => void>(() => {});
  // words stay unbreakable, letters inside them animate one by one
  const words = text.split(/(\s+)/).filter(Boolean);

  useImperativeHandle(ref, () => ({ play: () => playRef.current() }), []);

  useEffect(() => {
    const n = el.current;
    if (!n) return;
    const letters = [...n.querySelectorAll<HTMLSpanElement>("[data-l]")];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rest = 7;
    let raf = 0;

    // the filter is tuned in em, so the tear looks the same at any font size
    const fit = () => {
      const fs = parseFloat(getComputedStyle(n).fontSize) || 64;
      rest = Math.max(1.2, fs * roughness);
      const fx = 1.53 / Math.pow(fs, 0.67);
      warp.current?.setAttribute("baseFrequency", `${fx.toFixed(4)} ${(fx * 1.43).toFixed(4)}`);
      gritT.current?.setAttribute("baseFrequency", Math.min(1.4, 7.5 / Math.sqrt(fs)).toFixed(3));
      if (!raf) disp.current?.setAttribute("scale", rest.toFixed(1));
    };

    const show = (v: boolean) => {
      for (const l of letters) {
        l.style.opacity = v ? "" : "0";
        l.style.transform = "";
      }
    };

    const play = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (reduce) {
        show(true);
        fit();
        return;
      }
      // random order: each letter gets a start slot
      const order = letters.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [order[i], order[j]] = [order[j], order[i]];
      }
      const slot = new Array<number>(letters.length);
      for (let k = 0; k < order.length; k++) slot[order[k]] = k * stagger;
      const end = Math.max(duration, (letters.length - 1) * stagger + FLICKER);
      const t0 = performance.now();
      let lastSeed = 0;
      let live = true;

      const frame = (now: number) => {
        const e = now - t0;
        const u = Math.min(1, e / duration);
        const k = 1 + (tear - 1) * (1 - u) * (1 - u); // power2.out from `tear` to 1
        disp.current?.setAttribute("scale", (rest * k).toFixed(1));
        if (live && k > 1.25 && now - lastSeed > 60) {
          lastSeed = now;
          warp.current?.setAttribute("seed", String(1 + Math.floor(Math.random() * 99)));
        } else if (live && k <= 1.25) {
          live = false;
          warp.current?.setAttribute("seed", "7");
        }
        letters.forEach((l, i) => {
          const le = e - slot[i];
          if (le < 0) {
            l.style.opacity = "0";
            return;
          }
          const s = Math.min(OPACITY.length - 1, Math.floor(le / SEG) + 1);
          l.style.opacity = s === OPACITY.length - 1 ? "" : String(OPACITY[s]);
          l.style.transform = JOLT[s] ? `translateX(${JOLT[s]}%)` : "";
        });
        if (e < end) raf = requestAnimationFrame(frame);
        else {
          raf = 0;
          show(true);
          warp.current?.setAttribute("seed", "7");
          disp.current?.setAttribute("scale", rest.toFixed(1));
        }
      };
      show(false);
      raf = requestAnimationFrame(frame);
    };
    playRef.current = play;

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(n);

    let io: IntersectionObserver | null = null;
    if (reduce) show(true);
    else if (trigger === "mount") play();
    else if (trigger === "in-view") {
      io = new IntersectionObserver(
        ([en]) => {
          if (!en.isIntersecting) return;
          io?.disconnect();
          play();
        },
        { threshold: 0.4 },
      );
      io.observe(n);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io?.disconnect();
      playRef.current = () => {};
    };
  }, [text, duration, trigger, tear, roughness, stagger, grit]);

  // a new playKey replays from the start, whatever the trigger
  const lastKey = useRef(playKey);
  useEffect(() => {
    if (lastKey.current === playKey) return;
    lastKey.current = playKey;
    playRef.current();
  }, [playKey]);

  return (
    <>
      <svg aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }}>
        <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence ref={warp} type="fractalNoise" baseFrequency="0.035 0.05" numOctaves={2} seed={7} result="warp" />
          <feDisplacementMap ref={disp} in="SourceGraphic" in2="warp" scale={7} xChannelSelector="R" yChannelSelector="G" result="rough" />
          {grit > 0 ? (
            <>
              <feTurbulence ref={gritT} type="fractalNoise" baseFrequency="0.55" numOctaves={1} seed={3} result="grit" />
              <feColorMatrix in="grit" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 ${(4.9 + (1 - Math.min(1, grit)) * 1.4).toFixed(2)}`} result="holes" />
              <feComposite in="rough" in2="holes" operator="in" result="torn" />
            </>
          ) : (
            <feOffset in="rough" dx={0} dy={0} result="torn" />
          )}
          {shadow ? (
            <feDropShadow in="torn" dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity="0.6" />
          ) : (
            <feOffset in="torn" dx={0} dy={0} />
          )}
        </filter>
      </svg>
      <Tag
        ref={el}
        aria-label={text}
        className={className}
        style={{ filter: `url(#${id})`, ...style }}
      >
        {words.map((w, wi) =>
          /^\s+$/.test(w) ? (
            <span key={wi}>{w}</span>
          ) : (
            <span key={wi} aria-hidden="true" style={{ display: "inline-block", whiteSpace: "nowrap" }}>
              {[...w].map((c, ci) => (
                <span
                  key={ci}
                  data-l=""
                  style={{ display: "inline-block", opacity: trigger === "manual" ? undefined : 0 }}
                >
                  {c}
                </span>
              ))}
            </span>
          ),
        )}
      </Tag>
    </>
  );
}
