"use client";

import { useState } from "react";

/** Email address with a one-click copy. */
export function CopyEmail({ email }: { email: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="sp-copy"
      onClick={async () => {
        await navigator.clipboard.writeText(email);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
    >
      <code>{email}</code>
      <span>{done ? "Copied" : "Copy"}</span>
    </button>
  );
}
