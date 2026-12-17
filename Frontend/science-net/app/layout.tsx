import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  weight: ["500", "700"],
  subsets: ["latin", "latin-ext"],
});

const inter = Inter({
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "ScienceNet — Kosmos w obiektywie NASA",
  description:
    "Odkrywaj artykuły i fotografie z misji kosmicznych NASA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pl"
      className={`${spaceGrotesk.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="cosmic-canvas flex min-h-full flex-col">
        {children}
      </body>
    </html>
  );
}
