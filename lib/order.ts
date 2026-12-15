// Order of the /components list and prev/next links (the landing grid sorts by likes).
// Components not listed here go last, alphabetically.
export const ORDER = [
  "glass-drum",
  "flex-type",
  "submerged",
  "sphere-gallery",
  "ring-gallery",
  "helix-gallery",
  "wall-gallery",
  "glass-type",
  "liquid-orb",
  "glass-canvas",
  "caustic-pool",
  "turing-bloom",
  "katana-slash",
  "depth-tunnel",
  "signal-type",
  "agent-face",
  "scatter-type",
  "grass-field",
  "liquid-tank-slider",
  "island-dock",
  "fur-plush",
  
  "edge-lens",
  "blob-buddy",
  "torn-title",
  "horizon-chart",
  "block-drag",
  "ink-path",
  "hairline-word",
  "marquee-preloader",
  "merge-preloader",
  "iris-preloader",
  "portal-preloader",
  "dither-preloader",
  "depth-field",
  "xray-lens",
  "metal-flow",
  "contour-field",
  "halftone-drift",
  "sticker-statement",
  "smash-counter",
  "unfold-card",
  "formation-scroll",
  "odometer",
  "step-wheel",
  "emerge",
  "swap-text",
  "wave-flood",
  "seamless-loop",
];

export function sortByOrder<T extends { slug: string }>(items: T[]) {
  const rank = (s: string) => {
    const i = ORDER.indexOf(s);
    return i < 0 ? ORDER.length : i;
  };
  return [...items].sort((a, b) => rank(a.slug) - rank(b.slug) || a.slug.localeCompare(b.slug));
}
