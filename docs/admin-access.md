# Culio Admin

The private entry point is `/admin/login`. Google sign-in reuses the existing Better Auth and Convex integration. The callback goes to `/admin`, which checks the authenticated user's verified email on the server before rendering the workspace. Unauthorized or signed-out users return to `/admin/login`.

Configure `CULIO_ADMIN_EMAILS` as a comma-separated list of approved administrator email addresses in the Next.js server environment (`.env.local` locally, the matching Vercel environment when deploying). This is a server-only setting; do not use a `NEXT_PUBLIC_` prefix. No administrator is approved by default. Restart the local server after changing environment configuration.

Google OAuth uses the existing Convex `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SITE_URL`. Existing registered callback URLs remain valid; no separate OAuth application is needed for the admin page.

## Customers

Configure the same `CULIO_ADMIN_EMAILS` value in **Convex development and production**. `adminCustomers:list` and `adminCustomers:deleteCustomer` independently check a live Better Auth session, a verified email, and this allowlist. The Next.js customer routes also check admin access and disable caching; deletion rejects cross-origin requests.

The Customers module joins Better Auth user identities with onboarding and billing records. The Plan column and filters read Better Auth `user.plan` verbatim (`No Plan` or `Paid`); a missing field displays `Not set`. The list does not derive or overwrite the stored plan from billing. Access and billing details are calculated separately from subscriptions, prepaid access, test access, and development-only overrides. Results load in pages of 50; search and plan filters apply to loaded records. Refresh reloads current data. No password hashes, session tokens, OAuth credentials, or payment-provider credentials are returned.

Deletion requires the exact customer email, protects all configured administrator addresses, and blocks live recurring subscriptions or open checkouts. It atomically removes the identity, sessions, linked sign-in accounts, verification/reset records, onboarding, preview usage, billing, checkout/payment records, and signup alerts. Larger cleanups beyond 2,000 related records abort without partial deletion. The signup counter is reconciled afterwards. Payment-provider records, previously delivered messages, and anonymized webhook event IDs are outside deletion; cancel recurring billing in the provider before deleting the Culio account.

Blog posts are independent of customer accounts. Google sign-in can create a new account after deletion; deletion does not ban future signups.

Administrator identities remain in Better Auth for authentication, but configured admin email addresses are excluded from the signup counter and Telegram signup alerts. Reconciliation corrects existing counts; already queued admin alerts are suppressed before delivery or retry. Removing an address from the allowlist makes it count as an ordinary account again.

The customer directory also excludes admin identities. Its total is calculated from the current customer accounts, independently of pagination or filters. Row numbers reflect the current customer signup order (oldest is #1), rather than permanent account identifiers. The workspace scrolls vertically with a pinned command bar and a blurred fade above it.

## Checks

- `node --experimental-strip-types --test tests/admin-access.test.mjs tests/customer-admin.test.mjs`
- `npx vitest run` — isolated Convex integration tests; never uses production data.
- `npx tsc --noEmit`

## Blog CMS

`/admin/blog` lists database-backed posts; `/admin/blog/[id]` opens the visual editor. The same verified Google admin allowlist protects every editor route and Convex mutation/query. No additional environment variables are required.

Posts autosave as drafts. Publishing stores a separate snapshot, so later draft edits do not change the live article until Publish changes is clicked. Unpublish removes the article from the public listing, its URL, and the sitemap while retaining the draft. Post URLs are unique and locked after first publication. Optimistic versions prevent concurrent saves or publication actions from overwriting a newer version.

The editor supports headings, lists, quotes, links, inline images, cover images, author, category, excerpt, and SEO fields. Images are uploaded to Convex storage, registered as blog assets, and limited to JPEG/PNG/WebP/GIF up to 5 MB. Image descriptions are required before publication. Images remain stored when a draft or image reference is removed because another post or published snapshot may reference them. Rich text is normalized to supported nodes and rendered as React elements without raw user HTML. Content is limited to 300 KB and 5,000 nodes.

The public `/blog` listing, `/blog/[slug]` article pages, SEO metadata, and sitemap read only published snapshots. Lists paginate, and admin search applies to loaded posts. Older browser-only drafts remain available through Import drafts on the same browser/origin where they were created. Import is private and idempotent; local data is cleared only after successful import.

The build deploys the Convex schema/functions alongside the frontend through `scripts/vercel-build.mjs`. Tests use isolated Convex databases and never publish sample articles to production.

Excerpts are limited to 200 characters on both client and server. Generate with AI uses the existing server-only OpenRouter connection and model through Mastra, summarizes the current article text (or drafts from the title when the article body is empty), and returns an editable draft excerpt. It requires the same verified admin session and same-origin request checks, has a 20-second provider timeout, and permits 3 requests per minute / 30 per day per administrator. Only title and article text are sent to the model; provider data collection is disabled. Existing over-limit excerpts remain intact and must be shortened before saving. AI suggestions never publish automatically.
