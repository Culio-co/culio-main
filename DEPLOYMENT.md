# Culio website deployment status

Repository: Culio-co/culio-waitlist, branch master.

Development backend: maker-foundry/culio-waitlist/tremendous-corgi-22.
Production backend: maker-foundry/culio-waitlist/useful-elk-304.

Email/password signup and login, Google signup and login, auth sessions, protected /auth/success and Telegram signup alerts are connected in development. Google login was confirmed working by the user. Facebook, Microsoft, password reset, OTP verification and stored terms acceptance remain unfinished.

Production BETTER_AUTH_SECRET was configured with a separately generated value on November 4, 2026. GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SITE_URL and Telegram environment variable names also exist in production; their values and the complete production auth flow still need verification.

## Automatic production deployment

Vercel project culio/culio-waitlist tracks Culio-co/culio-waitlist master. Its build command is node scripts/vercel-build.mjs, also declared in vercel.json.

Production builds use a production-only CONVEX_DEPLOY_KEY scoped to useful-elk-304. Convex supplies NEXT_PUBLIC_CONVEX_URL to the Next.js build and publishes backend functions/schema as part of the same Vercel build. Failed commands fail the release. Backend and frontend publication is not atomic; keep backend changes compatible with the previous frontend during rollout.

The production backend was deployed November 4, 2026. Vercel Production URLs are configured for useful-elk-304 and https://culio.co. Convex SITE_URL is https://culio.co. Confirm Google's OAuth client allows https://culio.co/api/auth/callback/google before public Google login testing.

Preview and local builds run the frontend build only; the production deploy key is not available to them. Configure separate non-production public backend URLs for previews as needed. No development users/data are copied to production.

Telegram messages contain user email addresses. They are sent server-side to the configured destinations, with a monotonically increasing signup number. Failed deliveries retry up to five attempts. As with external message APIs, ambiguous network failures can cause duplicate delivery.

Signup counters and Telegram alerts are enabled only when SIGNUP_ALERTS_ENABLED=true and CONVEX_CLOUD_URL identifies useful-elk-304. Development signups do not increment the counter or schedule/send notifications; pending development retries are also blocked. Existing production counts are preserved.
