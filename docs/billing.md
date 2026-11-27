# Bachs billing

Billing belongs in the app's `billing` table, linked by Better Auth `userId`. Better Auth's managed `user` schema is unchanged. `plan` describes the subscription product; use `billing.getMine.hasAccess` for current permissions, including expiration and cancellation. Production has no public mutation that changes paid access.

## Local paid / not-paid switch

In `next dev`, the dashboard billing bar includes Paid and Not paid controls for the signed-in account. These set `billing.devAccessOverride`, leaving Bachs subscriptions and stored payment status untouched. Use subscription clears the override. The selection persists through refresh and is used by the server's billing summary and paid-route guard.

The Next server action rejects non-development builds. Independently, the Convex mutation and query only accept/apply overrides when `BILLING_DEV_CONTROLS=true`, `BACHS_ENVIRONMENT=sandbox`, and `CONVEX_CLOUD_URL` exactly identifies tremendous-corgi-22. The mutation always derives the user ID from the verified session. Production ignores an override even if the database contains one or the flag is accidentally set.

## Server configuration

## Regional pricing

The saved onboarding country and normalized business phone determine pricing on the server. Ghana requires country GH and a valid Ghana phone (+233, or a valid local number parsed in GH). A Ghana/non-Ghana disagreement or missing/invalid contact details requires correction before creating a new checkout. Other confirmed regions use global pricing. Onboarding step 2 now persists the phone and its parsed country in Convex.

Core costs GHS 299 monthly or GHS 2,868 yearly in cedis, and USD 49 monthly or USD 468 yearly in dollars. The five-year pass costs half the price of 60 monthly payments, charged once at GHS 8,970 by MoMo or USD 1,470 by card. Annual billing is the default. The activation page also displays five-year totals of EUR 1,350 and GBP 1,170. Checkout is available in GHS and USD. The server determines eligibility and the amount for the selected currency and term.

GHS plans and the USD five-year pass use one-time payments. Each confirmed payment grants one, twelve, or sixty calendar months. Renewing early adds time to the existing prepaid expiry. Calendar arithmetic clamps month-end and leap-day dates. `billing.prepaidUntil` stores access expiry and `billingPayments` records each confirmed charge. The signed `collection.succeeded` handler retrieves the authoritative checkout and payment from Bachs, validates the server-owned reservation, amount, currency, status, and payment method, and grants access atomically. Duplicate event, payment, and checkout IDs cannot extend access twice. Redirects never grant access. Existing USD subscriptions continue to use their existing billing portal and price, even if profile details change.

### Bachs credentials

Set these on the matching **Convex deployment**, never with a `NEXT_PUBLIC_` prefix:

- `BACHS_ENVIRONMENT`: `sandbox` for development, `production` for production.
- `BACHS_API_KEY`: matching restricted server key.
- `BACHS_CULIO_MONTHLY`: recurring USD 49.00/month product ID.
- `BACHS_CULIO_ANNUAL`: recurring USD 468.00/year product ID.
- `BACHS_WEBHOOK_SECRET`: the endpoint's own signing secret.

