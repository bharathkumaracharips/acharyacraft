import type { Metadata } from "next";
import { Space_Grotesk, Commissioner, Space_Mono } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const commissioner = Commissioner({
  variable: "--font-commissioner",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Acharya Craft — Precision 3D Collectibles, Idols & AI Co-Creation",
  description:
    "acharyacraft.com — Self-branded Indian 3D collectibles store. Preview sacred idols, home decor, anime & cinema sculptures in Resin Cast, 8K Resin Print, Sterling Silver 925, and Cast Iron.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${commissioner.variable} ${spaceMono.variable} scroll-smooth h-full antialiased overflow-x-clip`}
    >
      <body className="min-h-full flex flex-col overflow-x-clip bg-light-surface text-light-on-surface font-body selection:bg-light-surface-variant selection:text-light-on-surface">
        {children}
      </body>
    </html>
  );
}
