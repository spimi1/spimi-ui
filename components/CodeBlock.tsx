"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/site";

export function CodeBlock({ html, raw, title, collapsible = false }: { html: string; raw: string; title?: string; collapsible?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  const slug = /^\/components\/([a-z0-9-]+)/.exec(usePathname())?.[1];
  const copy = async () => {
    await navigator.clipboard.writeText(raw);
    if (slug) track("copy", { slug });
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <div className={`code${open ? "" : " code-collapsed"}`}>
      <div className="code-head">
        <span>{title}</span>
        <button className="copy" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {!open && (
        <div className="code-more">
          <button className="copy" onClick={() => setOpen(true)}>Show all {raw.split("\n").length} lines</button>
        </div>
      )}
    </div>
  );
}
