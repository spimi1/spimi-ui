"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * ChatThread: questions and answers as a chat that plays out on scroll. Each question slides in
 * from the right, a typing pill appears under it, then that pill opens up into the first answer
 * and any follow-ups drift in one after another. Every answer is laid out from the start (just
 * hidden), so the page below never shifts while the thread plays.
 */
export type ChatItem = { q: ReactNode; a: ReactNode[] };

export type ChatThreadProps = {
  items: ChatItem[];
  /** What sits in the answer's avatar circle (an <img>, initials, an icon). */
  avatar?: ReactNode;
  /** ms from the question to the typing pill. */
  typingDelay?: number;
  /** ms the typing pill shows before the answer opens. */
  typingTime?: number;
  questionBg?: string;
  questionColor?: string;
  answerBg?: string;
  answerColor?: string;
  /** Avatar ring and typing dots. */
  accent?: string;
  /** Play the threads as they scroll into view (default) or all at once on mount. */
  trigger?: "view" | "mount";
  className?: string;
  style?: CSSProperties;
};

const CSS = `
.cth{display:grid;gap:clamp(32px,5vw,64px)}
.cth-t{display:grid;gap:12px}
.cth-b{margin:0;padding:14px 20px;border-radius:24px;font-size:16px;line-height:1.5;max-width:min(620px,86%)}
.cth-q{justify-self:end;border-bottom-right-radius:8px;background:var(--cth-qb);color:var(--cth-qc);font-size:1.2em;font-weight:600;letter-spacing:-.02em;line-height:1.25;
transform-origin:100% 100%;opacity:0;transform:translateY(22px) scale(.92);filter:blur(6px);
transition:opacity .7s cubic-bezier(.22,1,.36,1),transform .9s cubic-bezier(.22,1,.36,1),filter .7s cubic-bezier(.22,1,.36,1)}
.cth-t:not([data-s="0"]) .cth-q{opacity:1;transform:none;filter:none}
.cth-as{display:grid;grid-template-columns:40px 1fr;align-items:start;gap:12px}
.cth-av{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--cth-ab);color:var(--cth-ac);font-weight:700;font-size:14px;
box-shadow:0 0 0 2px var(--cth-x);overflow:hidden;opacity:0;transform:scale(.6);transition:opacity .5s cubic-bezier(.22,1,.36,1),transform .8s cubic-bezier(.34,1.56,.64,1)}
.cth-av img{width:70%;height:70%;object-fit:contain}
.cth-t[data-s="2"] .cth-av,.cth-t[data-s="3"] .cth-av{opacity:1;transform:none}
.cth-st{display:grid;gap:8px;justify-items:start}
.cth-a{position:relative;background:var(--cth-ab);color:var(--cth-ac);border-bottom-left-radius:8px;max-width:100%}
.cth-a .cth-x{display:block;opacity:0;transform:translateY(6px);transition:opacity .6s cubic-bezier(.22,1,.36,1) .25s,transform .8s cubic-bezier(.22,1,.36,1) .25s}
.cth-a.cth-1{clip-path:inset(0 calc(100% - 68px) calc(100% - 48px) 0 round 24px 24px 24px 8px);opacity:0;
transition:clip-path .9s cubic-bezier(.65,0,.2,1),opacity .4s cubic-bezier(.22,1,.36,1)}
.cth-t[data-s="2"] .cth-a.cth-1,.cth-t[data-s="3"] .cth-a.cth-1{opacity:1}
.cth-t[data-s="3"] .cth-a.cth-1{clip-path:inset(0 0 0 0 round 24px 24px 24px 8px)}
.cth-d{position:absolute;left:20px;top:20px;display:flex;gap:6px;transition:opacity .3s}
.cth-t[data-s="3"] .cth-d{opacity:0}
.cth-d i{width:8px;height:8px;border-radius:50%;background:var(--cth-x);animation:cth-typing 1s infinite ease-in-out}
.cth-d i:nth-child(2){animation-delay:.15s}.cth-d i:nth-child(3){animation-delay:.3s}
@keyframes cth-typing{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-5px);opacity:1}}
.cth-a:not(.cth-1){opacity:0;transform:translateY(18px) scale(.96);transform-origin:0 100%;
transition:opacity .7s cubic-bezier(.22,1,.36,1),transform .9s cubic-bezier(.22,1,.36,1);transition-delay:calc(.55s * var(--k))}
.cth-a:not(.cth-1) .cth-x{transition-delay:calc(.55s * var(--k))}
.cth-t[data-s="3"] .cth-a:not(.cth-1){opacity:1;transform:none}
.cth-t[data-s="3"] .cth-a .cth-x{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.cth-b,.cth-x,.cth-av{transition:none!important}.cth-d i{animation:none}}
`;

function Thread({ item, avatar, typingDelay, typingTime, trigger }: { item: ChatItem; avatar: ReactNode; typingDelay: number; typingTime: number; trigger: "view" | "mount" }) {
  const ref = useRef<HTMLDivElement>(null);
  // 0 hidden, 1 question, 2 typing, 3 answered
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const timers: number[] = [];
    const play = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setStage(3);
      setStage(1);
      timers.push(window.setTimeout(() => setStage(2), typingDelay));
      timers.push(window.setTimeout(() => setStage(3), typingDelay + typingTime));
    };
    if (trigger === "mount") {
      timers.push(window.setTimeout(play, 0));
      return () => timers.forEach(clearTimeout);
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        play();
      },
      { rootMargin: "0px 0px -22% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [trigger, typingDelay, typingTime]);

  return (
    <div className="cth-t" ref={ref} data-s={stage}>
      <p className="cth-b cth-q">{item.q}</p>
      <div className="cth-as">
        <span className="cth-av" aria-hidden="true">
          {avatar}
        </span>
        <div className="cth-st">
          {item.a.map((p, k) => (
            <p key={k} className={`cth-b cth-a${k === 0 ? " cth-1" : ""}`} style={{ ["--k" as string]: k }}>
              {k === 0 && (
                <span className="cth-d" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              <span className="cth-x">{p}</span>
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChatThread({
  items,
  avatar = "A",
  typingDelay = 650,
  typingTime = 1050,
  questionBg = "#141414",
  questionColor = "#f4f4f2",
  answerBg = "#ffffff",
  answerColor = "#141414",
  accent = "#e6ff5c",
  trigger = "view",
  className,
  style,
}: ChatThreadProps) {
  return (
    <div
      className={`cth${className ? ` ${className}` : ""}`}
      style={{
        ["--cth-qb" as string]: questionBg,
        ["--cth-qc" as string]: questionColor,
        ["--cth-ab" as string]: answerBg,
        ["--cth-ac" as string]: answerColor,
        ["--cth-x" as string]: accent,
        ...style,
      }}
    >
      <style href="spimi-chat-thread" precedence="default">
        {CSS}
      </style>
      {items.map((item, i) => (
        <Thread key={i} item={item} avatar={avatar} typingDelay={typingDelay} typingTime={typingTime} trigger={trigger} />
      ))}
    </div>
  );
}
