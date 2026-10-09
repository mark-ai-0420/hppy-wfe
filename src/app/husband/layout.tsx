import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "HappyWife HQ • Gift Tracker",
  description: "Curated gift tracker, secret surprise planner, and price monitor for husband.",
  applicationName: "HappyWife HQ",
  manifest: "/manifest-husband.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HappyWife HQ",
  },
  icons: {
    icon: "/icon-husband.svg",
    apple: "/icon-husband.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F172A",
};

export default function HusbandLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
