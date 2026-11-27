# Culio website deployment status

Repository: Culio-co/culio-waitlist, branch master.

Development backend: maker-foundry/culio-waitlist/tremendous-corgi-22.
Production backend: maker-foundry/culio-waitlist/useful-elk-304.

Email/password signup and login, Google signup and login, auth sessions, protected /success and Telegram signup alerts are connected in development. Google login was confirmed working by the user. Six-digit email verification and password recovery use Resend. Stored terms acceptance remains unfinished. Auth changes were tested with 37 passing backend checks and browser checks on November 5, 2026.

Production BETTER_AUTH_SECRET was configured with a separately generated value on November 4, 2026. GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SITE_URL and Telegram environment variable names also exist in production; their values and the complete production auth flow still need verification.

## Microsoft sign-in

1. In Microsoft Entra, register Culio for work and school accounts from any organization and personal Microsoft accounts. This matches the app’s `common` tenant. [Microsoft account types](https://learn.microsoft.com/en-us/entra/identity-platform/howto-modify-supported-accounts)
2. Under **Authentication**, add a **Web** redirect URI of `<SITE_URL>/api/auth/callback/microsoft` for each environment. For example, use `http://localhost:3000/api/auth/callback/microsoft` when Convex `SITE_URL` is `http://localhost:3000`. Under **Token configuration**, add the optional `email` claim to the ID token so managed accounts can share an email address. [Better Auth Microsoft setup](https://better-auth.com/docs/authentication/microsoft)
3. In the target Convex deployment’s environment variables, set `MICROSOFT_CLIENT_ID` to the **Application (client) ID** and `MICROSOFT_CLIENT_SECRET` to the client secret **Value**. Both values are required to enable the provider.

Customers can choose **Continue with Microsoft** on either sign-in or sign-up. If Microsoft supplies an unverified email address for a new account, Culio sends its usual six-digit verification code.

## Automatic production deployment

Vercel project culio/culio-waitlist tracks Culio-co/culio-waitlist master. Its build command is node scripts/vercel-build.mjs, also declared in vercel.json.

Production builds use a production-only CONVEX_DEPLOY_KEY scoped to useful-elk-304. Convex supplies NEXT_PUBLIC_CONVEX_URL to the Next.js build and publishes backend functions/schema as part of the same Vercel build. Failed commands fail the release. Backend and frontend publication is not atomic; keep backend changes compatible with the previous frontend during rollout.

The production backend was deployed November 4, 2026. Vercel Production URLs are configured for useful-elk-304 and https://culio.co. Convex SITE_URL is https://culio.co. Confirm Google's OAuth client allows https://culio.co/api/auth/callback/google before public Google login testing.

Preview and local builds run the frontend build only; the production deploy key is not available to them. Configure separate non-production public backend URLs for previews as needed. No development users/data are copied to production.

Agent Preview uses a server-only OPENROUTER_API_KEY in .env.local for local development and in the corresponding Vercel environment for hosted requests. The Next.js route calls OpenRouter's openai/gpt-6.1-sol through Mastra. Use a separate, capped key for development and preview. The target Convex deployment needs the agentPreviewUsage schema and onboarding:reserveAgentPreview mutation before testing chat.

Telegram messages contain user email addresses. They are sent server-side to the configured destinations, with a monotonically increasing signup number. Failed deliveries retry up to five attempts. As with external message APIs, ambiguous network failures can cause duplicate delivery.

Signup counters and Telegram alerts are enabled only when SIGNUP_ALERTS_ENABLED=true and CONVEX_CLOUD_URL identifies useful-elk-304. Development signups do not increment the counter or schedule/send notifications; pending development retries are also blocked. Existing production counts are preserved.

Password recovery uses RESEND_API_KEY and RESEND_FROM in Convex, not browser or Vercel public variables. Development and production email credentials are configured. Links expire in 30 minutes, may be used once, and revoke sessions after reset. Resend sending-domain verification is required; no mailbox hosting or MX changes are needed just to send mail.

Email signup verification: new password accounts receive a six-digit OTP through Resend, with hashed storage, ten-minute expiry, five attempts, and server-side resend limits. Only the latest code is retained. Verification signs the user in; the temporary dashboard at /success additionally checks the database emailVerified field and provides logout. Google-verified emails skip this additional email-code step. Existing unverified email/password users must verify on their next login. Cookie-based last-login badges remember successful authentication and appear only on sign-in. These additions are included in the November 5, 2026 production release.

## Dashboard messaging: public routes and WhatsApp

Public routes added for the dashboard (docs/dashboard-technical-spec.md §6):

- `https://culio.co/l/<code>` (Next.js) opens a capture link. It records a scan in Convex through the public mutation `capture.redirects.scan` and redirects to `wa.me` or `sms:`. Demo-channel links show a short explanation page instead. No cookies or personal data are stored.
- `https://culio.co/widget.js?code=<code>&label=<text>` (Next.js) serves the website click-to-chat button, which links to `/l/<code>`.
- `<Convex site URL>/whatsapp/webhook` (Convex HTTP, GET handshake and POST events) receives Meta WhatsApp Cloud API events. Bodies over 256 KB are rejected. POSTs without a valid `X-Hub-Signature-256` get 401. Event processing is idempotent.

Convex environment variables for WhatsApp. None is set yet; without them, real WhatsApp is inactive and the webhook rejects every request:

- `MESSAGING_ENCRYPTION_KEY`: 32 random bytes, base64. It encrypts channel credentials (`channelSecrets`) and outbound webhook signing secrets. Use a different value per deployment, and never change it once credentials are stored.
- `META_APP_SECRET`: the Meta app secret, used to verify webhook signatures.
- `META_WEBHOOK_VERIFY_TOKEN`: any random string. Enter the same value in the Meta app's webhook settings.
- `META_GRAPH_VERSION`: optional, defaults to `v21.0`.
- Later, for embedded signup (A4.2): `META_APP_ID` and `META_CONFIG_ID`, plus `NEXT_PUBLIC_META_APP_ID` and `NEXT_PUBLIC_META_CONFIG_ID` in Vercel.
- Optional send-rate overrides: `SEND_RATE_WHATSAPP` and `SEND_RATE_SMS`.

## Domains: culio.co and app.culio.co

culio.co serves the marketing site (home, blog, roadmap, contact, terms, privacy). app.culio.co serves sign-in, sign-up, password recovery, email verification, onboarding, the dashboard, activation, billing return, team invites (/invite) and /admin. Capture links (/l, /o) and /widget.js work on both hosts so printed QR codes keep working. `src/proxy.ts` sends each path to its host (rules in `src/lib/host-routing.ts`); old /auth/* links redirect to the new paths. Both hosts are the same Vercel project.

The split is off until NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_APP_URL are both set and different. With it off (local dev, previews) every page is served from one host.

Turning it on in production:
1. Vercel: add app.culio.co to the project and create its DNS record.
2. Vercel Production env: NEXT_PUBLIC_SITE_URL=https://culio.co and NEXT_PUBLIC_APP_URL=https://app.culio.co, then redeploy.
3. Convex production: set SITE_URL=https://app.culio.co (auth base URL, Bachs return URLs, invite and email links all use it; new capture links will also use app.culio.co).
4. Google OAuth client: add https://app.culio.co/api/auth/callback/google as an authorized redirect URI and https://app.culio.co as a JavaScript origin.
5. Sessions are per host, so existing users sign in once more on app.culio.co.

Local development: set NEXT_PUBLIC_SITE_URL=http://localhost:3000 and NEXT_PUBLIC_APP_URL=http://app.localhost:3000 in .env.local, and Convex dev SITE_URL=http://app.localhost:3000. Open http://localhost:3000 for marketing and http://app.localhost:3000 for the app. `skipProxyUrlNormalize` is on in development only, because Next otherwise treats app.localhost and localhost as one host and the proxy's redirects loop.
