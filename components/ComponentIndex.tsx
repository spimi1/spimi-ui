"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSite } from "@/lib/site";
import { CATEGORIES, type Meta } from "@/lib/types";
import { demos } from "@/registry/demos.gen";
import { Reactions } from "./Reactions";
import { EASE } from "./motion";
import { SEARCH_EVENT } from "./SiteSearch";

export type IndexItem = Pick<Meta, "slug" | "title" | "description" | "category" | "dependencies" | "preview" | "tags">;

// one line per category, shown next to its heading
const BLURB: Record<string, string> = {
  Saved: "Your shortlist, kept on this device.",
  Text: "Headlines that move when people read them.",
  Backgrounds: "Living surfaces to put your content on.",
  Interaction: "Things people will poke at twice.",
  Cursor: "The pointer, made part of the page.",
  Characters: "Small creatures with a mood of their own.",
  "3D": "Real depth, running right in the browser.",
  Data: "Numbers that feel alive.",
  Navigation: "Menus worth clicking.",
  Inputs: "Controls that respond like objects.",
  Loaders: "Waiting, made watchable.",
};

const SPRING = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;
const HEAD = 76; // sticky header height, keep in sync with .top

const match = (i: IndexItem, q: string) =>
  !q || [i.title, i.description, i.category, ...(i.tags ?? []), ...i.dependencies].join(" ").toLowerCase().includes(q.toLowerCase());

/**
 * /components: category rail on the left (follows the scroll), the list in the middle,
 * and a preview box on the right that glides to the row under the cursor.
 */
