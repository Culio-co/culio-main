// Sanity connection settings. These are public identifiers, not secrets: the
// project ID and dataset are visible to anyone who opens /studio or the blog.
export const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "";
export const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
export const apiVersion = process.env.NEXT_PUBLIC_SANITY_API_VERSION || "2026-11-01";

// Lets the site build and run before a Sanity project is connected: the blog
// shows its empty state and /studio explains what to configure.
export const sanityConfigured = /^[a-z0-9-]+$/.test(projectId);
