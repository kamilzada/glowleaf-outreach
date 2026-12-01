import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Glowleaf Creator Outreach",
  description: "Upload a campaign roster; every creator is confirmed or accounted for.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
