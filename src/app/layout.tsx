import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SENSTYLE — La mode de toute la famille",
  description:
    "Explorez les univers de la mode au Sénégal et rejoignez le pilote SENSTYLE à Dakar.",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/senstyle-app-icon.svg", type: "image/svg+xml" }],
    shortcut: ["/senstyle-app-icon.svg"],
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr-SN">
      <body>{children}</body>
    </html>
  );
}
