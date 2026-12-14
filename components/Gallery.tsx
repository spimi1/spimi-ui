"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isNewSinceVisit, useSite } from "@/lib/site";
import { CATEGORIES } from "@/lib/types";
import { SPONSORS } from "@/lib/sponsors";
import { Card, type CardItem } from "./Card";
import { SponsorCard, SponsorPromoCard } from "./SponsorCard";
import { EASE, SPRING } from "./motion";

/** Landing grid: filter chips + cards. New since the last visit first, then Popular, then most liked; hidden ones left out. */
export function Gallery({ items }: { items: CardItem[] }) {
  const site = useSite();
  const [cat, setCat] = useState("All");

  // most liked first; the ranking is taken once when the counts arrive so a click never reshuffles the grid
  const [rank, setRank] = useState<Record<string, number> | null>(null);
  if (!rank && site.ready) setRank(site.likes);

  // Cards stay hidden until the final order is known (or the API is slow), so the grid never
  // reshuffles in view. Layout springs switch on only after that first sort.
  const [go, setGo] = useState(false);
  const [settled, setSettled] = useState(false);
  const goAt = useRef(0);
  useEffect(() => {
    if (rank) setGo(true); // eslint-disable-line react-hooks/set-state-in-effect
    const t = setTimeout(() => setGo(true), 1500);
    return () => clearTimeout(t);
  }, [rank]);
  useEffect(() => {
    if (!go) return;
    goAt.current = performance.now();
    const r = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(r);
  }, [go]);
  const visible = useMemo(() => {
    const v = items.filter((i) => !site.flags[i.slug]?.hidden);
    // until the counts arrive the curated order stands
    if (!rank) return v;
    const fresh = (slug: string) => +isNewSinceVisit(site, slug);
    return [...v].sort(
      (a, b) =>
        fresh(b.slug) - fresh(a.slug) ||
        +!!site.flags[b.slug]?.featured - +!!site.flags[a.slug]?.featured ||
        (rank[b.slug] ?? 0) - (rank[a.slug] ?? 0),
    );
  }, [items, site, rank]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of visible) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [visible]);

  const hasNew = visible.some((i) => site.flags[i.slug]?.new);
  const hasPopular = visible.some((i) => site.flags[i.slug]?.featured);
  const saved = visible.filter((i) => site.saved.includes(i.slug));
  const chips = [
    "All",
    ...(hasNew ? ["New"] : []),
    ...(hasPopular ? ["Popular"] : []),
    ...(saved.length ? ["Saved"] : []),
    ...CATEGORIES.filter((c) => counts[c]),
  ];
  const active = chips.includes(cat) ? cat : "All";

  const shown =
    active === "All"
      ? visible
      : active === "New"
        ? visible.filter((i) => site.flags[i.slug]?.new)
        : active === "Popular"
          ? visible.filter((i) => site.flags[i.slug]?.featured)
          : active === "Saved"
            ? saved
            : visible.filter((i) => i.category === active);

  // sponsors sit in the first rows, then the slot pitch; only in the unfiltered view
  type Cell = { key: string; node: ReactNode };
  const cells: Cell[] = shown.map((m) => ({ key: m.slug, node: <Card item={m} /> }));
  if (active === "All") {
    cells.splice(Math.min(2, cells.length), 0, ...SPONSORS.map((sp) => ({ key: `sponsor:${sp.name}`, node: <SponsorCard s={sp} /> })));
    cells.splice(Math.min(4 + SPONSORS.length, cells.length), 0, { key: "sponsor-promo", node: <SponsorPromoCard /> });
  }

  return (
    <section className="browse" id="browse">
      <motion.div
        className="browse-head"
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.35 }}
      >
        <h2>
          Browse components <span>{visible.length}</span>
        </h2>
        <LayoutGroup id="chips">
          <div className="chips" role="toolbar" aria-label="Filter components">
            <AnimatePresence initial={false}>
              {chips.map((c) => (
                <motion.button
                  key={c}
                  layout
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={SPRING}
                  aria-pressed={active === c}
                  onClick={() => setCat(c)}
                  whileTap={{ scale: 0.94 }}
                >
                  {active === c && <motion.i className="chip-pill" layoutId="chip-pill" transition={SPRING} />}
                  <span className="chip-label">
                    {c}
                    {c === "Saved" && <span>{saved.length}</span>}
                  </span>
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        </LayoutGroup>
      </motion.div>
      <motion.div className="grid" layout={settled}>
        <AnimatePresence mode="popLayout">
          {cells.map((c, i) => (
            <Reveal key={c.key} index={i} go={go} goAt={goAt} layout={settled}>
              {c.node}
            </Reveal>
          ))}
        </AnimatePresence>
      </motion.div>
    </section>
  );
}

/**
 * One grid cell. Everything on screen when the grid is ready comes in as one wave (left to right,
 * row by row); cards further down come in as they scroll in, once ~64px of them shows.
 */
function Reveal({
  index,
  go,
  goAt,
  layout,
  children,
}: {
  index: number;
  go: boolean;
  goAt: React.RefObject<number>;
  layout: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [delay, setDelay] = useState<number | null>(null);
  const at = useRef(index);
  useEffect(() => {
    at.current = index;
  }, [index]);
  // observe only once the grid has its final order, so a card is judged where it actually sits
  useEffect(() => {
    if (!go || delay !== null || !ref.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const i = at.current;
        const firstWave = performance.now() - goAt.current < 400;
        setDelay((i % 3) * 0.08 + (firstWave ? Math.floor(i / 3) * 0.14 + 0.2 : 0));
      },
      { rootMargin: "0px 0px -64px 0px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [go, delay, goAt]);
  return (
    <motion.div
      ref={ref}
      layout={layout}
      initial={{ opacity: 0, y: 56, scale: 0.94, filter: "blur(8px)" }}
      animate={delay !== null ? { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" } : undefined}
      exit={{ opacity: 0, scale: 0.94, filter: "blur(6px)", transition: { duration: 0.25 } }}
      transition={{ layout: SPRING, default: { duration: 0.85, ease: EASE, delay: delay ?? 0 } }}
    >
      {children}
    </motion.div>
  );
}
