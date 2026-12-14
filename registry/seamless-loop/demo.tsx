"use client";

import { SeamlessLoop, type SeamlessLoopProps } from "./seamless-loop";

// CC0 sample clip hosted by MDN; it is not a loop by itself, which is the point
const SRC = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const DEFAULTS = { src: SRC, fade: 0.7, rate: 0.85, fit: "cover" } satisfies SeamlessLoopProps;

export default function Demo(props: Partial<SeamlessLoopProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#111113" }}>
      <SeamlessLoop {...DEFAULTS} {...props} />
    </div>
  );
}
