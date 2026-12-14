"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * SeamlessLoop: a looping video WITHOUT the jump at the seam.
 *
 * A plain `loop` cuts from the last frame to the first, and on fluid footage
 * that reads as a teleport. Here the same file plays in two stacked players
 * half a loop apart, and the top one fades out just before its own seam and
 * back in after it. At that moment the bottom player is mid-clip, far from
 * its cut, so the viewer always watches a continuous stretch.
 *
 * The offset is a DELAYED START, not a seek, on purpose: some static hosts
 * answer a `Range` request with a full 200 instead of a 206, the browser then
 * cannot seek and every `currentTime = x` is silently ignored. A seek-based
 * version passes locally and breaks in production. The second <video> costs no
 * second download: same URL, served from the cache.
 */
export type SeamlessLoopProps = {
  /** video URL (muted autoplay; any length) */
  src: string;
  /** first frame as an image, shown until the video can play */
  poster?: string;
  /** seconds the top layer takes to fade around its seam; shorter shows the cut again */
  fade?: number;
  /** playback rate; below 1 the footage flows lazier */
  rate?: number;
  /** object-fit of both players */
  fit?: CSSProperties["objectFit"];
  /** content layered over the video */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function SeamlessLoop({
  src,
  poster,
  fade = 0.55,
  rate = 1,
  fit = "cover",
  children,
  className,
  style,
}: SeamlessLoopProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLVideoElement>(null);
  const baseRef = useRef<HTMLVideoElement>(null);
  // fade and rate are read live: restarting the players would lose the half-loop offset
  const live = useRef({ fade, rate });
  useEffect(() => {
    live.current = { fade, rate };
    for (const v of [topRef.current, baseRef.current]) if (v) v.playbackRate = rate;
  }, [fade, rate]);

  useEffect(() => {
    const root = rootRef.current;
    const top = topRef.current;
    const base = baseRef.current;
    if (!root || !top || !base) return;

    // reduced motion: both layers hold the first frame
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      top.pause();
      base.pause();
      top.style.opacity = "1";
      return;
    }

    let frame = 0;
    let baseStarted = false;
    let onScreen = false;
    top.playbackRate = live.current.rate;
    base.playbackRate = live.current.rate;

    // autoplay can be refused even when muted; then the poster/first frame stays
    const play = (v: HTMLVideoElement) => void v.play().catch(() => {});

    const tick = () => {
      const d = top.duration;
      if (Number.isFinite(d) && d > 0) {
        const t = top.currentTime;
        // distance to the nearest end of the loop, mapped to 0..1
        const edge = Math.min(t, d - t);
        // fade 0 = a plain loop, cut included
        const fd = live.current.fade;
        top.style.opacity = fd > 0 ? String(Math.min(1, Math.max(0, edge / fd))) : "1";
        // the bottom layer starts when the top one is half way through. Keyed to the
        // top's real playhead (not a timer from loadedmetadata), so buffering or a
        // slower rate cannot push both seams together.
        if (!baseStarted && t >= d / 2) {
          baseStarted = true;
          play(base);
        }
      }
      frame = requestAnimationFrame(tick);
    };

    // off screen both players pause together, so the half-loop offset survives
    const io = new IntersectionObserver(([en]) => {
      onScreen = en.isIntersecting;
      cancelAnimationFrame(frame);
      if (onScreen) {
        play(top);
        if (baseStarted) play(base);
        frame = requestAnimationFrame(tick);
      } else {
        top.pause();
        base.pause();
      }
    });
    io.observe(root);

    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      top.pause();
      base.pause();
    };
  }, [src]);

  const layer: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, display: "block" };

  return (
    <div ref={rootRef} className={className} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", ...style }}>
      <video ref={baseRef} src={src} poster={poster} loop muted playsInline preload="auto" aria-hidden="true" style={layer} />
      <video ref={topRef} src={src} poster={poster} loop muted playsInline preload="auto" aria-hidden="true" style={layer} />
      {children ? <div style={{ position: "relative", height: "100%" }}>{children}</div> : null}
    </div>
  );
}
