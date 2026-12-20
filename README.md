# SPIMI UI

Free React components you won't find anywhere else: liquids, shaders, springs, 3D galleries and odd little interactions, pulled out of real sites.

**Browse and play with them at [ui.spimi.me](https://ui.spimi.me).**

## What's inside

- **3D galleries**: Ring Gallery, Sphere Gallery, Helix Gallery, Wave Wall, Glass Drum, Depth Tunnel (three.js, drag with inertia)
- **Liquid glass and shaders**: Glass Type, Glass Canvas, Edge Lens, Metal Flow, Liquid Orb (WebGL refraction, dispersion, caustics)
- **Text animations**: Flex Type (variable font), Signal Type (dither decode), Scatter Type (3D letters), Submerged, Torn Title, Emerge
- **Characters and physics**: Fur Plush, Blob Buddy, Agent Face, Katana Slash, Grass Field
- **UI pieces**: Island Dock, Odometer, Step Wheel, Liquid Tank Slider, Marquee Preloader and more

A good fit when you want an award-site look in React or Next.js. Works next to shadcn/ui, Tailwind or plain CSS.

## Use a component

Every component is a plain React file. No package to install, you own the code.

With the shadcn CLI (in a project with `components.json`):

```sh
npx shadcn@latest add @spimi/glass-type
```

SPIMI UI is in the [official shadcn registry directory](https://ui.shadcn.com/docs/directory), so `@spimi` works with no extra setup. The full URL works too: `npx shadcn@latest add https://ui.spimi.me/r/glass-type.json`.

Or by hand: open the component on the site, install the dependencies listed under *Manual* and copy the file into `components/spimi/<slug>/`.

Coding agents can search and pull components through the MCP server at `https://ui.spimi.me/mcp` (see [docs](https://ui.spimi.me/docs#mcp)). Chat assistants can read [llms.txt](https://ui.spimi.me/llms.txt).

## Repo layout

```
registry/<slug>/   one folder per component
  <slug>.tsx       the component (what you copy)
  demo.tsx         the demo shown on the site
  meta.ts          title, props, playground knobs
app/, components/  the site (Next.js, static export)
worker/            Cloudflare Worker: likes, stats, registry JSON, MCP
scripts/           registry generator and deploy
```

## Run the site locally

```sh
npm install
npm run dev        # http://localhost:3210
```

`npm run dev` regenerates the registry first. Likes, stats and the admin panel need the worker (`npx wrangler dev`) with a Postgres `DATABASE_URL` in `.dev.vars`; without it the site still works, just without live counts.

## License

MIT. Use the components in personal and commercial work.
