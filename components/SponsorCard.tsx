import Link from "next/link";
import type { Sponsor } from "@/lib/sponsors";

/** Grid card that sells the sponsor slot. */
export function SponsorPromoCard() {
  return (
    <article className="card card-promo">
      <Link href="/sponsors" className="promo-stage" aria-label="Sponsor SPIMI UI">
        <span className="badge promo-badge">Sponsor slot</span>
        <span className="promo-glow" aria-hidden />
        <span className="promo-title">
          Sponsor
          <br />
          us!
        </span>
        <span className="promo-line">Your brand next to the components developers come here to copy.</span>
      </Link>
      <div className="card-foot">
        <Link href="/sponsors" className="card-meta">
          <b>Your logo here</b>
          <span>Seen first, right under the hero</span>
        </Link>
        <Link href="/sponsors" className="promo-go" aria-hidden tabIndex={-1}>
          →
        </Link>
      </div>
    </article>
  );
}

/** A sponsor's card in the grid. */
export function SponsorCard({ s }: { s: Sponsor }) {
  return (
    <article className="card card-sponsor">
      <a className="sponsor-stage" href={s.url} target="_blank" rel="sponsored noopener" style={s.background ? { background: s.background } : undefined}>
        <span className="badge">Sponsor</span>
        {s.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logo} alt={s.name} loading="lazy" decoding="async" />
        ) : (
          <b>{s.name}</b>
        )}
      </a>
      <div className="card-foot">
        <a className="card-meta" href={s.url} target="_blank" rel="sponsored noopener">
          <b>{s.name}</b>
          <span>{s.tagline ?? "Sponsor of SPIMI UI"}</span>
        </a>
      </div>
    </article>
  );
}
