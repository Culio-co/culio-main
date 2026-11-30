import { SiteAnalytics } from "@/components/common/site-analytics";
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { MARKETING_THEME_SCRIPT } from "@/lib/marketing-theme-script";
import { ConvexClientProvider } from "./ConvexClientProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const viewport = {
  maximumScale: 1,
};

const baseUrl = "https://culio.co";

export const metadata: Metadata = {
  metadataBase: new URL(`${baseUrl}`),
  keywords: [
    "AI customer conversations",
    "AI chatbot for business",
    "WhatsApp automation",
    "Instagram DM automation",
    "Lead qualification",
    "Appointment booking",
    "Automated follow-up",
    "Customer communication",
    "Culio",
  ],
  title: "Culio - AI That Handles Your Customer Conversations",
  description:
    "Culio talks to your customers on WhatsApp, Instagram, your website, and more. Answering questions, qualifying leads, booking appointments, and following up automatically.",
  openGraph: {
    title: "Culio - AI That Handles Your Customer Conversations",
    siteName: "Culio",
    description:
      "Culio talks to your customers on WhatsApp, Instagram, your website, and more. Answering questions, qualifying leads, booking appointments, and following up automatically.",
    images: ["/assets/thumbnail.webp"],
    url: `${baseUrl}`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Culio - AI That Handles Your Customer Conversations",
    description:
      "Culio talks to your customers on WhatsApp, Instagram, your website, and more. Answering questions, qualifying leads, booking appointments, and following up automatically.",
    images: ["/assets/thumbnail.webp"],
  },
  icons: "/favicon.ico",
};


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="text-[length:90%] max-lg:has-data-[marketing-mobile-menu-open]:overflow-hidden" suppressHydrationWarning>
      <head>
        {/* Sets the marketing/auth theme on <html> before first paint; the attribute it adds is why <html> suppresses hydration warnings. */}
        <script dangerouslySetInnerHTML={{ __html: MARKETING_THEME_SCRIPT }} />
      </head>
      <body
        className={`${geistSans.variable} antialiased font-sans select-none overflow-x-hidden has-data-[marketing-shell]:overflow-x-clip`}
      >
        <SiteAnalytics />

          <ConvexClientProvider>
            {children}
          </ConvexClientProvider>

      </body>
    </html>
  );
}
