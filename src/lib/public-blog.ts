import { cache } from "react";
import { fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import type { PublicPost } from "../../convex/lib/blog";

export const getPublishedPost = cache((slug: string) => fetchQuery(api.blog.publishedPost, { slug }));
export async function getPublishedPosts() {
  const posts = new Map<string, Omit<PublicPost, "body">>();
  let cursor: string | null = null;
  for (;;) {
    const batch: { page: Omit<PublicPost, "body">[]; isDone: boolean; continueCursor: string } =
      await fetchQuery(api.blog.publishedList, { paginationOpts: { cursor, numItems: 20 } });
    for (const post of batch.page) posts.set(post.slug, post);
    if (batch.isDone) return [...posts.values()];
    cursor = batch.continueCursor;
  }
}
