// ui.spimi.me worker. Static pages are served from assets; this only runs for
// /api/*, /r/* (CLI installs), /components/* and /p/* (so hidden components 404).
import { neon } from "@neondatabase/serverless";
import { CATALOG } from "./catalog.gen";
import { REPO } from "../lib/repo";
import { mcp } from "./mcp";
import { SLUGS } from "./slugs.gen";

type Env = {
  ASSETS: Fetcher;
  DATABASE_URL: string;
  ADMIN_PASSWORD: string;
  SECRET_KEY: string;
};

type Flags = { new: boolean; featured: boolean; hidden: boolean };

const COOKIE = "spimi_admin";
const SESSION_S = 60 * 60 * 24 * 7;
const KINDS = new Set(["view", "copy", "save", "unsave", "playground"]);
const PATH_RE = /^\/[a-z0-9\-/]{0,119}$/;

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...init.headers },
  });

type Sql = ReturnType<typeof neon>;
let pool: { url: string; sql: Sql } | null = null;
const db = (env: Env) => {
  if (pool?.url !== env.DATABASE_URL) pool = { url: env.DATABASE_URL, sql: neon(env.DATABASE_URL) };
  return pool.sql;
};
const rows = <T>(r: unknown) => r as T[];

const day = (offset = 0) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

