import Link from "next/link";
import type { ReactNode } from "react";
import { GitHubStars } from "@/components/GitHubStars";
import { SiteSearch } from "@/components/SiteSearch";
import { TopNav } from "@/components/TopNav";
import { Track } from "@/components/Track";
import { metas } from "@/registry/index.gen";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="top top-in">
        <div className="top-left">
          <Link href="/" className="brand" aria-label="SPIMI UI home">
            {/* the spimi.me mark */}
            <svg viewBox="0 0 32 32" aria-hidden>
              <rect width="32" height="32" rx="7" fill="var(--odd)" />
              <path d="M23 8H10v8h12v8H9" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="miter" />
            </svg>
            <span>
              SPIMI <b>UI</b>
            </span>
          </Link>
          <TopNav count={metas.length} />
        </div>
        <SiteSearch />
        <div className="top-right">
          <GitHubStars />
          <a href="https://spimi.me" target="_blank" rel="noreferrer" className="top-link">
            spimi.me ↗
          </a>
          <Link href="/components" className="pill pill-dark">
            Browse
          </Link>
        </div>
      </header>
      <Track />
      {children}
      <footer className="foot">
        <span>SPIMI UI · free for personal and commercial work (MIT)</span>
        <Link href="/sponsors">Sponsor us</Link>
        <a href="https://spimi.me" target="_blank" rel="noreferrer">
          Made by Spimi
        </a>
      </footer>
    </>
  );
}
