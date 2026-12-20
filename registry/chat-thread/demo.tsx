"use client";

import { useEffect, useState } from "react";
import { ChatThread, type ChatThreadProps } from "./chat-thread";

const ITEMS = [
  { q: "Can I copy a component into my own project?", a: ["Yes. Every component is one React file you own. Paste it in or pull it with the shadcn CLI."] },
  {
    q: "Does it need a UI framework?",
    a: ["No. Styles ship inside the file, so it works next to Tailwind, CSS modules or plain CSS.", "Colours are props, so it can match any brand."],
  },
];

const DEFAULTS = {
  questionBg: "#141414",
  answerBg: "#ffffff",
  accent: "#e6ff5c",
  typingTime: 1050,
} satisfies Partial<ChatThreadProps>;

// plays the whole conversation, holds, then replays
export default function Demo(props: Partial<ChatThreadProps>) {
  const [run, setRun] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setRun((r) => r + 1), 7000 + (props.typingTime ?? 1050) * 2);
    return () => clearTimeout(id);
  }, [run, props.typingTime]);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "auto", background: "#efede6", color: "#141414", containerType: "size" }}>
      <div style={{ padding: "clamp(24px, 20cqh, 190px) clamp(16px, 5cqw, 56px) 80px" }}>
        <ChatThread key={run} {...DEFAULTS} {...props} items={ITEMS} trigger="mount" style={{ maxWidth: 640, margin: "0 auto" }} />
      </div>
    </div>
  );
}
