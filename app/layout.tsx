import type { Metadata } from "next";
import { Notice } from "@/components/notice";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Runpod Partner Hub",
    template: "%s · Runpod Partner Hub",
  },
  description: "MVP partner relationship system for Runpod non-link referrals.",
  icons: {
    icon: "/brand/favicon.png",
    apple: "/brand/favicon.png",
  },
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Notice />
        {children}
      </body>
    </html>
  );
}
