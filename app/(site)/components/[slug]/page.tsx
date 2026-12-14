import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { Reveal } from "@/components/motion";
import { Playground } from "@/components/Playground";
import { Reactions } from "@/components/Reactions";
import { Tabs } from "@/components/Tabs";
import { Code, sourceFiles } from "@/lib/code";
import { sortByOrder } from "@/lib/order";
import { componentJsonLd, componentTitle, JsonLd, SITE } from "@/lib/seo";
import { metas as all } from "@/registry/index.gen";

const metas = sortByOrder(all);


export const dynamicParams = false;

export function generateStaticParams() {
  return metas.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/components/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const m = metas.find((x) => x.slug === slug);
  if (!m) return {};
  const title = componentTitle(m);
  const url = `/components/${slug}`;
  const image = { url: `/og/${slug}.jpg`, width: 1200, height: 630, alt: `${m.title} preview` };
  return {
    title,
    description: m.description,
    alternates: { canonical: url, types: { "text/markdown": `${url}.md` } },
    openGraph: { type: "article", title, description: m.description, url, images: [image] },
    twitter: { card: "summary_large_image", title, description: m.description, images: [image.url] },
  };
}

export default async function ComponentPage({
  params,
}: PageProps<"/components/[slug]">) {
  const { slug } = await params;
  const i = metas.findIndex((x) => x.slug === slug);
  if (i < 0) notFound();
  const m = metas[i];
  const prev = metas[(i - 1 + metas.length) % metas.length];
  const next = metas[(i + 1) % metas.length];
  const files = sourceFiles(slug);
  const deps = m.dependencies.length
    ? `npm i ${m.dependencies.join(" ")}`
    : null;
  const importLine = `import { ${pascal(slug)} } from "@/components/spimi/${slug}/${slug}";`;

  return (
    <main className="cp">
      <JsonLd data={componentJsonLd(m)} />
      <Playground
        slug={slug}
        name={pascal(slug)}
        controls={m.controls ?? []}
        theme={m.preview?.theme}
        head={
          <>
            <BackButton />
            <h1>{m.title}</h1>
            <Reactions slug={slug} title={m.title} size="lg" />
          </>
        }
      />

      <div className="doc">
      <Reveal className="section">
        <h2>Install</h2>
        <Tabs
          tabs={[
            {
              label: "CLI",
              content: (
                <Code
                  lang="sh"
                  title="terminal"
                  code={`npx shadcn@latest add ${SITE}/r/${slug}.json`}
                />
              ),
            },
            {
              label: "Manual",
              content: (
                <>
                  {deps ? (
                    <Code lang="sh" title="1. dependencies" code={deps} />
                  ) : (
                    <p style={{ margin: 0 }}>No dependencies besides React.</p>
                  )}
                  {files.map((f) => (
                    <Code
                      key={f.name}
                      title={`components/spimi/${slug}/${f.name}`}
                      code={f.code}
                      collapsible
                    />
                  ))}
                </>
              ),
            },
          ]}
        />
      </Reveal>

      <Reveal className="section">
        <h2>Usage</h2>
        <Code title="example.tsx" code={`${importLine}\n\n${m.usage}`} />
      </Reveal>

      {m.props.length > 0 && (
        <Reveal className="section">
          <h2>Props</h2>
          <div className="props-wrap">
            <table className="props">
              <thead>
                <tr>
                  <th>Prop</th>
                  <th>Type</th>
                  <th>Default</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {m.props.map((p) => (
                  <tr key={p.name}>
                    <td>
                      <code>{p.name}</code>
                    </td>
                    <td>
                      <code>{p.type}</code>
                    </td>
                    <td>
                      <code>{p.default ?? "—"}</code>
                    </td>
                    <td>{p.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      )}

      {(m.origin || m.credit) && (
        <Reveal className="note">
          {m.origin && (
            <span>
              <b>Origin.</b> {m.origin}
            </span>
          )}
          {m.credit && (
            <span>
              <b>Credit.</b> {m.credit}
            </span>
          )}
        </Reveal>
      )}

      <Reveal>
        <nav className="pager" aria-label="More components">
          <Link href={`/components/${prev.slug}`}>
            <small>← Previous</small>
            <b>{prev.title}</b>
          </Link>
          <Link href={`/components/${next.slug}`}>
            <small>Next →</small>
            <b>{next.title}</b>
          </Link>
        </nav>
      </Reveal>
      </div>
    </main>
  );
}

function pascal(s: string) {
  return s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
}
