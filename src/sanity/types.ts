import type { PortableTextBlock } from "@portabletext/react";

export type SanityImage = {
  _type: "image";
  asset?: { _ref: string; _type: "reference" };
  crop?: { top: number; bottom: number; left: number; right: number };
  hotspot?: { x: number; y: number; height: number; width: number };
  alt?: string;
  caption?: string;
  dimensions?: { width: number; height: number } | null;
  lqip?: string | null;
};

export type PostAuthor = { name: string; image: SanityImage | null };

export type PostSummary = {
  _id: string;
  title: string;
  slug: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  category: string | null;
  author: PostAuthor | null;
  mainImage: SanityImage | null;
};

export type Post = PostSummary & {
  body: PortableTextBlock[] | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type PostSitemapEntry = { slug: string; updatedAt: string };
