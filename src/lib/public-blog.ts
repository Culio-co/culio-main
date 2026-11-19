import { cache } from "react";
import { fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";

export const getPublishedPost = cache((slug: string) => fetchQuery(api.blog.publishedPost, { slug }));
export function getPublishedPosts(cursor: string | null = null) {
  return fetchQuery(api.blog.publishedList, { paginationOpts: { cursor, numItems: 12 } });
}