const enc = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string) {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    keys.set(secret, k);
  }
  return k;
}
async function hmac(secret: string, msg: string) {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** constant-time string compare (via HMAC of both sides, so lengths don't leak) */
async function safeEqual(secret: string, a: string, b: string) {
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const ip = (req: Request) => req.headers.get("cf-connecting-ip") ?? "0.0.0.0";

async function body(req: Request, max = 2048): Promise<Record<string, unknown> | null> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max) return null;
  const text = await req.text();
  if (text.length > max) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** POSTs must come from our own pages (CSRF guard on top of SameSite=Strict) */
function sameOrigin(req: Request) {
  const o = req.headers.get("origin");
  return !!o && o === new URL(req.url).origin;
}

function cookie(req: Request, name: string) {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

async function isAdmin(req: Request, env: Env) {
  const c = cookie(req, COOKIE);
  if (!c || !env.SECRET_KEY) return false;
  const [exp, sig] = c.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(env.SECRET_KEY, sig, await hmac(env.SECRET_KEY, `admin:${exp}`));
}

// flags are cached per isolate for a few seconds

let flagCache: { at: number; flags: Record<string, Flags> } | null = null;

async function getFlags(env: Env) {
  if (flagCache && Date.now() - flagCache.at < 15_000) return flagCache.flags;
  const results = rows<{ slug: string; is_new: boolean; featured: boolean; hidden: boolean }>(
    await db(env)`SELECT slug, is_new, featured, hidden FROM flags`,
  );
  const flags: Record<string, Flags> = {};
  for (const r of results) flags[r.slug] = { new: !!r.is_new, featured: !!r.featured, hidden: !!r.hidden };
  flagCache = { at: Date.now(), flags };
  return flags;
}

async function bump(env: Env, slug: string, kind: string, d = day()) {
  await db(env)`INSERT INTO stats (day, slug, kind, n) VALUES (${d}, ${slug}, ${kind}, 1)
    ON CONFLICT (day, slug, kind) DO UPDATE SET n = stats.n + 1`;
}

async function notFound(req: Request, env: Env) {
  const page = await env.ASSETS.fetch(new URL("/404.html", req.url));
  return new Response(page.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
}

// GitHub star count, cached at the edge for an hour (unauthenticated API allows 60 calls an hour per IP)
async function stars(ctx: ExecutionContext) {
  const cache = caches.default;
  const key = new Request("https://ui.spimi.me/__stars");
  const hit = await cache.match(key);
  if (hit) return hit;
  let n: number | null = null;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}`, {
      headers: { "user-agent": "spimi-ui", accept: "application/vnd.github+json" },
    });
    if (r.ok) n = ((await r.json()) as { stargazers_count?: number }).stargazers_count ?? null;
  } catch {}
  const res = json({ stars: n }, { headers: { "cache-control": `public, max-age=${n === null ? 60 : 3600}` } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// a component's launch time is the first time a deployed worker sees its slug
let registered = "";
async function register(env: Env) {
  const key = [...SLUGS].join(",");
  if (registered === key) return;
  await db(env)`INSERT INTO components (slug) SELECT unnest(${[...SLUGS]}::text[]) ON CONFLICT (slug) DO NOTHING`;
  registered = key;
}

async function state(env: Env) {
  await register(env);
  const sql = db(env);
  const [flags, likes, comps] = await Promise.all([
    getFlags(env),
    sql`SELECT slug, n FROM like_counts`,
    sql`SELECT slug, (extract(epoch FROM added_at) * 1000)::bigint AS at FROM components`,
  ]);
  const counts: Record<string, number> = {};
  for (const r of rows<{ slug: string; n: number }>(likes)) if (SLUGS.has(r.slug)) counts[r.slug] = Number(r.n);
  const added: Record<string, number> = {};
  for (const r of rows<{ slug: string; at: string }>(comps)) if (SLUGS.has(r.slug)) added[r.slug] = Number(r.at);
  return json({ flags, likes: counts, added }, { headers: { "cache-control": "public, max-age=15" } });
}

const SESSION_GAP = "30 minutes";
const RETURNING_FALLBACK_MS = 7 * 864e5;

/** When this browser's previous visit ended. A visit is a run of requests without a 30 min gap. */
async function previousVisit(env: Env, voter: string, fresh: boolean) {
  // a browser that already had our cookie but no visit row yet counts as last seen a week ago
  const fallback = fresh ? null : new Date(Date.now() - RETURNING_FALLBACK_MS).toISOString();
  const [r] = rows<{ prev: string | null }>(
    await db(env)`INSERT INTO seen (visitor, last_seen, prev_seen) VALUES (${voter}, now(), ${fallback})
      ON CONFLICT (visitor) DO UPDATE SET
        prev_seen = CASE WHEN seen.last_seen < now() - ${SESSION_GAP}::interval THEN seen.last_seen ELSE seen.prev_seen END,
        last_seen = now()
      RETURNING (extract(epoch FROM prev_seen) * 1000)::bigint AS prev`,
  );
  return r?.prev ? Number(r.prev) : null;
}

// Anonymous per-browser voter id (random, HttpOnly). The IP hash only caps likes per network.
const VOTER_COOKIE = "spimi_v";
const VOTER_MAX_AGE = 60 * 60 * 24 * 400;
const LIKES_PER_IP = 3;

async function voterOf(req: Request, env: Env) {
  let id = cookie(req, VOTER_COOKIE);
  let fresh = false;
  if (!id || !/^[a-f0-9]{32}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    id = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    fresh = true;
  }
  return {
    voter: await hmac(env.SECRET_KEY, `vid:${id}`),
    ipHash: await hmac(env.SECRET_KEY, `voter:${ip(req)}`),
    fresh,
    setCookie: fresh ? `${VOTER_COOKIE}=${id}; Path=/; Max-Age=${VOTER_MAX_AGE}; HttpOnly; Secure; SameSite=Lax` : null,
  };
}

const withCookie = (c: string | null): HeadersInit => (c ? { "set-cookie": c } : {});

async function me(req: Request, env: Env) {
  const v = await voterOf(req, env);
  const [liked, since, admin] = await Promise.all([
    db(env)`SELECT slug FROM likes WHERE voter = ${v.voter}`,
    previousVisit(env, v.voter, v.fresh),
    isAdmin(req, env),
  ]);
  return json(
    { liked: rows<{ slug: string }>(liked).map((r) => r.slug), admin, since },
    { headers: { "cache-control": "private, no-store", ...withCookie(v.setCookie) } },
  );
}

async function like(req: Request, env: Env) {
  const b = await body(req);
  const slug = typeof b?.slug === "string" ? b.slug : "";
  if (!SLUGS.has(slug) || typeof b?.on !== "boolean") return json({ error: "bad request" }, { status: 400 });
  const v = await voterOf(req, env);
  const sql = db(env);
  let liked = b.on;
  if (b.on) {
    const mine = await sql`SELECT 1 FROM likes WHERE slug = ${slug} AND voter = ${v.voter}`;
    if (!rows(mine).length) {
      // a legacy like from this network (voter = IP hash) is adopted instead of counted twice
      const adopted = await sql`UPDATE likes SET voter = ${v.voter} WHERE slug = ${slug} AND voter = ${v.ipHash} RETURNING 1`;
      if (!rows(adopted).length) {
        const [n] = rows<{ n: number }>(await sql`SELECT count(*)::int AS n FROM likes WHERE slug = ${slug} AND ip = ${v.ipHash}`);
        if ((n?.n ?? 0) >= LIKES_PER_IP) liked = false;
        else
          await sql`INSERT INTO likes (slug, voter, ip, created_at) VALUES (${slug}, ${v.voter}, ${v.ipHash}, ${Date.now()})
            ON CONFLICT DO NOTHING`;
      }
    }
  } else {
    await sql`DELETE FROM likes WHERE slug = ${slug} AND voter = ${v.voter}`;
  }
  await register(env);
  const [row] = rows<{ n: number }>(await sql`SELECT n FROM like_counts WHERE slug = ${slug}`);
  return json({ slug, liked, count: Number(row?.n ?? 0) }, { headers: withCookie(v.setCookie) });
}

async function track(req: Request, env: Env, ctx: ExecutionContext) {
  const b = await body(req, 512);
  const kind = typeof b?.kind === "string" ? b.kind : "";
  if (!KINDS.has(kind)) return new Response(null, { status: 204 });
  const d = day();
  const jobs: Promise<unknown>[] = [];

  if (kind === "view") {
    const path = typeof b?.path === "string" ? b.path : "";
    if (!PATH_RE.test(path)) return new Response(null, { status: 204 });
    const visitor = await hmac(env.SECRET_KEY, `visitor:${ip(req)}:${req.headers.get("user-agent") ?? ""}:${d}`);
    const sql = db(env);
    jobs.push(
      bump(env, "", "view", d),
      sql`INSERT INTO pages (day, path, n) VALUES (${d}, ${path}, 1) ON CONFLICT (day, path) DO UPDATE SET n = pages.n + 1`,
      sql`INSERT INTO visitors (day, visitor) VALUES (${d}, ${visitor.slice(0, 32)}) ON CONFLICT DO NOTHING`,
    );
    const m = /^\/components\/([a-z0-9-]+)$/.exec(path);
    if (m && SLUGS.has(m[1])) jobs.push(bump(env, m[1], "view", d));
    // keep the visitor tables small
    if (Math.random() < 0.01)
      jobs.push(sql`DELETE FROM visitors WHERE day < ${day(120)}`, sql`DELETE FROM seen WHERE last_seen < now() - interval '400 days'`);
  } else {
    const slug = typeof b?.slug === "string" ? b.slug : "";
    if (!SLUGS.has(slug)) return new Response(null, { status: 204 });
    jobs.push(bump(env, slug, kind, d));
  }
  ctx.waitUntil(Promise.all(jobs));
  return new Response(null, { status: 204 });
}

async function login(req: Request, env: Env) {
  if (!env.ADMIN_PASSWORD || !env.SECRET_KEY) return json({ error: "admin is not configured" }, { status: 503 });
  const who = (await hmac(env.SECRET_KEY, `login:${ip(req)}`)).slice(0, 32);
  const since = Date.now() - 15 * 60_000;
  const sql = db(env);
  const [tries] = rows<{ n: number }>(await sql`SELECT count(*)::int AS n FROM login_attempts WHERE ip = ${who} AND at > ${since}`);
  if ((tries?.n ?? 0) >= 8) return json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const b = await body(req, 512);
  const pass = typeof b?.password === "string" ? b.password.slice(0, 200) : "";
  if (!pass || !(await safeEqual(env.SECRET_KEY, pass, env.ADMIN_PASSWORD))) {
    await sql.transaction([
      sql`INSERT INTO login_attempts (ip, at) VALUES (${who}, ${Date.now()})`,
      sql`DELETE FROM login_attempts WHERE at < ${Date.now() - 864e5}`,
    ]);
    return json({ error: "Wrong password." }, { status: 401 });
  }
  const exp = Math.floor(Date.now() / 1000) + SESSION_S;
  const sig = await hmac(env.SECRET_KEY, `admin:${exp}`);
  return json(
    { ok: true },
    { headers: { "set-cookie": `${COOKIE}=${exp}.${sig}; Path=/; Max-Age=${SESSION_S}; HttpOnly; Secure; SameSite=Strict` } },
  );
}

const logout = () =>
  json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` } });

async function stats(req: Request, env: Env) {
  const days = Math.min(365, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30));
  const from = day(days - 1);
  const sql = db(env);
  const q = async <T>(text: string, ...args: unknown[]) => rows<T>(await sql.query(text, args));

  const [range, total, likes, likesRange, daily, visitors, pages, flags, mcpRows] = await Promise.all([
    q<{ slug: string; kind: string; n: number }>("SELECT slug, kind, SUM(n)::int AS n FROM stats WHERE day >= $1 AND slug != '' GROUP BY slug, kind", from),
    q<{ slug: string; kind: string; n: number }>("SELECT slug, kind, SUM(n)::int AS n FROM stats WHERE slug != '' GROUP BY slug, kind"),
    q<{ slug: string; n: number }>("SELECT slug, COUNT(*)::int AS n FROM likes GROUP BY slug"),
    q<{ slug: string; n: number }>("SELECT slug, COUNT(*)::int AS n FROM likes WHERE created_at >= $1 GROUP BY slug", Date.parse(from)),
    q<{ day: string; n: number }>("SELECT day, SUM(n)::int AS n FROM stats WHERE slug = '' AND kind = 'view' AND day >= $1 GROUP BY day ORDER BY day", from),
    q<{ day: string; n: number }>("SELECT day, COUNT(*)::int AS n FROM visitors WHERE day >= $1 GROUP BY day ORDER BY day", from),
    q<{ path: string; n: number }>("SELECT path, SUM(n)::int AS n FROM pages WHERE day >= $1 GROUP BY path ORDER BY n DESC LIMIT 15", from),
    getFlags(env),
    q<{ n: number }>("SELECT COALESCE(SUM(n), 0)::int AS n FROM stats WHERE slug = '' AND kind = 'mcp' AND day >= $1", from),
  ]);

  type Row = Record<string, number>;
  const per: Record<string, { range: Row; total: Row }> = {};
  const slot = (s: string) => (per[s] ??= { range: {}, total: {} });
  for (const r of range) slot(r.slug).range[r.kind] = r.n;
  for (const r of total) slot(r.slug).total[r.kind] = r.n;
  for (const r of likes) slot(r.slug).total.like = r.n;
  for (const r of likesRange) slot(r.slug).range.like = r.n;

  return json({ days, from, components: per, daily, visitors, pages, flags, mcp: mcpRows[0]?.n ?? 0 });
}

