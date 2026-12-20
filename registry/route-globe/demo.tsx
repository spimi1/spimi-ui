"use client";

import { RouteGlobe, type RouteGlobeProps } from "./route-globe";

const DEFAULTS = {
  routeColor: "#e6ff5c",
  dotColor: "#efede6",
  globeColor: "#16191f",
  maxRoutes: 7,
  spin: 0,
  radius: 0.38,
  dots: 36000,
} satisfies RouteGlobeProps;

export default function Demo(props: Partial<RouteGlobeProps>) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#0c0e12" }}>
      <RouteGlobe {...DEFAULTS} {...props} />
    </div>
  );
}
