"use client";

import { useSyncExternalStore } from "react";

// Live site state shared by every client component: admin flags (new / featured = "Popular" / hidden),
// like counts and this visitor's likes, when each component went live and when this browser
// last visited (for "new since your last visit"), and the saved list (kept on this device only).
// Without the worker (next dev) the API calls fail quietly and everything works locally.

export type Flags = { new: boolean; featured: boolean; hidden: boolean };

type Snapshot = {
  ready: boolean;
  flags: Record<string, Flags>;
  likes: Record<string, number>;
  liked: ReadonlySet<string>;
  saved: readonly string[];
  admin: boolean;
  /** launch time of each component, ms */
  added: Record<string, number>;
  /** end of this browser's previous visit, ms; null on a first visit */
  since: number | null;
};

const SAVED_KEY = "spimi-ui:saved";
const LIKED_KEY = "spimi-ui:liked";

const EMPTY: Snapshot = { ready: false, flags: {}, likes: {}, liked: new Set(), saved: [], admin: false, added: {}, since: null };
let snap: Snapshot = EMPTY;
const subs = new Set<() => void>();
let started = false;

const set = (patch: Partial<Snapshot>) => {
  snap = { ...snap, ...patch };
  subs.forEach((f) => f());
};

const readList = (key: string): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
};

const writeList = (key: string, list: Iterable<string>) => {
  try {
    localStorage.setItem(key, JSON.stringify([...list]));
  } catch {
    /* private mode */
  }
};

async function load() {
  set({ saved: readList(SAVED_KEY), liked: new Set(readList(LIKED_KEY)) });
  const [state, me] = await Promise.all([
    fetch("/api/state").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const patch: Partial<Snapshot> = { ready: true };
  if (state && typeof state === "object") {
    patch.flags = state.flags ?? {};
    patch.likes = state.likes ?? {};
    patch.added = state.added ?? {};
  }
  if (me && Array.isArray(me.liked)) {
    patch.liked = new Set<string>(me.liked);
    patch.admin = !!me.admin;
    patch.since = typeof me.since === "number" ? me.since : null;
    writeList(LIKED_KEY, me.liked);
  }
  set(patch);
}

function subscribe(f: () => void) {
  subs.add(f);
  if (!started && typeof window !== "undefined") {
    started = true;
    void load();
  }
  return () => subs.delete(f);
}

export function useSite() {
  return useSyncExternalStore(subscribe, () => snap, () => EMPTY);
}

export function track(kind: "view" | "copy" | "save" | "unsave" | "playground", data: { slug?: string; path?: string } = {}) {
  fetch("/api/track", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, ...data }),
    keepalive: true,
  }).catch(() => {});
}

export async function toggleLike(slug: string) {
  const on = !snap.liked.has(slug);
  const liked = new Set(snap.liked);
  if (on) liked.add(slug);
  else liked.delete(slug);
  const likes = { ...snap.likes, [slug]: Math.max(0, (snap.likes[slug] ?? 0) + (on ? 1 : -1)) };
  set({ liked, likes });
  writeList(LIKED_KEY, liked);
  try {
    const r = await fetch("/api/like", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, on }),
    });
    if (r.ok) {
      // the server has the last word: it may refuse (per-network cap)
      const d = (await r.json()) as { count: number; liked: boolean };
      const next = new Set(snap.liked);
      if (d.liked) next.add(slug);
      else next.delete(slug);
      set({ liked: next, likes: { ...snap.likes, [slug]: d.count } });
      writeList(LIKED_KEY, next);
    }
  } catch {
    /* offline or dev: keep the optimistic state */
  }
}

export function toggleSave(slug: string) {
  const on = !snap.saved.includes(slug);
  const saved = on ? [slug, ...snap.saved] : snap.saved.filter((s) => s !== slug);
  set({ saved });
  writeList(SAVED_KEY, saved);
  track(on ? "save" : "unsave", { slug });
}

/** Admin only: set New / Popular (featured) / hidden on a component. The worker checks the session. */
export async function setFlag(slug: string, key: keyof Flags, value: boolean) {
  const cur = snap.flags[slug] ?? { new: false, featured: false, hidden: false };
  set({ flags: { ...snap.flags, [slug]: { ...cur, [key]: value } } });
  try {
    const r = await fetch("/api/admin/flags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, [key]: value }),
    });
    if (!r.ok) throw new Error(String(r.status));
    if (r.status === 200) set({ flags: { ...snap.flags, [slug]: (await r.json()) as Flags } });
  } catch {
    set({ flags: { ...snap.flags, [slug]: cur } });
  }
}

/** added after this browser's previous visit */
export const isNewSinceVisit = (s: Snapshot, slug: string) => s.since !== null && (s.added[slug] ?? 0) > s.since;

/** visible to visitors: everything except components the admin hid */
export const isVisible = (s: Snapshot, slug: string) => !s.flags[slug]?.hidden;
