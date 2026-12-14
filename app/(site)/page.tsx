import type { Metadata } from "next";
import { Gallery } from "@/components/Gallery";
import { Hero } from "@/components/Hero";
import { sortByOrder } from "@/lib/order";
import { JsonLd, SITE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { metas } from "@/registry/index.gen";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const SITE_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE,
  description: SITE_DESCRIPTION,
  author: { "@type": "Person", name: "Spimi", url: "https://spimi.me" },
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE}/components?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};

export default function Home() {
  const items = sortByOrder(metas).map(({ slug, title, category, dependencies, preview }) => ({
    slug,
    title,
    category,
    dependencies,
    preview,
  }));

  return (
    <main>
      <JsonLd data={SITE_LD} />
      <Hero count={metas.length} />
      <Gallery items={items} />
    </main>
  );
}
