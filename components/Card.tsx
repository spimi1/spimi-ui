"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isNewSinceVisit, setFlag, useSite } from "@/lib/site";
import type { Meta } from "@/lib/types";
import { demos } from "@/registry/demos.gen";
import { Reactions } from "./Reactions";

export type CardItem = Pick<Meta, "slug" | "title" | "category" | "dependencies" | "preview">;

/** Grid card: a still poster that turns into the live demo on hover (or when centred on touch screens). */
export function Card({ item }: { item: CardItem }) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [shown, setShown] = useState(false);
  const site = useSite();
  const flags = site.flags[item.slug];
  const fresh = isNewSinceVisit(site, item.slug);
  const Demo = demos[item.slug];
  const go = (v: boolean) => {
    setLive(v);
    if (!v) setShown(false);
  };

  // touch screens have no hover: play the card that sits in the middle band of the screen
  useEffect(() => {
    if (matchMedia("(hover: hover)").matches) return;
    const io = new IntersectionObserver(([e]) => go(e.isIntersecting), { rootMargin: "-35% 0px -35% 0px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  // let the demo paint a frame before fading the poster out
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => setShown(true), 260);
    return () => clearTimeout(t);
  }, [live]);

  return (
    <article className="card" onPointerEnter={(e) => e.pointerType === "mouse" && go(true)} onPointerLeave={(e) => e.pointerType === "mouse" && go(false)}>
      <div ref={box} className="card-stage" data-theme={item.preview?.theme ?? "light"}>
        {live && Demo && (
          <div className="live">
            <Demo />
          </div>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="card-poster" src={`/posters/${item.slug}.webp`} alt={`${item.title} preview`} loading="lazy" decoding="async" data-hidden={live && shown} />
        {site.admin ? (
          <div className="card-admin" role="group" aria-label={`${item.title} flags`}>
            {(
              [
                ["new", "New"],
                ["featured", "Popular"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="card-flag"
                aria-pressed={!!flags?.[key]}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void setFlag(item.slug, key, !flags?.[key]);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          fresh && (
            <div className="card-badges">
              <span className="badge badge-fresh">New since your last visit</span>
            </div>
          )
        )}
        <a className="card-expand" href={`/p/${item.slug}`} target="_blank" rel="noreferrer" aria-label={`Open ${item.title} full screen`}>
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
        <Link href={`/components/${item.slug}`} className="card-hit" aria-label={`${item.title}: code and props`} />
      </div>
      <div className="card-foot">
        <Link href={`/components/${item.slug}`} className="card-meta">
          <b>{item.title}</b>
          <span>{item.category}</span>
        </Link>
        <Reactions slug={item.slug} title={item.title} />
      </div>
    </article>
  );
}
