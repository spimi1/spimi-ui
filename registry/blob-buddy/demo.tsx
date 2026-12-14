"use client";

import { BlobBuddy, type BlobBuddyProps } from "./blob-buddy";

const DEFAULTS = {
  color: "#f4f4f5",
  eyeColor: "#070708",
  roughness: 0.22,
  metalness: 0,
  size: 0.56,
  eyes: true,
} satisfies BlobBuddyProps;

export default function Demo(props: Partial<BlobBuddyProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#d9d9d9" }}>
      <BlobBuddy {...DEFAULTS} {...props} />
    </div>
  );
}
