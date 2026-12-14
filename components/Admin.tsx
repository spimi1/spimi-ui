"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { CountUp, EASE } from "./motion";
import { useCallback, useEffect, useMemo, useState } from "react";

type Item = { slug: string; title: string; category: string };
type Flags = { new: boolean; featured: boolean; hidden: boolean };
type Counts = Record<string, number>;
type Stats = {
  days: number;
  from: string;
  components: Record<string, { range: Counts; total: Counts }>;
  daily: { day: string; n: number }[];
  mcp: number;
  visitors: { day: string; n: number }[];
  pages: { path: string; n: number }[];
  flags: Record<string, Flags>;
};

const RANGES = [7, 30, 90, 365];
const COLS = [
  { key: "view", label: "Views" },
  { key: "like", label: "Likes" },
  { key: "save", label: "Saves" },
  { key: "copy", label: "Copies" },
  { key: "install", label: "CLI installs" },
  { key: "playground", label: "Customized" },
  { key: "mcp", label: "Via MCP" },
] as const;
type ColKey = (typeof COLS)[number]["key"];

const post = (url: string, data: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

export function Admin({ items }: { items: Item[] }) {
  const [auth, setAuth] = useState<"checking" | "out" | "in">("checking");
  useEffect(() => {
    fetch("/api/admin/me")
      .then((r) => setAuth(r.ok ? "in" : "out"))
      .catch(() => setAuth("out"));
  }, []);

  return (
    <div className="adm">
      <header className="adm-top">
        <Link href="/" className="brand">
          <svg viewBox="0 0 32 32" aria-hidden>
            <rect width="32" height="32" rx="7" fill="var(--odd)" />
            <path d="M23 8H10v8h12v8H9" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="miter" />
          </svg>
          <span>
            SPIMI <b>UI</b>
          </span>
        </Link>
        <span className="adm-tag">Admin</span>
        {auth === "in" && (
          <button
            className="pill pill-light adm-out"
            onClick={async () => {
              await post("/api/admin/logout", {});
              setAuth("out");
            }}
          >
            Log out
          </button>
        )}
      </header>
      {auth === "checking" && <p className="adm-wait">Checking session…</p>}
      {auth === "out" && <Login onIn={() => setAuth("in")} />}
      {auth === "in" && <Dashboard items={items} onOut={() => setAuth("out")} />}
    </div>
  );
}

function Login({ onIn }: { onIn: () => void }) {
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="adm-login"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        try {
          const r = await post("/api/admin/login", { password: pass });
          if (r.ok) onIn();
          else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Error ${r.status}`);
        } catch {
          setErr("Can't reach the server.");
        }
        setBusy(false);
      }}
    >
      <h1>Sign in</h1>
      <input type="password" autoComplete="current-password" placeholder="Password" value={pass} onChange={(e) => setPass(e.target.value)} autoFocus />
      <button className="pill pill-dark pill-lg" disabled={busy || !pass}>
        {busy ? "Checking…" : "Sign in"}
      </button>
      <AnimatePresence>
        {err && (
          <motion.p className="adm-err" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {err}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}

function Dashboard({ items, onOut }: { items: Item[]; onOut: () => void }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Stats | null>(null);
  const [flags, setFlags] = useState<Record<string, Flags>>({});
  const [err, setErr] = useState("");
  const [sort, setSort] = useState<{ key: ColKey | "title"; dir: 1 | -1 }>({ key: "view", dir: -1 });
  const [scope, setScope] = useState<"range" | "total">("range");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/stats?days=${days}`);
    if (r.status === 401) return onOut();
    if (!r.ok) return setErr(`Stats failed: ${r.status} ${await r.text()}`);
    const d = (await r.json()) as Stats;
    setData(d);
    setFlags(d.flags);
  }, [days, onOut]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const toggle = async (slug: string, key: keyof Flags) => {
    const cur = flags[slug] ?? { new: false, featured: false, hidden: false };
    const next = { ...cur, [key]: !cur[key] };
    setFlags((f) => ({ ...f, [slug]: next }));
    const r = await post("/api/admin/flags", { slug, [key]: next[key] });
    if (r.status === 401) return onOut();
    if (!r.ok) {
      setFlags((f) => ({ ...f, [slug]: cur }));
      setErr(`Saving ${slug} failed: ${r.status} ${await r.text()}`);
    }
  };

  const val = useCallback(
    (slug: string, key: ColKey) => {
      const c = data?.components[slug]?.[scope] ?? {};
      return key === "save" ? Math.max(0, (c.save ?? 0) - (c.unsave ?? 0)) : (c[key] ?? 0);
    },
    [data, scope],
  );

  const rows = useMemo(() => {
    const list = items.filter((i) => !q || `${i.title} ${i.slug} ${i.category}`.toLowerCase().includes(q.toLowerCase()));
    return list.sort((a, b) =>
      sort.key === "title" ? a.title.localeCompare(b.title) * sort.dir : (val(a.slug, sort.key) - val(b.slug, sort.key)) * sort.dir,
    );
  }, [items, q, sort, val]);

  const series = useMemo(() => {
    if (!data) return [];
    const v = new Map(data.daily.map((d) => [d.day, d.n]));
    const u = new Map(data.visitors.map((d) => [d.day, d.n]));
    return Array.from({ length: data.days }, (_, i) => {
      const d = new Date(Date.parse(data.from) + i * 864e5).toISOString().slice(0, 10);
      return { day: d, views: v.get(d) ?? 0, visitors: u.get(d) ?? 0 };
    });
  }, [data]);

  const sum = (k: ColKey) => items.reduce((s, i) => s + val(i.slug, k), 0);
  const totalViews = series.reduce((s, d) => s + d.views, 0);
  const totalVisitors = series.reduce((s, d) => s + d.visitors, 0);
  const counts = {
    hidden: items.filter((i) => flags[i.slug]?.hidden).length,
    featured: items.filter((i) => flags[i.slug]?.featured).length,
    new: items.filter((i) => flags[i.slug]?.new).length,
  };

  return (
    <main className="adm-main">
      <div className="adm-bar">
        <h1>Dashboard</h1>
        <div className="seg seg-lg" role="radiogroup" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r} role="radio" aria-checked={days === r} onClick={() => setDays(r)}>
              {days === r && <motion.i layoutId="adm-range" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span>{r === 365 ? "1 year" : `${r} days`}</span>
            </button>
          ))}
        </div>
      </div>

      {err && (
        <p className="adm-err" onClick={() => setErr("")}>
          {err}
        </p>
      )}

      <section className="kpis">
        <Kpi label="Page views" value={totalViews} accent />
        <Kpi label="Visitors (daily unique)" value={totalVisitors} />
        <Kpi label="Component views" value={sum("view")} />
        <Kpi label="Likes" value={sum("like")} />
        <Kpi label="CLI installs" value={sum("install")} />
        <Kpi label="Code copies" value={sum("copy")} />
        <Kpi label="MCP requests" value={data?.mcp ?? 0} />
      </section>

      <motion.section
        className="adm-grid"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.12 }}
      >
        <div className="panel">
          <div className="panel-head">
            <b>Traffic</b>
            <span className="legend">
              <i className="lg-views" /> views <i className="lg-vis" /> visitors
            </span>
          </div>
          <Chart series={series} />
        </div>
        <div className="panel">
          <div className="panel-head">
            <b>Top pages</b>
          </div>
          <ol className="top-pages">
            {(data?.pages ?? []).map((p) => (
              <li key={p.path}>
                <span>{p.path}</span>
                <b>{p.n}</b>
                <i style={{ width: `${(p.n / (data?.pages[0]?.n || 1)) * 100}%` }} />
              </li>
            ))}
            {data && !data.pages.length && <li className="muted">No visits yet.</li>}
          </ol>
        </div>
      </motion.section>

      <section className="panel">
        <div className="panel-head">
          <b>
            Components <span className="muted">{items.length}</span>
          </b>
          <span className="muted adm-counts">
            {counts.featured} popular · {counts.new} new · {counts.hidden} hidden
          </span>
          <input className="adm-search" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg" role="radiogroup" aria-label="Numbers for">
            {(["range", "total"] as const).map((s) => (
              <button key={s} role="radio" aria-checked={scope === s} onClick={() => setScope(s)}>
                {scope === s && <motion.i layoutId="adm-scope" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span>{s === "range" ? "In range" : "All time"}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <Th label="Component" k="title" sort={sort} setSort={setSort} />
                <th>New</th>
                <th>Popular</th>
                <th>Hidden</th>
                {COLS.map((c) => (
                  <Th key={c.key} label={c.label} k={c.key} sort={sort} setSort={setSort} num />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const f = flags[i.slug] ?? { new: false, featured: false, hidden: false };
                return (
                  <tr key={i.slug} data-hidden={f.hidden}>
                    <td>
                      <a href={`/components/${i.slug}`} target="_blank" rel="noreferrer">
                        <b>{i.title}</b>
                      </a>
                      <span className="muted">{i.category}</span>
                    </td>
                    <td>
                      <Toggle on={f.new} tone="warm" label={`New: ${i.title}`} onClick={() => toggle(i.slug, "new")} />
                    </td>
                    <td>
                      <Toggle on={f.featured} tone="odd" label={`Popular: ${i.title}`} onClick={() => toggle(i.slug, "featured")} />
                    </td>
                    <td>
                      <Toggle on={f.hidden} tone="ink" label={`Hidden: ${i.title}`} onClick={() => toggle(i.slug, "hidden")} />
                    </td>
                    {COLS.map((c) => (
                      <td key={c.key} className="num">
                        {val(i.slug, c.key) || <span className="muted">0</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted adm-foot">
        Counts are daily aggregates without cookies or IPs. Saves are what visitors keep on their own device, so this is saves minus
        unsaves. Hidden components are removed from lists and their pages return 404, except for you while signed in.
      </p>
    </main>
  );
}

function Kpi({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <motion.div
      className="kpi"
      data-accent={accent}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      whileHover={{ y: -3 }}
    >
      <span>{label}</span>
      <b>
        <CountUp value={value} duration={0.9} />
      </b>
    </motion.div>
  );
}

function Th({
  label,
  k,
  sort,
  setSort,
  num,
}: {
  label: string;
  k: ColKey | "title";
  sort: { key: ColKey | "title"; dir: 1 | -1 };
  setSort: (s: { key: ColKey | "title"; dir: 1 | -1 }) => void;
  num?: boolean;
}) {
  const on = sort.key === k;
  return (
    <th className={num ? "num" : undefined} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
      <button onClick={() => setSort({ key: k, dir: on ? (sort.dir === 1 ? -1 : 1) : k === "title" ? 1 : -1 })} data-on={on}>
        {label}
        <span aria-hidden>{on ? (sort.dir === 1 ? "↑" : "↓") : ""}</span>
      </button>
    </th>
  );
}

function Toggle({ on, onClick, label, tone }: { on: boolean; onClick: () => void; label: string; tone: "warm" | "odd" | "ink" }) {
  return (
    <button className="switch" data-tone={tone} role="switch" aria-checked={on} aria-label={label} onClick={onClick}>
      <motion.i layout transition={{ type: "spring", stiffness: 500, damping: 32 }} />
    </button>
  );
}

/** Daily views as bars, unique visitors as a line on the same scale. */
function Chart({ series }: { series: { day: string; views: number; visitors: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 200;
  const max = Math.max(4, ...series.map((d) => d.views));
  const bw = W / Math.max(1, series.length);
  const y = (v: number) => H - (v / max) * (H - 14);
  const line = series.map((d, i) => `${i ? "L" : "M"}${(i + 0.5) * bw},${y(d.visitors)}`).join("");
  const h = hover != null ? series[hover] : null;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onPointerLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1="0" x2={W} y1={H * t} y2={H * t} className="chart-grid" />
        ))}
        {series.map((d, i) => (
          <rect
            key={d.day}
            x={i * bw + bw * 0.18}
            width={bw * 0.64}
            y={y(d.views)}
            height={H - y(d.views)}
            rx={Math.min(3, bw * 0.2)}
            className="chart-bar"
            data-on={hover === i}
          />
        ))}
        <path d={line} className="chart-line" vectorEffect="non-scaling-stroke" />
        {series.map((d, i) => (
          <rect key={`h${d.day}`} x={i * bw} width={bw} y={0} height={H} fill="transparent" onPointerEnter={() => setHover(i)} />
        ))}
      </svg>
      <div className="chart-foot">
        <span>{series[0]?.day}</span>
        <span className="chart-read">{h ? `${h.day}: ${h.views} views, ${h.visitors} visitors` : `peak ${max} views/day`}</span>
        <span>{series.at(-1)?.day}</span>
      </div>
    </div>
  );
}
