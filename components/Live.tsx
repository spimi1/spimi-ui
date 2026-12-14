"use client";

import { useEffect, useRef, useState } from "react";
import { demos } from "@/registry/demos.gen";

/** Mounts a demo only while it is on screen (WebGL contexts are a scarce resource). */
export function Live({
  slug,
  eager = false,
  replay = 0,
  props,
}: {
  slug: string;
  eager?: boolean;
  replay?: number | string;
  props?: Record<string, unknown>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(eager);
  const Demo = demos[slug];

  useEffect(() => {
    if (eager) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: "120px 0px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, [eager]);

  return (
    <div ref={box} className="live">
      {on && Demo ? <Demo key={replay} {...props} /> : <div className="poster">loading…</div>}
    </div>
  );
}
