"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export const SEARCH_EVENT = "spimi:search";

/** Header search. On /components it filters the list live; elsewhere Enter opens /components?q=. */
export function SiteSearch() {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState("");
  const onList = path === "/components";

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const change = (v: string) => {
    setQ(v);
    if (!onList) return;
    history.replaceState(null, "", v ? `/components?q=${encodeURIComponent(v)}` : "/components");
    dispatchEvent(new CustomEvent(SEARCH_EVENT, { detail: v }));
  };

  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (!onList) router.push(q ? `/components?q=${encodeURIComponent(q)}` : "/components");
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden>
        <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input ref={input} value={q} onChange={(e) => change(e.target.value)} placeholder="Search components" aria-label="Search components" />
      <kbd>Ctrl K</kbd>
    </form>
  );
}
