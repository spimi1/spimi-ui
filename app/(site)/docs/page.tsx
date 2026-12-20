import type { Metadata } from "next";
import { SHARE_IMAGE } from "@/lib/seo";
import { RevealEach } from "@/components/motion";
import { Code } from "@/lib/code";

export const metadata: Metadata = {
  title: "Install",
  description: "Add any SPIMI UI component with one shadcn CLI command or copy the file by hand. Also available to coding agents through an MCP server.",
  alternates: { canonical: "/docs" },
  openGraph: { url: "/docs", images: [SHARE_IMAGE] },
};

export default function Docs() {
  return (
    <main className="prose">
      <RevealEach>
        <h1>Install</h1>
        <p>
          Every component is a plain React file. There is no package to install
          and nothing to configure: you own the code.
        </p>
        <h2>With the shadcn CLI</h2>
        <p>
          In a React or Next.js project with a <code>components.json</code> (run{" "}
          <code>npx shadcn@latest init</code> once), add any component by its
          name. SPIMI UI is listed in the{" "}
          <a href="https://ui.shadcn.com/docs/directory">official shadcn registry directory</a>, so the{" "}
          <code>@spimi</code> namespace works with no extra setup. The CLI copies
          the files into <code>components/spimi/</code> and installs their dependencies.
        </p>
        <Code
          lang="sh"
          title="terminal"
          code={`npx shadcn@latest add @spimi/emerge`}
        />
        <p>
          The full URL works as well, for example in an older CLI:{" "}
          <code>npx shadcn@latest add https://ui.spimi.me/r/emerge.json</code>.
        </p>
        <h2>By hand</h2>
        <p>
          Open a component, install the dependencies listed under Manual, and
          copy its files. Components use inline styles, so they need no Tailwind
          and no CSS imports.
        </p>
        <h2 id="mcp">For AI agents (MCP)</h2>
        <p>
          The library is also an MCP server at{" "}
          <code>https://ui.spimi.me/mcp</code>. Connect it to Claude Code,
          Cursor or any agent that speaks MCP, then ask for “a liquid button” or
          “a scroll text reveal”: the agent searches the components, reads the
          props and writes the files into your project. Read-only, no key
          needed.
        </p>
        <Code
          lang="sh"
          title="Claude Code"
          code={`claude mcp add --transport http spimi-ui https://ui.spimi.me/mcp`}
        />
        <Code
          lang="json"
          title="Cursor · .cursor/mcp.json (VS Code: .vscode/mcp.json with “servers”)"
          code={`{
  "mcpServers": {
    "spimi-ui": { "url": "https://ui.spimi.me/mcp" }
  }
}`}
        />
        <p>
          Two tools: <code>search_components</code> (find by what it should do,
          filter by category) and <code>get_component</code> (install command,
          props, usage and the full source).
        </p>
        <p>
          Chat assistants can read the whole library as plain text:{" "}
          <a href="/llms.txt">/llms.txt</a> (index) and <a href="/llms-full.txt">/llms-full.txt</a> (every component
          with props and usage). Any component page also works as markdown: add <code>.md</code> to its URL.
        </p>
        <h2>Requirements</h2>
        <p>
          React 18 or newer. Components marked <code>three</code> need three.js
          r160 or newer; components marked <code>motion</code> need Motion 11 or
          newer. All of them are client components and respect{" "}
          <code>prefers-reduced-motion</code>.
        </p>
        <h2>License</h2>
        <p>
          MIT. Use them in personal and commercial work; a link back is
          appreciated but not required.
        </p>
      </RevealEach>
    </main>
  );
}
