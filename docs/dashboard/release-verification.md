# Dashboard release verification

Use a local Convex deployment or a dedicated non-production workspace with both demo channels connected. Use synthetic contacts, a verified test owner, and a separate verified Agent account. Keep the website form, checkout, and live-provider checks on sandbox accounts.

## Automated checks

Run the four checks in [§9.1 of the technical spec](../dashboard-technical-spec.md#91-commands-all-must-pass-before-every-merge), plus the Convex deployment’s TypeScript check.

```sh
npm run lint
npx tsc --noEmit
npx tsc -p convex --noEmit
npx vitest run
node --experimental-strip-types --test tests/*.test.mjs
```

The 5,000-recipient test has a 10-minute timeout. On a slower development machine, run it in its own process and run the remaining Vitest files with `--exclude tests/campaigns-scale-integration.test.ts`.

| Gate | Coverage to run |
| --- | --- |
| G0 | `workspace-integration` verifies workspace bootstrap, membership, and tenant isolation. `tier-billing-integration` verifies checkout confirmation before and after signed payment. |
| G1 | `imports-integration` verifies duplicate and invalid counts, suppression, and idempotency. `messaging-integration`, `inbox-integration`, `channels-integration`, and `templates-integration` exercise demo sends, unread counts, channel state, and template approval. |
| G2 | `dashboard-gates-integration` creates a dynamic audience, approves a template, launches a demo Winback campaign, and follows replies through Inbox assignment and conversion to Home and campaign stats. It also redeems an Agent invitation, checks Billing and Settings permissions, and verifies a subsequent estimate excludes the contact who replied STOP. |
| G3 | `dashboard-gates-integration` follows a QR link through source and tag attribution, branching, assignment, and a next-day WhatsApp follow-up using an approved template. It checks the Starter activation limit, website form submission, and lead-source reporting. `billing-overview-integration` checks the SMS warning thresholds. |
| G4 | `whatsapp-integration`, `public-routes-integration`, and `hardening-integration` cover recorded WhatsApp fixtures and public routes. `campaigns-scale-integration` checks exact fan-out and counters for 5,000 demo recipients. |

## Browser walkthrough

Run the priority flows at 1280, 768, and 375 px. Confirm the primary controls stay visible, the page has no horizontal overflow, and dialogs can be opened and dismissed. Repeat the Inbox list-to-thread flow and the campaign builder using only the keyboard, including focus visibility, the Inbox Send control, returning from contact details, and advancing the campaign goal step.

1. Sign in with a verified test account that has completed onboarding. Open Home, confirm the setup checklist in a fresh workspace, and follow all 12 navigation links. Resume a completed sandbox checkout and dismiss the welcome dialog. In a separate session, verify a test account outside the workspace cannot access its records.
2. Create a contact and upload a 200-row CSV with 10 unique numbers, 188 duplicate rows, and 2 invalid rows. Confirm the review totals, import with Skip, and check the contacts. Verify the WhatsApp and SMS demo channels are connected. Approve a demo WhatsApp template, send it from Inbox, and simulate an inbound reply. Observe delivery status and the unread badge from another browser session.
3. Create a dynamic segment for customers whose last visit was over 60 days ago. Build, test-send, and launch a Winback campaign. Simulate a reply, check its campaign label, assign the thread, and record a conversion value. Check Home, campaign detail, and suppression in the next estimate after a STOP reply. Verify an invited Agent can use Inbox and sees the access restriction on Billing and Settings.
4. Create a QR code with a tag and assignee. Open its `/l/<code>` URL in an anonymous browser context, then simulate the prefilled WhatsApp message. Confirm the Inbox thread, contact tag, lead source, and assignment. Test and activate an automation that asks for the service, branches for a follow-up question, and uses an approved WhatsApp template when sending outside the 24-hour reply window. Check the run history and Lead sources report. In the Starter sandbox, activate a second automation and confirm the Upgrade dialog. Check the low-credit warning at 90% usage, the Current plan and Recommended badges, and the result of a sandbox website form submission.
5. Record the browser widths checked and the outcome of each priority flow. Use provider test credentials, when available, for a live send-and-reply check. Track the launch dependencies and any owner review items in the handoff. [Agent B handoff](sync-b.md)