export function ComponentIndex({ items }: { items: IndexItem[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState<string>("");
  const [hover, setHover] = useState<string>(items[0]?.slug ?? "");
  const [boxY, setBoxY] = useState(0);
  const col = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const side = useRef<HTMLElement>(null);

  const site = useSite();
  const groups = useMemo(() => {
    const visible = items.filter((i) => !site.flags[i.slug]?.hidden && match(i, q));
    const saved = site.saved.map((s) => visible.find((i) => i.slug === s)).filter((i): i is IndexItem => !!i);
    const cats: { cat: string; list: IndexItem[] }[] = CATEGORIES.map((c) => ({ cat: c, list: visible.filter((i) => i.category === c) }));
    return [{ cat: "Saved", list: saved }, ...cats].filter((g) => g.list.length);
  }, [items, q, site.flags, site.saved]);
  // numbering and hover order follow the categories; saved rows repeat ones listed below
  const flat = useMemo(() => groups.filter((g) => g.cat !== "Saved").flatMap((g) => g.list), [groups]);
  const num = useMemo(() => new Map(flat.map((i, k) => [i.slug, k + 1])), [flat]);
  const current = flat.find((i) => i.slug === hover) ?? flat[0];

  // header search talks to us through a window event
  useEffect(() => {
    const on = (e: Event) => setQ((e as CustomEvent<string>).detail);
    addEventListener(SEARCH_EVENT, on);
    return () => removeEventListener(SEARCH_EVENT, on);
  }, []);

  // scroll spy: the active category is the last section whose top passed a line under the header
  useEffect(() => {
    let raf = 0;
    const spy = () => {
      raf = 0;
      const line = HEAD + innerHeight * 0.22;
      let now = groups[0]?.cat ?? "";
      for (const g of groups) {
        const el = document.getElementById(`cat-${g.cat}`);
        if (el && el.getBoundingClientRect().top <= line) now = g.cat;
      }
      setActive(now);
      // with the pointer off the list, keep the preview on a row of the section being read
      const g = groups.find((x) => x.cat === now);
      if (g && now !== "Saved") setHover((h) => (g.list.some((i) => i.slug === h) ? h : g.list[0].slug));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(spy);
    };
    raf = requestAnimationFrame(spy);
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, [groups]);

  // on phones the rail is a horizontal chip bar: keep the active chip in view
  useEffect(() => {
    const bar = side.current;
    const chip = bar?.querySelector<HTMLElement>('button[aria-current="true"]');
    if (!bar || !chip || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollTo({ left: chip.offsetLeft - bar.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
  }, [active]);

  // ?q= and ?cat= are read after mount, so the full list is in the prerendered HTML for crawlers
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const q0 = sp.get("q");
    if (q0) dispatchEvent(new CustomEvent(SEARCH_EVENT, { detail: q0.slice(0, 80) }));
    const cat = sp.get("cat");
    if (cat) document.getElementById(`cat-${cat}`)?.scrollIntoView({ block: "start" });
  }, []);

  // place the preview box level with the hovered row, clamped inside the sticky column
  const place = useCallback((slug: string) => {
    const row = rows.current.get(slug);
    const c = col.current;
    const b = box.current;
    if (!row || !c || !b) return;
    const r = row.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    const y = r.top + r.height / 2 - cr.top - b.offsetHeight / 2;
    setBoxY(Math.max(0, Math.min(cr.height - b.offsetHeight, y)));
  }, []);

  useLayoutEffect(() => {
    if (current) place(current.slug);
  }, [current, place]);

  // rows move under a still box while scrolling, so re-aim on scroll too
  useEffect(() => {
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (current) place(current.slug);
      });
    };
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, [current, place]);

  const jump = (cat: string) => {
    const el = document.getElementById(`cat-${cat}`);
    if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - HEAD - 24, behavior: "smooth" });
  };

  return (
    <div className="idx">
      <motion.aside
        ref={side}
        className="idx-side"
        aria-label="Categories"
        initial={{ opacity: 0, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.1 }}
      >
        <p className="idx-side-label">Categories</p>
        <ul>
          {groups.map((g, gi) => {
            const on = g.cat === active;
            return (
              <motion.li
                key={g.cat}
                data-on={on}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, ease: EASE, delay: 0.15 + gi * 0.035 }}
              >
                <button onClick={() => jump(g.cat)} aria-current={on ? "true" : undefined}>
                  {on && <motion.span layoutId="rail" className="rail" transition={SPRING} />}
                  <span className="rail-name">{g.cat}</span>
                  <span className="rail-count">{g.list.length}</span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.ol
                      className="rail-items"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING}
                    >
                      {g.list.map((i) => (
                        <li key={i.slug} data-hot={i.slug === current?.slug}>
                          <Link href={`/components/${i.slug}`} onPointerEnter={() => setHover(i.slug)}>
                            {i.title}
                          </Link>
                        </li>
                      ))}
                    </motion.ol>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      </motion.aside>

      <div className="idx-list">
        <motion.header
          className="idx-head"
          initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.75, ease: EASE }}
        >
          <p className="idx-eyebrow">
            {flat.length} components · free · MIT
          </p>
          <h1>
            Take anything. <em>It&rsquo;s yours.</em>
          </h1>
          <p>
            Every piece here came out of a real site. Point at a row to watch it run, open it to tune it live, then copy one
            file or add it with one command.
          </p>
        </motion.header>

        {groups.length === 0 && (
          <p className="idx-empty">
            Nothing matches “{q}”.{" "}
            <button
              onClick={() => {
                setQ("");
                router.replace("/components");
              }}
            >
              Clear search
            </button>
          </p>
        )}

        {groups.map((g) => (
          <section key={g.cat} id={`cat-${g.cat}`} className="idx-group">
            <motion.h2
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              {g.cat} <span>{g.list.length}</span>
              {BLURB[g.cat] && <em>{BLURB[g.cat]}</em>}
            </motion.h2>
            <ul>
              {g.list.map((i, j) => {
                const hot = i.slug === current?.slug;
                const own = g.cat !== "Saved";
                const flags = site.flags[i.slug];
                return (
                  <motion.li
                    key={i.slug}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.55, ease: EASE, delay: Math.min(j, 6) * 0.045 }}
                    ref={
                      own
                        ? (el) => {
                            if (el) rows.current.set(i.slug, el);
                            else rows.current.delete(i.slug);
                          }
                        : undefined
                    }
                  >
                    <Link
                      href={`/components/${i.slug}`}
                      className="row"
                      data-hot={hot && own}
                      onPointerEnter={() => own && setHover(i.slug)}
                      onFocus={() => own && setHover(i.slug)}
                    >
                      {hot && own && <motion.span layoutId="row-hot" className="row-hot" transition={SPRING} />}
                      <span className="row-n">{String(num.get(i.slug)).padStart(2, "0")}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="row-thumb" src={`/posters/${i.slug}.webp`} alt="" loading="lazy" decoding="async" />
                      <span className="row-text">
                        <span className="row-title">
                          <b>{i.title}</b>
                          {flags?.featured && <i className="tag tag-odd">Popular</i>}
                          {flags?.new && <i className="tag tag-warm">New</i>}
                        </span>
                        <span className="row-desc">{i.description}</span>
                      </span>
                      <span className="row-deps">{(i.dependencies.length ? i.dependencies : ["0 deps"]).join(" · ")}</span>
                      <Reactions slug={i.slug} title={i.title} />
                      <span className="row-go" aria-hidden>
                        →
                      </span>
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <motion.div
        className="idx-preview"
        ref={col}
        aria-hidden
        initial={{ opacity: 0, scale: 0.96, filter: "blur(8px)" }}
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
      >
        <motion.div ref={box} className="pv" animate={{ y: boxY }} initial={false} transition={SPRING}>
          <div className="pv-stage" data-theme={current?.preview?.theme ?? "light"}>
            <AnimatePresence initial={false}>{current && <PreviewLayer key={current.slug} slug={current.slug} />}</AnimatePresence>
          </div>
          {current && (
            <div className="pv-foot">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={current.slug}
                  className="pv-title"
                  initial={{ y: 14, opacity: 0, filter: "blur(4px)" }}
                  animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                  exit={{ y: -14, opacity: 0, filter: "blur(4px)" }}
                  transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
                >
                  <b>{current.title}</b>
                  <span>{current.category}</span>
                </motion.div>
              </AnimatePresence>
              <span className="pv-live">
                <i /> live
              </span>
            </div>
          )}
        </motion.div>
      </motion.div>
    </div>
  );
}

/** One preview: the poster shows at once, the live demo fades in over it once it had time to paint. */
function PreviewLayer({ slug }: { slug: string }) {
  const Demo = demos[slug];
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 380);
    return () => clearTimeout(t);
  }, []);
  return (
    <motion.div
      className="pv-layer"
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {Demo && (
        <div className="pv-demo">
          <Demo />
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pv-poster" src={`/posters/${slug}.webp`} alt="" data-hidden={ready} />
    </motion.div>
  );
}
