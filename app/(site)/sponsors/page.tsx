import type { Metadata } from "next";
import { SHARE_IMAGE } from "@/lib/seo";
import { CopyEmail } from "@/components/CopyEmail";
import { Reveal, RevealEach } from "@/components/motion";
import { SPONSOR_EMAIL, SPONSORS } from "@/lib/sponsors";
import { metas } from "@/registry/index.gen";

export const metadata: Metadata = {
  title: "Sponsor",
  description: "Sponsor SPIMI UI: your brand between the components, right under the hero.",
  alternates: { canonical: "/sponsors" },
  openGraph: { url: "/sponsors", images: [SHARE_IMAGE] },
};

const MAIL = `mailto:${SPONSOR_EMAIL}?subject=${encodeURIComponent("Sponsoring SPIMI UI")}`;

export default function Sponsors() {
  return (
    <main className="sp">
      <section className="sp-hero">
        <RevealEach>
          <p className="sp-eyebrow">Sponsor SPIMI UI</p>
          <h1>
            Put your brand where developers come <em>looking for ideas.</em>
          </h1>
          <p className="sp-lead">
            {metas.length} free components, opened, tuned and copied into real projects. Sponsors keep them free and get a
            card in the grid, between the components, right under the hero.
          </p>
          <div className="sp-cta">
            <a href={MAIL} className="pill pill-dark pill-lg">
              Become a sponsor <span className="pill-arrow" aria-hidden>→</span>
            </a>
            <CopyEmail email={SPONSOR_EMAIL} />
          </div>
        </RevealEach>
      </section>

      <Reveal className="sp-perks">
        <div>
          <b>01</b>
          <h3>A card in the grid</h3>
          <p>Your logo sits between the components on the home page, in the first rows people see.</p>
        </div>
        <div>
          <b>02</b>
          <h3>A place on this page</h3>
          <p>Every sponsor is listed here with a short line and a direct link to your site.</p>
        </div>
        <div>
          <b>03</b>
          <h3>Free stays free</h3>
          <p>Your money keeps every component MIT and free, and pays for the next ones.</p>
        </div>
      </Reveal>

      <Reveal className="sp-list">
        <h2>
          Sponsors <span>{SPONSORS.length}</span>
        </h2>
        {SPONSORS.length ? (
          <div className="sp-grid">
            {SPONSORS.map((s) => (
              <a key={s.name} href={s.url} target="_blank" rel="sponsored noopener" className="sp-item" style={s.background ? { background: s.background } : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.logo ? <img src={s.logo} alt={s.name} /> : <b>{s.name}</b>}
                {s.tagline && <span>{s.tagline}</span>}
              </a>
            ))}
          </div>
        ) : (
          <a href={MAIL} className="sp-empty">
            <b>The first slot is open.</b>
            <span>Write to {SPONSOR_EMAIL} and your logo is the first one here.</span>
          </a>
        )}
      </Reveal>

      <Reveal className="sp-contact">
        <h2>Talk to us</h2>
        <p>Send your brand name, a link and a logo (SVG works best). We reply within a few days.</p>
        <a href={MAIL} className="sp-mail">
          {SPONSOR_EMAIL} <span aria-hidden>↗</span>
        </a>
      </Reveal>
    </main>
  );
}
