// Remote MCP server at https://ui.spimi.me/mcp (Streamable HTTP, JSON responses, stateless).
// Read-only: lets coding agents search the library and pull a component's source.

export type CatalogItem = {
  slug: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  dependencies: string[];
  props: { name: string; type: string; default?: string; description: string }[];
  usage: string;
  controls: unknown[];
  credit?: string;
};

type Ctx = {
  catalog: CatalogItem[];
  hidden: (slug: string) => boolean;
  /** registry item JSON for a slug (the same file `npx shadcn add` downloads) */
  registryItem: (slug: string) => Promise<{ files?: { path: string; target?: string; content?: string }[] } | null>;
  count: (slug: string) => void;
};

const SITE = "https://ui.spimi.me";
const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER = { name: "spimi-ui", title: "SPIMI UI", version: "1.0.0" };

const INSTRUCTIONS =
  "SPIMI UI is a free (MIT) library of hand-made React client components: shaders, liquids, physics and odd interactions. " +
  "Use search_components to find one by what it should do, then get_component for its props, usage and full source. " +
  "Install with the shadcn command it returns, or write the returned files into the project. " +
  "Components use inline styles (no Tailwind needed) and only depend on react, motion and/or three.";

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

const pascal = (s: string) => s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());

function tools(categories: string[]) {
  return [
    {
      name: "search_components",
      title: "Search components",
      description:
        "Find SPIMI UI React components by what they do (e.g. 'liquid button', 'scroll text reveal', 'webgl background'). " +
        "Returns slug, title, category, one-line description and dependencies. Empty query lists everything.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Words describing the effect or use case. Optional.", maxLength: 200 },
          category: { type: "string", enum: categories, description: "Only this category. Optional." },
          limit: { type: "integer", minimum: 1, maximum: 50, default: 12 },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "get_component",
      title: "Get component",
      description:
        "Everything needed to use one component: install command, dependencies, import line, usage example, props table and the full source files with their target paths.",
      inputSchema: {
        type: "object",
        properties: {
          slug: { type: "string", description: "Component slug from search_components, e.g. 'liquid-orb'.", pattern: "^[a-z0-9-]{1,60}$" },
          source: { type: "boolean", default: true, description: "Include the source files. Set false for just the API." },
        },
        required: ["slug"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
  ];
}

function score(c: CatalogItem, words: string[]) {
  if (!words.length) return 1;
  const title = c.title.toLowerCase();
  const hay = [c.slug, c.description, c.category, ...c.tags, ...c.dependencies, ...c.props.map((p) => p.name)].join(" ").toLowerCase();
  let s = 0;
  for (const w of words) {
    if (title.includes(w)) s += 3;
    else if (hay.includes(w)) s += 1;
    else if (w.length > 4 && hay.includes(w.slice(0, -1))) s += 0.5; // crude plural/stem match
  }
  return s;
}

async function callTool(name: string, args: Record<string, unknown>, ctx: Ctx) {
  const visible = ctx.catalog.filter((c) => !ctx.hidden(c.slug));

  if (name === "search_components") {
    const query = typeof args.query === "string" ? args.query.slice(0, 200) : "";
    const category = typeof args.category === "string" ? args.category : "";
    const limit = Math.min(50, Math.max(1, Number(args.limit) || 12));
    const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
    const hits = visible
      .filter((c) => !category || c.category === category)
      .map((c) => ({ c, s: score(c, words) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map(({ c }) => c);

    const list = hits.map((c) => ({
      slug: c.slug,
      title: c.title,
      category: c.category,
      description: c.description,
      dependencies: c.dependencies,
      url: `${SITE}/components/${c.slug}`,
    }));
    const text = list.length
      ? list.map((c) => `- ${c.slug} — ${c.title} (${c.category}; deps: ${c.dependencies.join(", ") || "none"}): ${c.description}`).join("\n") +
        "\n\nCall get_component with a slug for the source."
      : `No component matches "${query}"${category ? ` in ${category}` : ""}. Try fewer or broader words, or an empty query to list all.`;
    return { content: [{ type: "text", text }], structuredContent: { results: list } };
  }

  if (name === "get_component") {
    const slug = typeof args.slug === "string" ? args.slug : "";
    const c = visible.find((x) => x.slug === slug);
    if (!c) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown component "${slug.slice(0, 60)}". Use search_components to list valid slugs.` }],
      };
    }
    ctx.count(slug);
    const withSource = args.source !== false;
    const item = withSource ? await ctx.registryItem(slug) : null;
    const files = (item?.files ?? []).map((f) => ({ path: f.target ?? f.path, content: f.content ?? "" }));
    const name = pascal(slug);
    const install = `npx shadcn@latest add ${SITE}/r/${slug}.json`;
    const importLine = `import { ${name} } from "@/components/spimi/${slug}/${slug}";`;

    const parts = [
      `# ${c.title}`,
      c.description,
      `Category: ${c.category}. Docs and live demo: ${SITE}/components/${slug}`,
      `## Install\n\`\`\`sh\n${install}\n\`\`\`\n${c.dependencies.length ? `Dependencies: \`npm i ${c.dependencies.join(" ")}\`` : "No dependencies besides React."} It is a client component ("use client").`,
      `## Usage\n\`\`\`tsx\n${importLine}\n\n${c.usage}\n\`\`\``,
      c.props.length
        ? `## Props\n| prop | type | default | description |\n|---|---|---|---|\n${c.props
            .map((p) => `| ${p.name} | \`${p.type.replace(/\|/g, "\\|")}\` | ${p.default ?? "—"} | ${p.description} |`)
            .join("\n")}`
        : "",
      ...files.map((f) => `## ${f.path}\n\`\`\`tsx\n${f.content}\n\`\`\``),
      c.credit ? `Credit: ${c.credit}` : "",
      "License: MIT.",
    ].filter(Boolean);

    return {
      content: [{ type: "text", text: parts.join("\n\n") }],
      structuredContent: {
        slug,
        title: c.title,
        description: c.description,
        category: c.category,
        install,
        dependencies: c.dependencies,
        importLine,
        usage: c.usage,
        props: c.props,
        files,
        url: `${SITE}/components/${slug}`,
      },
    };
  }

  return null;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, mcp-protocol-version, mcp-session-id, authorization",
  "access-control-expose-headers": "mcp-session-id",
};

const reply = (body: unknown, status = 200) =>
  new Response(body == null ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" },
  });

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(msg: Rpc, ctx: Ctx) {
  const id = msg.id;
  const isNote = id === undefined;
  switch (msg.method) {
    case "initialize": {
      const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
      return ok(id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list": {
      const cats = [...new Set(ctx.catalog.map((c) => c.category))];
      return ok(id, { tools: tools(cats) });
    }
    case "tools/call": {
      const name = typeof msg.params?.name === "string" ? msg.params.name : "";
      const args = (msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {}) as Record<string, unknown>;
      const res = await callTool(name, args, ctx);
      return res ? ok(id, res) : fail(id, -32602, `Unknown tool: ${name}`);
    }
    default:
      if (isNote) return null; // notifications/initialized, cancelled, ...
      return fail(id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function mcp(req: Request, ctx: Ctx): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method === "GET") {
    // no server-initiated stream; plain browsers get a pointer to the docs
    const wantsHtml = (req.headers.get("accept") ?? "").includes("text/html");
    if (wantsHtml) return Response.redirect(`${SITE}/docs#mcp`, 302);
    return new Response("Method Not Allowed", { status: 405, headers: { ...CORS, allow: "POST, OPTIONS" } });
  }
  if (req.method === "DELETE") return new Response(null, { status: 405, headers: CORS });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: CORS });

  const text = await req.text();
  if (text.length > 64_000) return reply(fail(null, -32600, "Request too large"), 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(fail(null, -32700, "Parse error"), 400);
  }

  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as Rpc[];
  if (!msgs.length || msgs.length > 20) return reply(fail(null, -32600, "Invalid request"), 400);

  const out = [];
  for (const m of msgs) {
    if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") {
      out.push(fail(null, -32600, "Invalid request"));
      continue;
    }
    try {
      const r = await handle(m, ctx);
      if (r) out.push(r);
    } catch (e) {
      out.push(fail(m.id, -32603, e instanceof Error ? e.message : "Internal error"));
    }
  }
  if (!out.length) return reply(null, 202);
  return reply(batch ? out : out[0]);
}
