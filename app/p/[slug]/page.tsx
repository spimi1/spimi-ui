import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SoloLive } from "@/components/SoloLive";
import { metas } from "@/registry/index.gen";

export const dynamicParams = false;

// full-screen demo: shareable, but the component page is the one to index
export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const m = metas.find((x) => x.slug === slug);
  return m
    ? { title: `${m.title} (full screen)`, robots: { index: false, follow: true }, alternates: { canonical: `/components/${slug}` } }
    : {};
}

export function generateStaticParams() {
  return metas.map((m) => ({ slug: m.slug }));
}

export default async function Solo({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const m = metas.find((x) => x.slug === slug);
  if (!m) notFound();
  return (
    <div className="solo" data-theme={m.preview?.theme ?? "light"}>
      <Suspense>
        <SoloLive slug={slug} />
      </Suspense>
    </div>
  );
}
