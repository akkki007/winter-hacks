import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/instrument-sans";
import "@fontsource/young-serif/400.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/500.css";
import "../../design/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClipCook",
  description:
    "Turn a family cooking video into a recipe you can follow: her steps in her words, real measures where she gave them, and a blank wherever she cooked by eye.",
};

export const viewport: Viewport = {
  themeColor: "#fbf6ee",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
