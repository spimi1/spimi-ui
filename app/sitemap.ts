import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";
import { sortByOrder } from "@/lib/order";
import { metas } from "@/registry/index.gen";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: SITE, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/components`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    ...sortByOrder(metas).map((m) => ({
      url: `${SITE}/components/${m.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      images: [`${SITE}/og/${m.slug}.jpg`],
    })),
    { url: `${SITE}/docs`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE}/sponsors`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];
}
