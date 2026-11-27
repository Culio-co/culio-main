import { MetadataRoute } from "next";
import { headers } from "next/headers";
import { APP_ORIGIN, HOST_SPLIT_ENABLED } from "@/lib/site-urls";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // app.culio.co is the signed-in product; keep it out of search results.
  if (HOST_SPLIT_ENABLED && (await headers()).get("host") === new URL(APP_ORIGIN).host) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/studio"],
    },
    sitemap: "https://culio.co/sitemap.xml",
  };
}
