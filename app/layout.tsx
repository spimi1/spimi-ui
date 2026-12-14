import type { Metadata, Viewport } from "next";
import { SITE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "@/lib/seo";
import { Bricolage_Grotesque, Geist, Geist_Mono, IBM_Plex_Mono } from "next/font/google";
import { MotionRoot } from "@/components/motion";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz", "wdth"],
  display: "swap",
});

const sans = Geist({ variable: "--font-sans", subsets: ["latin", "latin-ext"], display: "swap" });
const uiMono = Geist_Mono({ variable: "--font-ui-mono", subsets: ["latin", "latin-ext"], display: "swap" });

// demos draw with these two (posters were rendered with them)
const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: "Spimi", url: "https://spimi.me" }],
  creator: "Spimi",
  openGraph: { type: "website", siteName: SITE_NAME, title: SITE_TITLE, description: SITE_DESCRIPTION, url: SITE, locale: "en_US" },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport: Viewport = { themeColor: "#ececed" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${uiMono.variable} ${display.variable} ${mono.variable}`}>
      <body>
        <MotionRoot>{children}</MotionRoot>
      </body>
    </html>
  );
}
