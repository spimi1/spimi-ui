import { REPO_URL } from "./repo";
import type { Meta } from "./types";

export const SITE = "https://ui.spimi.me";
export const SITE_NAME = "SPIMI UI";
export const SHARE_IMAGE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "SPIMI UI: components you won't find anywhere else" };
export const SITE_TITLE = "SPIMI UI: free React components with shaders, liquid glass and 3D";
export const SITE_DESCRIPTION =
  "Free, MIT-licensed React components you won't find in other libraries: liquid glass, WebGL shaders, 3D galleries, physics and text animations. Copy one file or add it with the shadcn CLI.";

const KIND: Record<string, string> = {
  Text: "text animation",
  Backgrounds: "background",
  Interaction: "interactive",
  Cursor: "cursor effect",
  Characters: "character",
  "3D": "3D gallery",
  Data: "data display",
  Navigation: "navigation",
  Inputs: "input",
  Loaders: "loader",
};

export const componentTitle = (m: Pick<Meta, "title" | "category">) => `${m.title}: free React ${KIND[m.category] ?? ""} component`.replace("  ", " ");

/** JSON-LD for a component page: the source code item plus its breadcrumb. */
export function componentJsonLd(m: Pick<Meta, "slug" | "title" | "description" | "category" | "dependencies">) {
  const url = `${SITE}/components/${m.slug}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareSourceCode",
      name: m.title,
      description: m.description,
      url,
      image: `${SITE}/og/${m.slug}.jpg`,
      codeRepository: `${REPO_URL}/tree/main/registry/${m.slug}`,
      programmingLanguage: ["TypeScript", "React"],
      runtimePlatform: "Web browser",
      license: "https://opensource.org/licenses/MIT",
      isAccessibleForFree: true,
      keywords: [m.category, ...m.dependencies].join(", "),
      author: { "@type": "Person", name: "Spimi", url: "https://spimi.me" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Components", item: `${SITE}/components` },
        { "@type": "ListItem", position: 2, name: m.title, item: url },
      ],
    },
  ];
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
