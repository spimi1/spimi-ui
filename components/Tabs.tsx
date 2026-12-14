"use client";

import { useState, type ReactNode } from "react";

export function Tabs({ tabs }: { tabs: { label: string; content: ReactNode }[] }) {
  const [i, setI] = useState(0);
  return (
    <div className="section">
      <div className="tabs" role="tablist">
        {tabs.map((t, n) => (
          <button key={t.label} role="tab" aria-selected={i === n} onClick={() => setI(n)}>
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, n) => (
        <div key={t.label} role="tabpanel" hidden={i !== n} style={{ display: i === n ? "grid" : "none", gap: 14 }}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
