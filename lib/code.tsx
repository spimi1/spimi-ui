import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { codeToHtml } from "shiki";
import { CodeBlock } from "@/components/CodeBlock";

const REG = join(process.cwd(), "registry");

/** The files a component ships with: main file first, then helpers. */
export function sourceFiles(slug: string) {
  return readdirSync(join(REG, slug))
    .filter((f) => !["demo.tsx", "meta.ts"].includes(f) && /\.(tsx?|css|glsl)$/.test(f))
    .sort((a, b) => (a === `${slug}.tsx` ? -1 : b === `${slug}.tsx` ? 1 : a.localeCompare(b)))
    .map((name) => ({ name, code: readFileSync(join(REG, slug, name), "utf8") }));
}

const LANG: Record<string, string> = { tsx: "tsx", ts: "ts", css: "css", glsl: "glsl", sh: "bash" };

export async function Code({ code, lang = "tsx", title, collapsible }: { code: string; lang?: string; title?: string; collapsible?: boolean }) {
  const html = await codeToHtml(code.trimEnd(), { lang: LANG[lang] ?? lang, theme: "github-dark-default" });
  return <CodeBlock html={html} raw={code.trimEnd()} title={title} collapsible={collapsible} />;
}
