import { cache } from "react";
import { sanityFetch } from "./client";
import { POST_QUERY, POST_SLUGS_QUERY, POSTS_QUERY } from "./queries";
import type { Post, PostSitemapEntry, PostSummary } from "./types";

export const getPosts = cache(() => sanityFetch<PostSummary[]>(POSTS_QUERY, {}, []));

export const getPost = cache((slug: string) => sanityFetch<Post | null>(POST_QUERY, { slug }, null));

export const getPostSlugs = cache(() => sanityFetch<PostSitemapEntry[]>(POST_SLUGS_QUERY, {}, []));