async function setFlags(req: Request, env: Env) {
  const b = await body(req);
  const slug = typeof b?.slug === "string" ? b.slug : "";
  if (!SLUGS.has(slug)) return json({ error: "unknown component" }, { status: 400 });
  const cur = (await getFlags(env))[slug] ?? { new: false, featured: false, hidden: false };
  const next: Flags = {
    new: typeof b?.new === "boolean" ? b.new : cur.new,
    featured: typeof b?.featured === "boolean" ? b.featured : cur.featured,
    hidden: typeof b?.hidden === "boolean" ? b.hidden : cur.hidden,
  };
  await db(env)`INSERT INTO flags (slug, is_new, featured, hidden, updated_at)
    VALUES (${slug}, ${next.new}, ${next.featured}, ${next.hidden}, ${Date.now()})
    ON CONFLICT (slug) DO UPDATE SET is_new = EXCLUDED.is_new, featured = EXCLUDED.featured, hidden = EXCLUDED.hidden, updated_at = EXCLUDED.updated_at`;
  flagCache = null;
  return json({ slug, ...next });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;
    const method = req.method;

    try {
      // public read-only MCP server for coding agents
      if (p === "/mcp" || p === "/mcp/") {
        const flags = await getFlags(env);
        if (method === "POST") ctx.waitUntil(bump(env, "", "mcp"));
        return mcp(req, {
          catalog: CATALOG,
          hidden: (slug) => !!flags[slug]?.hidden,
          registryItem: async (slug) => {
            const r = await env.ASSETS.fetch(new URL(`/r/${slug}.json`, req.url));
            return r.ok ? r.json() : null;
          },
          count: (slug) => ctx.waitUntil(bump(env, slug, "mcp")),
        });
      }

      if (p.startsWith("/api/")) {
        if (method === "POST" && !sameOrigin(req)) return json({ error: "forbidden" }, { status: 403 });

        if (p === "/api/state" && method === "GET") return state(env);
        if (p === "/api/stars" && method === "GET") return stars(ctx);
        if (p === "/api/me" && method === "GET") return me(req, env);
        if (p === "/api/like" && method === "POST") return like(req, env);
        if (p === "/api/track" && method === "POST") return track(req, env, ctx);
        if (p === "/api/admin/login" && method === "POST") return login(req, env);
        if (p === "/api/admin/logout" && method === "POST") return logout();

        if (p.startsWith("/api/admin/")) {
          // every admin route below checks the signed session cookie here, in code
          if (!(await isAdmin(req, env))) return json({ error: "unauthorized" }, { status: 401 });
          if (p === "/api/admin/me" && method === "GET") return json({ ok: true });
          if (p === "/api/admin/stats" && method === "GET") return stats(req, env);
          if (p === "/api/admin/flags" && method === "POST") return setFlags(req, env);
        }
        return json({ error: "not found" }, { status: 404 });
      }

      // /components/<slug>.md: the component page as markdown, for AI assistants
      const md = /^\/components\/([a-z0-9-]+)\.md$/.exec(p);
      if (md && method === "GET") {
        if (!SLUGS.has(md[1]) || (await getFlags(env))[md[1]]?.hidden) return notFound(req, env);
        const r = await env.ASSETS.fetch(new URL(`/md/${md[1]}.md`, req.url));
        return new Response(r.body, {
          status: r.status,
          headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" },
        });
      }

      // /components/<slug>, /p/<slug>, /r/<slug>.json: hidden components are gone for everyone but the admin
      const m = /^\/(?:components|p)\/([a-z0-9-]+)\/?$/.exec(p) ?? /^\/r\/([a-z0-9-]+)\.json$/.exec(p);
      if (m && SLUGS.has(m[1])) {
        const hidden = (await getFlags(env))[m[1]]?.hidden;
        if (hidden && !(await isAdmin(req, env))) return notFound(req, env);
        if (p.startsWith("/r/") && method === "GET") ctx.waitUntil(bump(env, m[1], "install"));
      }
    } catch (e) {
      // the database must never take the static site down with it
      console.error("worker error", p, e instanceof Error ? e.message : e);
      if (p.startsWith("/api/")) return json({ error: "server error" }, { status: 500 });
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
