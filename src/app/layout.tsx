import type { Metadata, Viewport } from "next";
import { Roboto, Oswald } from "next/font/google";
import "@/styles/tokens.css";
import "@/styles/app.css";
import { FlagPolyfill } from "@/components/FlagPolyfill";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  variable: "--font-roboto",
  display: "swap",
});

const oswald = Oswald({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-oswald",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://buli.dirkteu.de"),
  title: "Buli-Tipp — Bundesliga-Tippspiel",
  description: "Privates Tippspiel zur Bundesliga-Saison 2026/27 — alle 306 Spiele.",
  openGraph: {
    title: "Buli-Tipp — Bundesliga-Tippspiel",
    description:
      "Tippe alle Spiele der Bundesliga-Saison 2026/27 — jeden Spieltag, von der Eröffnung bis zur Meisterschale.",
    url: "https://buli.dirkteu.de",
    siteName: "Buli-Tipp",
    images: [
      {
        url: "/logo.png",
        width: 512,
        height: 512,
        alt: "Buli-Tipp Logo",
      },
    ],
    locale: "de_DE",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Buli-Tipp — Bundesliga-Tippspiel",
    description: "Privates Tippspiel zur Bundesliga-Saison 2026/27.",
    images: ["/logo.png"],
  },
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de" className={`${roboto.variable} ${oswald.variable}`}>
      <body>
        <FlagPolyfill />
        {children}
      </body>
    </html>
  );
}
