// Share images: public/og/<slug>.jpg (1200×630) cropped from each component's poster.
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = "public/posters";
const OUT = "public/og";

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.warn("[og] sharp is not installed, share images skipped");
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
let made = 0;
for (const f of readdirSync(SRC).filter((n) => n.endsWith(".webp"))) {
  const src = join(SRC, f);
  const out = join(OUT, f.replace(/\.webp$/, ".jpg"));
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) continue;
  await sharp(src).resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 84, mozjpeg: true }).toFile(out);
  made++;
}
console.log(`[og] ${made} share images written`);
