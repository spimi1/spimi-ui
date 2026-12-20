import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "chat-thread",
  title: "Chat Thread",
  description:
    "An FAQ told as a chat: the question slides in, a typing pill appears, then the pill opens up into the answer and follow-ups drift in, without shifting the page.",
  category: "Text",
  tags: ["faq", "chat", "bubbles", "scroll", "zero deps"],
  dependencies: [],
  props: [
    { name: "items", type: "{ q: ReactNode; a: ReactNode[] }[]", description: "Questions, each with one or more answer bubbles." },
    { name: "avatar", type: "ReactNode", default: '"A"', description: "What sits in the answer's avatar circle (an <img>, initials, an icon)." },
    { name: "typingDelay", type: "number", default: "650", description: "ms from the question to the typing pill." },
    { name: "typingTime", type: "number", default: "1050", description: "ms the typing pill shows before the answer opens." },
    { name: "questionBg", type: "string", default: '"#141414"', description: "Question bubble colour." },
    { name: "questionColor", type: "string", default: '"#f4f4f2"', description: "Question text colour." },
    { name: "answerBg", type: "string", default: '"#ffffff"', description: "Answer bubble and avatar colour." },
    { name: "answerColor", type: "string", default: '"#141414"', description: "Answer text colour." },
    { name: "accent", type: "string", default: '"#e6ff5c"', description: "Avatar ring and typing dots." },
    { name: "trigger", type: '"view" | "mount"', default: '"view"', description: "Play each thread as it scrolls into view, or all on mount." },
  ],
  controls: [
    { prop: "questionBg", label: "Question", type: "color", default: "#141414" },
    { prop: "answerBg", label: "Answer", type: "color", default: "#ffffff" },
    { prop: "accent", label: "Accent", type: "color", default: "#e6ff5c" },
    { prop: "typingTime", label: "Typing (ms)", type: "number", default: 1050, min: 300, max: 3000, step: 50 },
  ],
  usage: `<ChatThread
  avatar={<img src="/logo.svg" alt="" />}
  items={[
    { q: "How long does it take?", a: ["Usually 6 to 8 weeks.", "We send a timeline after the first call."] },
  ]}
/>`,
  origin: "Made for a law firm's FAQ, so the answers read like a conversation with the team instead of an accordion.",
  preview: { height: 560 },
};
