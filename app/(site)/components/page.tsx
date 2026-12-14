import type { Metadata } from "next";
import { ComponentIndex } from "@/components/ComponentIndex";
import { sortByOrder } from "@/lib/order";
import { JsonLd, SITE, SHARE_IMAGE } from "@/lib/seo";
import { metas } from "@/registry/index.gen";

export const metadata: Metadata = {
  title: "All components",
  description: `${metas.length} free React components: liquid glass, WebGL shaders, 3D galleries, text animations, cursors, loaders and more. Live previews, MIT license, one-file installs.`,
  alternates: { canonical: "/components" },
  openGraph: { url: "/components", images: [SHARE_IMAGE] },
};

export default function ComponentsPage() {
  const items = sortByOrder(metas).map(({ slug, title, description, category, dependencies, preview, tags }) => ({
    slug,
    title,
    description,
    category,
    dependencies,
    preview,
    tags,
  }));
  return (
    <main>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "SPIMI UI components",
          url: `${SITE}/components`,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: items.length,
            itemListElement: items.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.title, url: `${SITE}/components/${m.slug}` })),
          },
        }}
      />
      <ComponentIndex items={items} />
    </main>
  );
}
