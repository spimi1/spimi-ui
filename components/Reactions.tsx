"use client";

import { motion } from "motion/react";
import { toggleLike, toggleSave, useSite } from "@/lib/site";

const HEART = "M8 13.6s-5.2-3.1-5.2-6.9A2.9 2.9 0 0 1 8 5a2.9 2.9 0 0 1 5.2 1.7c0 3.8-5.2 6.9-5.2 6.9Z";
const MARK = "M4.5 2.5h7v11L8 11l-3.5 2.5v-11Z";

/** Like (public count) and save (this device) buttons. */
export function Reactions({ slug, title, size = "sm" }: { slug: string; title: string; size?: "sm" | "lg" }) {
  const s = useSite();
  const liked = s.liked.has(slug);
  const saved = s.saved.includes(slug);
  const n = s.likes[slug] ?? 0;
  return (
    <div className={`react react-${size}`}>
      <button
        className="react-btn"
        data-on={liked}
        aria-pressed={liked}
        aria-label={`${liked ? "Unlike" : "Like"} ${title}`}
        title={liked ? "Unlike" : "Like"}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void toggleLike(slug);
        }}
      >
        <motion.svg viewBox="0 0 16 16" aria-hidden animate={liked ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
          <path d={HEART} fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </motion.svg>
        {(n > 0 || (size === "lg" && s.ready)) && <span>{n}</span>}
      </button>
      <button
        className="react-btn react-save"
        data-on={saved}
        aria-pressed={saved}
        aria-label={`${saved ? "Remove" : "Save"} ${title}${saved ? " from saved" : ""}`}
        title={saved ? "Saved" : "Save"}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSave(slug);
        }}
      >
        <motion.svg viewBox="0 0 16 16" aria-hidden animate={saved ? { y: [0, -2, 0] } : { y: 0 }} transition={{ duration: 0.3 }}>
          <path d={MARK} fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </motion.svg>
        {size === "lg" && <span>{saved ? "Saved" : "Save"}</span>}
      </button>
    </div>
  );
}
