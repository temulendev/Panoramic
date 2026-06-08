import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Panoramic — news intelligence",
  description:
    "Panoramic compresses global geopolitical news into clear, unbiased, structured summaries across multiple reputable sources.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
