import type { Meta } from "@/lib/types";

export const meta: Meta = {
  slug: "route-globe",
  title: "Route Globe",
  description:
    "A dotted Earth where planes fly great-circle routes into your hubs; on start every land dot shoots out of the centre and springs onto its spot.",
  category: "3D",
  tags: ["globe", "map", "canvas", "spring", "zero deps"],
  dependencies: [],
  props: [
    { name: "hubs", type: "[lat, lon][]", default: "5 world hubs", description: "Where routes land. The first gets a slow pulse ring." },
    { name: "origins", type: "[lat, lon][]", default: "30 world cities", description: "Where routes take off; each flight picks one at random." },
    { name: "center", type: "[lat, lon]", default: "[24, -30]", description: "The point the globe rests facing." },
    { name: "spin", type: "number", default: "0", description: "Degrees per second the view turns east; 0 keeps a slow sway around center." },
    { name: "dots", type: "number", default: "36000", description: "Points on the whole sphere before the land mask; about 30% are land." },
    { name: "maxRoutes", type: "number", default: "7", description: "Most routes in the air at once." },
    { name: "radius", type: "number", default: "0.44", description: "Globe radius as a share of the box's shorter side." },
    { name: "dotColor", type: "string", default: '"#efede6"', description: "Land dot colour (hex)." },
    { name: "routeColor", type: "string", default: '"#e6ff5c"', description: "Route, hub and ring colour (hex)." },
    { name: "planeColor", type: "string", description: "Plane colour (hex); defaults to routeColor." },
    { name: "globeColor", type: "string", default: '"#16191f"', description: "Sphere body colour (hex)." },
    { name: "play", type: "boolean", default: "true", description: "The intro plays when this turns true, e.g. after a preloader." },
    { name: "draggable", type: "boolean", default: "true", description: "Let mouse and pen drags spin the globe; touch keeps scrolling." },
  ],
  controls: [
    { prop: "routeColor", label: "Routes", type: "color", default: "#e6ff5c" },
    { prop: "dotColor", label: "Land", type: "color", default: "#efede6" },
    { prop: "maxRoutes", label: "Routes at once", type: "number", default: 7, min: 1, max: 20, step: 1 },
    { prop: "spin", label: "Spin (deg/s)", type: "number", default: 0, min: 0, max: 30, step: 1 },
    { prop: "radius", label: "Radius", type: "number", default: 0.38, min: 0.2, max: 0.7, step: 0.01 },
    { prop: "dots", label: "Dots", type: "number", default: 36000, min: 8000, max: 90000, step: 2000, remount: true },
  ],
  usage: `<div style={{ height: 600 }}>
  <RouteGlobe
    hubs={[[40.71, -74], [37.77, -122.42]]}
    center={[30, -50]}
    play={loaded}
  />
</div>`,
  origin: "Made for an immigration firm's hero: clients' routes from around the world landing in the U.S.",
  preview: { height: 560, theme: "dark" },
};
