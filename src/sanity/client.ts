import { createClient, type QueryParams } from "next-sanity";
import { apiVersion, dataset, projectId, sanityConfigured } from "./env";

/** Cache tag shared by every blog query; the Sanity webhook revalidates it. */
export const SANITY_CACHE_TAG = "sanity";

const client = sanityConfigured
  ? createClient({
    projectId,
    dataset,
    apiVersion,
    // Next.js caches the responses, so read straight from the API: the CDN could
    // serve a stale copy right after the publish webhook revalidates the tag.
    useCdn: false,
    perspective: "published",
  })
  : null;

/**
 * Runs a GROQ query against the published dataset. Results are cached by Next.js
 * for five minutes, or until Sanity's publish webhook revalidates them sooner.
 * Returns `fallback` when no Sanity project is configured.
 */
export async function sanityFetch<T>(query: string, params: QueryParams, fallback: T): Promise<T> {
  if (!client) return fallback;
  return client.fetch<T>(query, params, { next: { revalidate: 300, tags: [SANITY_CACHE_TAG] } });
}
