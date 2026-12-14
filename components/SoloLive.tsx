"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Live } from "./Live";

/** /p/<slug>?props=<url-encoded JSON> opens the demo with playground values (shared from the component page). */
export function SoloLive({ slug }: { slug: string }) {
  const raw = useSearchParams().get("props");
  const props = useMemo(() => {
    if (!raw || raw.length > 4000) return undefined;
    try {
      const v: unknown = JSON.parse(raw);
      if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
      // only plain values: strings, numbers, booleans
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>).filter(
          ([k, x]) => /^[a-zA-Z][\w]{0,40}$/.test(k) && ["string", "number", "boolean"].includes(typeof x),
        ),
      );
    } catch {
      return undefined;
    }
  }, [raw]);
  return <Live slug={slug} eager props={props} />;
}
