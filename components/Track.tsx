"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/site";

/** One page view per route change. No cookies, no IDs; the worker only keeps daily counters. */
export function Track() {
  const path = usePathname();
  useEffect(() => {
    if (navigator.webdriver) return;
    track("view", { path: path.toLowerCase().replace(/\/+$/, "") || "/" });
  }, [path]);
  return null;
}
