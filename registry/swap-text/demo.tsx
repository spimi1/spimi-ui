"use client";

import { useEffect, useState } from "react";
import { SwapText, type SwapTextProps } from "./swap-text";

type DemoProps = Partial<SwapTextProps> & {
  /** comma-separated words the demo cycles through */
  words?: string;
};

const WORDS = "Hello, Hola, Bonjour, Hallo, Ciao, Hej, Olá, Cześć";
const DEFAULTS = { mode: "auto", staggerDelay: 18, duration: 320 } satisfies Partial<SwapTextProps>;

export default function Demo({ words = WORDS, text, ...props }: DemoProps) {
  const list = words
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 24);
  const [i, setI] = useState(0);
  const count = list.length;

  useEffect(() => {
    if (count < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setI((v) => v + 1), 1800);
    return () => window.clearInterval(t);
  }, [count]);

  const word = text ?? (count ? list[i % count] : "Hello");
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        background: "#d9d9d9",
        color: "#111113",
        containerType: "inline-size",
      }}
    >
      <SwapText
        {...DEFAULTS}
        {...props}
        text={word}
        style={{
          justifyItems: "center",
          textAlign: "center",
          font: "800 clamp(52px, 17cqw, 220px)/1 var(--font-display)",
          letterSpacing: "-0.05em",
          paddingBottom: "0.08em",
        }}
      />
    </div>
  );
}