Register `https://<deployment>.convex.site/bachs/webhook` in that Bachs environment for `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, and `collection.succeeded`. Production needs its own products, key, endpoint, and secret; development purchases must never grant production access.

### Private free checkout test

On the production Convex deployment, set `BACHS_ENVIRONMENT=production`, `BACHS_API_KEY` to the live key, `BACHS_WEBHOOK_SECRET` to the live endpoint’s signing secret, and `BACHS_FREE_TEST_EMAILS` to the comma-separated list of approved addresses. `SITE_URL` must be the public Culio origin. Add `checkout.completed` to the live endpoint’s events. The free test uses a one-time Bachs checkout at zero in the selected region’s currency and works without catalog product IDs. The regular USD card subscription still needs both `BACHS_CULIO_*` product IDs.

Only signed-in users with verified allowlisted addresses can see or start the test. Completion requires a signed Bachs event, a confirmed zero-total checkout, and a match with the Culio reservation and account. Approved accounts can repeat the test immediately. The most recent successful completion grants Pro access for 24 hours from its completion time. Removing the email from the allowlist disables both new free checkouts and existing test access. The test does not create a recurring subscription or a paid transaction.

## Flow

Verified users start checkout through a Next server action with their existing session. The browser sends only the cadence. Convex reserves a checkout per user, cadence, and currency, chooses the product and customer on the server, and supplies a stable idempotency key. Switching cadence can open a separate link. Reopening the same cadence reuses its pending checkout until expiry, including when a previous request timed out. Bachs hosts each link and keeps it valid until payment or expiry. Users with an existing nonterminal subscription go to the billing portal.

The HTTP endpoint verifies the exact raw body using Bachs' official SDK, including timestamp validation. Subscription snapshots are catalog checked. First-time ownership must match an authenticated checkout reservation; email matching is never used for ownership. Updating billing and recording the event ID happen in one transaction. Duplicates and older events cannot roll back newer state, including events from an older subscription after resubscribing. Invoice events retrieve the current subscription from Bachs before saving it.

Active, unexpired subscriptions or unexpired prepaid access grant paid access. Failed renewals suspend paid access while retaining business data. Scheduled cancellation preserves access through the paid period. Authorized trials and Enterprise activation need a separate policy and are not automatically granted here.

Use `requirePaidUser` on future paid Next pages, and the same paid-access check in every Convex mutation/action that performs a paid operation. Current AI, channels and integrations remain prototypes; subscription status alone does not implement those services or make an agent ready to go live.

The dashboard displays confirmed plan status and provides an authenticated, customer-scoped Bachs billing portal. After payment, `/billing/return` waits for the signed webhook to confirm the authenticated user’s checkout, then opens the dashboard with the Pro plan welcome dialog. Public deployments use `/billing/return` and `/activate` as success and cancellation destinations. Local sandbox checkouts return through the public development Convex `/bachs/return` route because Bachs requires a public return URL. That route redirects only to the configured loopback site and accepts no user-provided destination.

## Validation

Run `node --experimental-strip-types --test tests/billing.test.mjs`, ESLint on changed files, and TypeScript checks. After registering the sandbox endpoint, complete a Bachs sandbox subscription and confirm delivery, persisted ownership/status, duplicate replay, invoice updates, failed payment recovery, cancellation and resubscription. A fixture or initial payment is not proof that a real later renewal has occurred.

References: https://docs.bachs.io/build/use-cases/saas-subscriptions and https://docs.bachs.io/guides/webhooks/overview.

### Sandbox validation — November 8, 2026

- Registered the development endpoint in Bachs for all five billing event types; saved its signing secret to the development Convex environment.
- Completed the annual USD 468 checkout using Bachs' published sandbox card. No real payment was processed.
- Bachs reported three deliveries (`customer.subscription.created`, `invoice.paid`, `customer.subscription.updated`), all HTTP 200 with no failures.
- The dashboard read the resulting `culio` / `active` subscription from Convex, with the annual period ending November 8, 2027. The authenticated Manage billing link opened the correct customer's portal and paid invoice.
- The deployed HTTP endpoint rejected an unsigned request with HTTP 400 and accepted a correctly signed connection-check request with HTTP 200.
- Five automated tests cover access expiry, scheduled cancellation, catalog validation, signature tampering/replay windows, and older events after resubscription. TypeScript and scoped ESLint checks pass.

Real later renewals, failed-renewal recovery, monthly checkout, and portal cancellation have not been exercised end to end. Production keys/products/webhook are not configured by this sandbox setup.

### Ghana one-time MoMo validation — November 8, 2026

- Added `collection.succeeded` to the existing development endpoint without changing its signing secret or destination.
- Completed a GHS 299 sandbox MTN MoMo checkout against an isolated integration fixture. Bachs confirmed the charge; the real webhook automatically persisted prepaid access through December 8, 2026.
- Replayed the same payment under both the same and different event IDs through the internal mutation: access expiry did not change.
- Sixteen automated tests pass, covering regional eligibility, subscription safety, exact prepaid payment validation, calendar expiry, and early renewal. Development Convex deployment, TypeScript, and scoped ESLint checks pass.
- Annual amounts and calendar behavior are covered by automated tests. An annual MoMo purchase and live-money payments have not been exercised. Production payment configuration remains separate.
