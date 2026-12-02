import type { MetadataRoute } from "next";
import { LEGAL_DOCS, legalHref } from "@/components/legal/legal-docs";
import { topicHrefs } from "@/components/marketing/topics";
import { getPostSlugs } from "@/sanity/posts";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://culio.co";

  const articles: MetadataRoute.Sitemap = (await getPostSlugs()).map(post => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.updatedAt),
    changeFrequency: "monthly",
    priority: 0.7,
  }));
  const legal: MetadataRoute.Sitemap = LEGAL_DOCS.map(doc => ({
    url: `${baseUrl}${legalHref(doc.slug)}`,
    lastModified: new Date(doc.updated),
    changeFrequency: "yearly",
    priority: 0.3,
  }));
  const topics: MetadataRoute.Sitemap = ["/use-cases", ...topicHrefs].map(path => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...topics,
    ...legal,
    ...articles,
  ];
}
