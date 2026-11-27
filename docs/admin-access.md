# Culio Admin

The private entry point is `/admin/login`. Google sign-in reuses the existing Better Auth and Convex integration. The callback goes to `/admin`, which checks the authenticated user's verified email on the server before rendering the workspace. Unauthorized or signed-out users return to `/admin/login`.

Configure `CULIO_ADMIN_EMAILS` as a comma-separated list of approved administrator email addresses in the Next.js server environment (`.env.local` locally, the matching Vercel environment when deploying). This is a server-only setting; do not use a `NEXT_PUBLIC_` prefix. No administrator is approved by default. Restart the local server after changing environment configuration.

Google OAuth uses the existing Convex `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SITE_URL`. Existing registered callback URLs remain valid; no separate OAuth application is needed for the admin page.

## Customers

Configure the same `CULIO_ADMIN_EMAILS` value in **Convex development and production**. `adminCustomers:list` and `adminCustomers:deleteCustomer` independently check a live Better Auth session, a verified email, and this allowlist. The Next.js customer routes also check admin access and disable caching; deletion rejects cross-origin requests.

The Customers module joins Better Auth user identities with onboarding and billing records. The Plan column and filters read Better Auth `user.plan` verbatim (`No Plan` or `Paid`); a missing field displays `Not set`. The list does not derive or overwrite the stored plan from billing. Access and billing details are calculated separately from subscriptions, prepaid access, test access, and development-only overrides. Results load in pages of 50; search and plan filters apply to loaded records. Refresh reloads current data. No password hashes, session tokens, OAuth credentials, or payment-provider credentials are returned.

Deletion requires the exact customer email, protects all configured administrator addresses, and blocks live recurring subscriptions or open checkouts. It atomically removes the identity, sessions, linked sign-in accounts, verification/reset records, onboarding, preview usage, billing, checkout/payment records, and signup alerts. Larger cleanups beyond 2,000 related records abort without partial deletion. The signup counter is reconciled afterwards. Payment-provider records, previously delivered messages, and anonymized webhook event IDs are outside deletion; cancel recurring billing in the provider before deleting the Culio account.

Google sign-in can create a new account after deletion; deletion does not ban future signups.

Administrator identities remain in Better Auth for authentication, but configured admin email addresses are excluded from the signup counter and Telegram signup alerts. Reconciliation corrects existing counts; already queued admin alerts are suppressed before delivery or retry. Removing an address from the allowlist makes it count as an ordinary account again.

The customer directory also excludes admin identities. Its total is calculated from the current customer accounts, independently of pagination or filters. Row numbers reflect the current customer signup order (oldest is #1), rather than permanent account identifiers. The workspace scrolls vertically with a pinned command bar and a blurred fade above it.

## Checks

- `node --experimental-strip-types --test tests/admin-access.test.mjs tests/customer-admin.test.mjs`
- `npx vitest run` — isolated Convex integration tests; never uses production data.
- `npx tsc --noEmit`

## Blog

The blog moved to Sanity. Posts are written in Sanity Studio at `/studio`, and the admin home links there. See `docs/blog-sanity.md` for setup. The earlier Convex-backed Blog CMS, its editor, the AI excerpt and cover tools, and the `blogPosts`, `blogAssets`, and `blogAiUsage` tables have been removed.
