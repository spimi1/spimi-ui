import { metas } from "@/registry/index.gen";

// old /c/<slug> links: the pages moved to /components/<slug>
export const dynamicParams = false;

export const metadata = { robots: { index: false, follow: true } };

export function generateStaticParams() {
  return metas.map((m) => ({ slug: m.slug }));
}

export default async function Moved({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const to = `/components/${slug}`;
  return (
    <main className="prose">
      <meta httpEquiv="refresh" content={`0;url=${to}`} />
      <p>
        Moved to <a href={to}>{to}</a>.
      </p>
    </main>
  );
}
