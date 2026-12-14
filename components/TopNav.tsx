"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SPRING } from "./motion";

/** Header links: a soft pill glides under the pointer and rests on the current page. */
export function TopNav({ count }: { count: number }) {
  const path = usePathname();
  const [hover, setHover] = useState<string | null>(null);
  const links = [
    { href: "/components", label: "Components", sup: count },
    { href: "/docs", label: "Install" },
    { href: "/docs#mcp", label: "MCP" },
  ];
  const current = links.find((l) => l.href !== "/docs#mcp" && path.startsWith(l.href))?.href ?? null;
  const target = hover ?? current;
  return (
    <nav className="top-nav" onPointerLeave={() => setHover(null)}>
      {links.map((l) => (
        <Link key={l.href} href={l.href} onPointerEnter={() => setHover(l.href)} data-on={l.href === current}>
          {target === l.href && <motion.span layoutId="nav-pill" className="nav-pill" transition={SPRING} />}
          <span className="nav-label">
            {l.label} {l.sup != null && <sup>{l.sup}</sup>}
          </span>
        </Link>
      ))}
    </nav>
  );
}
