import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Dev only: Next rewrites "localhost" proxy redirects into same-host relative ones, so
  // app.localhost:3000 -> localhost:3000 redirects loop. Production hosts are unaffected.
  skipProxyUrlNormalize: process.env.NODE_ENV === "development",
  images: {
    qualities: [25, 35, 50, 75, 100],
    // Blog images are served from Sanity's CDN.
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io", pathname: "/images/**" }],
  },
  // Legal pages moved under /legal; keep old links and bookmarks working.
  async redirects() {
    return [
      { source: "/privacy", destination: "/legal/privacy", permanent: true },
      { source: "/terms", destination: "/legal/terms", permanent: true },
      // There's no /legal index page.
      { source: "/legal", destination: "/legal/terms", permanent: false },
    ];
  },
  async rewrites() {
    if (!process.env.NEXT_PUBLIC_C15T_URL) return [];
    return [
      {
        source: "/api/c15t/:path*",
        destination: `${process.env.NEXT_PUBLIC_C15T_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
