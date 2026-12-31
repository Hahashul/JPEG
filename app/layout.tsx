import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./motion.css";

const base = process.env.SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(base),
  title: { default: "JPEG", template: "%s | JPEG" },
  description: "JPEG event registration",
};

// The pages are drawn for light colours only; phones that darken pages by themselves must leave them alone.
export const viewport: Viewport = { colorScheme: "only light" };

// Every page shows live data, and the build must not need any keys.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
