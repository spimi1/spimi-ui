// Build the static site and deploy it to Cloudflare (worker "spimi-ui").
// node scripts/deploy.mjs [--dry-run]
import { execSync } from "node:child_process";
import { copyFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const run = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });

run("node scripts/gen-registry.mjs");
run("node scripts/gen-og.mjs");
run("npx next build", { STATIC_EXPORT: "1" });
// Next's static export writes per-segment prefetch files nested
// (x/__next.A/B/C.txt) but the client requests them flat (x/__next.A.B.C.txt),
// so every <Link> prefetch 404s. Add the flat copies.
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name.startsWith("__next.")) flatten(p, dir);
    else walk(p);
  }
};
const flatten = (seg, parent) => {
  const files = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
  for (const f of files(seg)) copyFileSync(f, join(parent, relative(parent, f).split(sep).join(".")));
};
walk(".next-export");

run(`npx wrangler deploy${process.argv.includes("--dry-run") ? " --dry-run" : ""}`);
