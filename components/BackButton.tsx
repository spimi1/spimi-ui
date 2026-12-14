"use client";

import { useRouter } from "next/navigation";

/** Back to where the visitor came from on this site (keeps their scroll), else to the list. */
export function BackButton() {
  const router = useRouter();
  return (
    <button
      className="cp-back"
      aria-label="Back"
      title="Back"
      onClick={() => {
        let internal = false;
        try {
          internal = !!document.referrer && new URL(document.referrer).origin === location.origin;
        } catch {}
        if (internal && history.length > 1) router.back();
        else router.push("/components");
      }}
    >
      <svg viewBox="0 0 16 16" aria-hidden>
        <path d="M13 8H3.5M7.5 3.5 3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
