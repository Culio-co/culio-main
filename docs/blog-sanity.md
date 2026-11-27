# Blog (Sanity)

Blog posts live in [Sanity](https://www.sanity.io). Editors write in **Sanity Studio**, which the Next.js app serves at `/studio` (on culio.co and on localhost). The public `/blog`, `/blog/[slug]`, and `sitemap.xml` read published posts from Sanity. Convex no longer stores anything blog-related.

## Code map

| Path | What it is |
| --- | --- |
| `sanity.config.ts` | Studio config: schemas, desk structure, Vision (GROQ playground) |
| `sanity.cli.ts` | Config for the `sanity` CLI |
| `src/sanity/schemaTypes/` | Content model: `post`, `author`, `category`, `blockContent` |
| `src/sanity/queries.ts` | GROQ queries used by the site |
| `src/sanity/client.ts` | Read client plus `sanityFetch`, which caches for 5 minutes under the `sanity` tag |
| `src/sanity/posts.ts` | `getPosts`, `getPost`, `getPostSlugs` |
| `src/app/studio/[[...tool]]/page.tsx` | Embedded Studio route |
| `src/app/api/revalidate/sanity/route.ts` | Webhook that refreshes the blog right after a publish |
| `src/components/blog/` | Article body (Portable Text) and byline rendering |

## Content model

- **Post**: title, URL (slug), excerpt (max 200), author, category, publish date, cover image (alt text required), body, and optional SEO title and description.
- **Author**: name and photo.
- **Category**: title and description.
- **Body**: paragraphs, headings (H2/H3, which feed the "On this page" list), quotes, bullet and numbered lists, bold, italic, underline, strikethrough, inline code, links, and images with required alt text and an optional caption.

A post is public once it is **published** in Studio **and** its publish date has passed. Publishing with a future date schedules the post. It appears within 5 minutes of that date.

## One-time setup

1. **Create the project.** Sign in at <https://www.sanity.io/manage> and create a project named "Culio Blog" with a public `production` dataset. Or run this from the repo and follow the prompts:
   ```bash
   npx sanity@latest init --env .env.local --dataset production --project-plan free
   ```
2. **Set environment variables**, locally in `.env.local` and in Vercel (Production and Preview):
   ```
   NEXT_PUBLIC_SANITY_PROJECT_ID=<project id>
   NEXT_PUBLIC_SANITY_DATASET=production
   SANITY_REVALIDATE_SECRET=<long random string>
   ```
   The project ID and dataset are public identifiers. `SANITY_REVALIDATE_SECRET` is server-only. Never give it a `NEXT_PUBLIC_` prefix.
3. **Allow the Studio origins.** In Manage → API → CORS origins, add `http://localhost:3000` and `https://culio.co`, both with **Allow credentials**. Add any other domain that serves `/studio`, such as a preview domain you edit from.
4. **Invite editors.** In Manage → Members, invite each editor. Only project members can sign in to `/studio`. Studio access is separate from the Culio admin allowlist.
5. **Add the publish webhook.** In Manage → API → Webhooks, create:
   - URL: `https://culio.co/api/revalidate/sanity`
   - Dataset: `production`. Trigger on: create, update, delete.
   - Filter: `_type in ["post", "author", "category"]`
   - Projection: `{_type}`
   - HTTP method: POST. Secret: the same value as `SANITY_REVALIDATE_SECRET`.

   Without the webhook, changes still show up within 5 minutes.
6. **Write the first post.** Open `/studio`, create an Author (and optionally a Category), then create a Post and click **Publish**.

## Notes

- Until `NEXT_PUBLIC_SANITY_PROJECT_ID` is set, `/blog` shows its "first posts are on the way" empty state and `/studio` explains what to configure, so builds never fail because Sanity is missing.
- Images are served from `cdn.sanity.io` through `next/image`, which uses the editor's crop and hotspot.
- `/studio` is excluded in `robots.txt` and marked `noindex`.
- With the culio.co / app.culio.co split on, `/studio` is a marketing-host path: app.culio.co/studio redirects to culio.co/studio, and the admin's Blog link points there directly. The webhook is under `/api`, which the host proxy skips.
