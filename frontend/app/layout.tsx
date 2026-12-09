import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Historai — Alternate History Lab",
  description: "Change one decision in history and explore how the consequences might unfold.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
