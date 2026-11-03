# Culio website deployment status

Repository: Culio-co/culio-waitlist, branch master.

Development backend: maker-foundry/culio-waitlist/tremendous-corgi-22.
Production backend: maker-foundry/culio-waitlist/useful-elk-304.

Email/password signup, auth sessions, protected /auth/success and Telegram signup alerts have been deployed and tested/configured in development. Social login, login form submission, password reset, OTP verification and stored terms acceptance remain unfinished.

Before production authentication works:
- Deploy this repository's Convex backend to the confirmed production deployment.
- Configure BETTER_AUTH_SECRET and SITE_URL for the actual live site on Convex production.
- Configure TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID on Convex production (never commit secrets).
- Configure NEXT_PUBLIC_CONVEX_URL and NEXT_PUBLIC_CONVEX_SITE_URL in Vercel Production with the production deployment's actual URLs from Convex Settings; cloud and HTTP action URLs are different.
- Configure NEXT_PUBLIC_SITE_URL to the live site origin.
- Retain the existing consent manager and lead integration settings.

Pushing website code to GitHub does not currently deploy the Convex backend automatically. Production must not use the development backend. Coordinated deployment automation is still pending Vercel access/configuration. No vercel.json automation was added to this repository.

Telegram messages contain user email addresses. They are sent server-side to the configured destinations, with a monotonically increasing signup number. Failed deliveries retry up to five attempts. As with external message APIs, ambiguous network failures can cause duplicate delivery.
