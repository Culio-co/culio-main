# Culio Dashboard — Technical Specification

Version 1.0 · 25 November 2026 · Target: the authenticated product (`/dashboard/**`) after the pivot to WhatsApp + SMS marketing, lead generation and customer enquiries for local businesses.

This document is the single source of truth for two AI coding agents (**Agent A** and **Agent B**) building the product in parallel. It converts the product/UX spec into architecture, data model, contracts, module specs, and two synchronized task tracks.

---

## 0. How to use this document

**Read order for an agent starting work**

1. §0–§6 in full (rules, current state, architecture, ownership, data model, shared contracts). These apply to both agents.
2. §7 module specs — read every module you own; skim modules you depend on.
3. §8 — your task track, the phase gates, and the sync protocol.
4. `docs/dashboard/sync-a.md` and `docs/dashboard/sync-b.md` (created in Phase 0) — the other agent's latest notes — at the start of every work session.

**Non-negotiable rules**

1. **Stay inside your ownership** (§3). Never edit a file the other agent owns, except through the change-request protocol in §8.5.
2. **The contracts in §4–§5 are frozen.** Table names, field names, helper signatures, error codes, route paths and deep links may only change through a logged contract change (§8.5).
3. **Every Convex function that touches tenant data takes `businessId` and calls `requireMember` / `requirePermission` first.** No exceptions; a tenant-isolation test accompanies every public function module (§9).
4. **All outbound customer messages go through `enqueueMessage`** (§5.6). Nothing else may call a provider.
5. **Do not touch**: `convex/betterAuth/**` (packaged schema), `src/app/(routes)/**`, `src/app/admin/**`, `src/app/(auth)/**`, `src/sections/**`, blog and admin code, and the existing onboarding screens (except the one additive handoff task B0.6).
6. **Never deploy to production and never merge to `master` yourself.** Each piece of work goes on its own branch cut from `master` and lands through a pull request into `master`, which the user reviews and merges (§8.5). Merging to `master` auto-deploys the frontend *and* the Convex schema and functions to production (see `DEPLOYMENT.md`), so every pull request must be production-safe: additive schema only, no crons that do work and no public endpoints before their feature is ready, and every new public Convex function behind `requireMember` / `requirePermission`.
7. **Schema changes are additive only.** Existing tables (`billing*`, `onboarding`, `blog*`, `signup*`, `agentPreviewUsage`) keep their current shape; new fields on them must be `v.optional`.
8. **The product must be fully usable without real provider credentials** through the demo channel (§5.7). Real WhatsApp/SMS adapters are Phase 4.
9. Follow the existing code conventions: TypeScript strict, Tailwind v4 tokens from `src/app/globals.css`, shadcn "base-lyra" components in `src/components/ui`, Tabler icons, the default `Button` variant for primary CTAs (`DESIGN.md`), `ConvexError` for user-facing failures.
10. A task is done only when its acceptance criteria pass **and** `npm run lint`, `npx tsc --noEmit`, `npx vitest run` and the relevant `node --test` files are green.

---

## 1. Scope and current state

### 1.1 What exists in the repository today (verified)

| Area | State |
| --- | --- |
| Framework | Next.js 16.1.6 App Router, React 19.2, TypeScript 5, Tailwind v4, shadcn (base-lyra on `@base-ui/react`), Tabler icons, `motion`, `recharts`, `sonner`, `vaul`, `cmdk`, `react-resizable-panels`, `zod` 4, `date-fns` 4, `libphonenumber-js`. |
| Backend | Convex 1.32 (`convex/`), queries/mutations/actions, scheduler, crons, HTTP router. `convex/_generated/**` is committed. |
| Auth | Better Auth 1.6 through `@convex-dev/better-auth` (component `betterAuth`). Email+password with 6-digit OTP verification, Google/Microsoft social. `authComponent.getAuthUser(ctx)` returns the user; user ids are **strings**. Server helpers in `src/lib/auth-server.ts` (`fetchAuthQuery`, `fetchAuthMutation`, `fetchAuthAction`, `isAuthenticated`), guards in `src/lib/require-verified-user.ts` and `src/lib/require-paid-user.ts`. |
| Billing | Bachs (`@bachs/sdk`), tables `billing`, `billingCheckouts`, `billingPayments`, `billingEvents`, `billingFreeTests`, **keyed by `userId`**. One paid product ("Culio": USD 49/mo or 468/yr subscription; GHS 299/mo or 2,868/yr one-time MoMo prepaid). `api.billing.getMine` returns `BillingSummary` (`plan` is `free`, `culio` or `enterprise`; plus `hasAccess`, …). Signed webhook at Convex `/bachs/webhook`. Details in `docs/billing.md`. |
| Onboarding | `/onboarding` (4 steps) persists to the `onboarding` table: `businessName`, `branches`, `country`, `city`, `phone`, `phoneCountry`, `currentStep`, `completedAt?`. Business **category, subcategory, website and socials live only in `sessionStorage`** (`workspace-preview-store.ts`). The last step is the pre-pivot "agent design" preview. |
| Dashboard | `/dashboard` renders `src/components/onboarding/dashboard-page.tsx`, a placeholder for the pre-pivot AI-agent product. It is replaced by this spec. `PlanWelcome` (shown on `/dashboard?welcome=<ref>` after checkout) must keep working. |
| AI | Mastra + OpenRouter, server-only `OPENROUTER_API_KEY` in the Next.js environment; pattern in `src/app/api/onboarding/agent-preview/route.ts` (reserve quota in Convex, then stream from a Next route). Model constant in `src/mastra/agents/agent-preview.ts`. |
| Email | Resend via `fetch` in Convex actions (`convex/authEmails.ts`), env `RESEND_API_KEY`, `RESEND_FROM`. |
| Tests | `vitest` + `convex-test` for `tests/*-integration.test.ts`; `node --experimental-strip-types --test tests/*.test.mjs` for pure libs. |
| Global CSS quirk | `<body>` has `select-none`. The dashboard layout must re-enable selection (`select-text`). |

### 1.2 In scope

Everything under "Home, Inbox, Contacts, Segments, Campaigns, Automations, Templates, Analytics, Channels, Integrations, Settings, Billing", plus dialogs, empty/error states, responsive behaviour, multi-tenant workspaces, roles, plan entitlements, the messaging engine, the demo channel, and real WhatsApp/SMS adapters.

### 1.3 Out of scope

Public landing pages, blog, admin, auth screens, redesigning onboarding, native mobile apps, A/B testing, Instagram DM API, POS/Shopify/HubSpot/Stripe/calendar integrations (rendered as "Coming soon" cards), browser push notifications.

### 1.4 Onboarding → dashboard handoff

Onboarding is treated as an upstream system. The dashboard never assumes more than the `onboarding` row and tolerates missing data:

- On first visit to `/dashboard`, `api.workspace.mutations.bootstrap` creates the user's `businesses` row, owner membership, default branch, default settings, usage row and the demo channel **from the `onboarding` row** (idempotent). A user with no `onboarding` row and no membership is redirected to `/onboarding`; an invited member with no onboarding row goes straight to the business they joined.
- Optional handoff fields (added to `onboarding` as `v.optional`, task B0.6): `industry`, `subcategory`, `website`, `socials`, `mainGoal`, `channelChoice`, `firstTemplateKey`, `timezone`. If onboarding persists them, bootstrap copies them; if not, the Home setup checklist (§7.1) collects what is missing.
- `mainGoal` personalises Home recommendations and default templates; `firstTemplateKey` pre-creates a draft campaign from that system template.

> **Open decision D1 (§11):** the onboarding flow in this repository does not yet persist industry/goal/channel/contacts/first-template. B0.6 persists industry, subcategory, website and socials from the existing steps without changing the UI. Anything else from the product spec's onboarding steps 3–7 is covered inside the dashboard by the setup checklist.

---

## 2. Architecture

### 2.1 System overview

```
Browser (Next.js client components)
  │  convex/react useQuery / useMutation (realtime, websocket)        Next route handlers
  │                                                                    ├─ /api/dashboard/ai/*  (OpenRouter via Mastra)
  ▼                                                                    ├─ /l/[code]  (capture-link redirect)
Convex deployment                                                      └─ /o/[token] (opt-out page)
  ├─ core/        tenancy · permissions · contacts & conversations invariants · events & rollups · usage
  ├─ messaging/   enqueueMessage → deliver action → provider adapter (demo | meta_cloud | sms:<provider>)
  │               inbound + status webhooks (convex/http.ts) → receive → conversation + automations
  ├─ domain modules: contacts, imports, inbox, segments, templates, campaigns, automations,
  │               capture, integrations, analytics, home, workspace, plans, notifications, search, demo
  ├─ scheduler + crons: campaign fan-out, automation waits, SLA checks, scheduled sends, rollups
  └─ existing: auth (Better Auth), billing (Bachs), onboarding, blog, admin
External: Meta WhatsApp Cloud API · SMS provider · Resend · Bachs · OpenRouter
```

### 2.2 Key decisions

| # | Decision | Rationale |
| --- | --- | --- |
| K1 | **Tenant = `businesses` row.** Users join through `businessMembers` with a role. Every tenant table carries `businessId` and every index starts with it. | Product needs teams, roles, branches, business switcher. |
| K2 | **Billing stays per user** (existing tables untouched). A business's plan is derived from its **owner's** billing row through `getEntitlements` (§5.3). | No migration of delicate, already-validated billing code. |
| K3 | **`businessId` is an explicit argument** of every public function; the client gets it from `WorkspaceProvider`. The active business is stored in `userState.activeBusinessId`. | Reactive, cacheable, testable; no hidden server session state. |
| K4 | **Realtime by default**: dashboard screens are client components using `useQuery`; server components only guard and preload. | Inbox and delivery statuses must update live. |
| K5 | **One conversation per (business, contact)**; messages carry their own `channelType`. | Unified thread; composer can switch WhatsApp/SMS. |
| K6 | **Single send choke point** `enqueueMessage` → enforces consent, opt-out, WhatsApp 24-hour window, template approval, quiet hours, credits, plan. | Compliance cannot be bypassed by any module. |
| K7 | **Provider adapters behind one interface**, with a first-class **demo provider** that simulates delivery receipts and customer replies. | Product is demoable and testable end to end without Meta/SMS credentials. |
| K8 | **Event log + incremental rollups**: every meaningful action calls `recordEvent`, which appends to `events` and increments `statsDaily`. Analytics never scans raw messages. | Convex has no `GROUP BY`/`COUNT`; dashboards must be O(days). |
| K9 | **Sharded counters** for hot aggregates (`statsDaily.shard`, `entityStatShards`). Never increment a counter on a single hot document (campaign, business) from high-volume mutations. | Avoids optimistic-concurrency retries during campaign fan-out. |
| K10 | **Long work = chains of small scheduled mutations/actions** (imports, segment evaluation, campaign fan-out, automation steps). Page size ≤ 200 documents per transaction. | Convex transactions are bounded in time, reads and writes. Check current limits in the Convex docs before tuning. |
| K11 | **Automations run a published snapshot** of the flow graph; edits never affect in-flight runs. Waits use the scheduler with a per-run token to ignore stale wake-ups. | Deterministic runs. |
| K12 | **Entitlements enforced on the server**; the client only mirrors them for UI. Limit violations throw `PLAN_LIMIT`, which the client turns into the Upgrade modal. | One gating mechanism for every module. |
| K13 | **Secrets** (provider tokens) live in `channelSecrets`, encrypted with `MESSAGING_ENCRYPTION_KEY` (AES-GCM, WebCrypto), read only by internal functions. | Never reachable from a public query. |
| K14 | **AI helpers** reuse the existing Next-route + Mastra + OpenRouter pattern with a Convex quota reservation (`aiUsage`). AI output is always a suggestion the user edits; it never sends anything by itself. | Consistent with the current implementation and cost control. |

### 2.3 New dependencies

Installed once by Agent A in task A0.0 (so nobody else touches `package.json` afterwards):

| Package | Used for |
| --- | --- |
| `@tanstack/react-table` | Data tables (contacts, campaigns, automations, analytics). |
| `@tanstack/react-virtual` | Virtualised conversation/message/contact lists. |
| `@xyflow/react` | Automation visual flow builder. |
| `papaparse`, `@types/papaparse` | CSV parsing for import preview and server-side parsing. |
| `qrcode`, `@types/qrcode` | QR PNG/SVG generation. |
| `react-hook-form`, `@hookform/resolvers` | Forms with more than three fields (with `zod`). |

Any further dependency requires a contract change request (§8.5). Missing shadcn components are added by Agent B with the shadcn CLI.

### 2.4 Conventions

- **Convex layout**: one folder per domain: `convex/<domain>/{queries,mutations,actions,internal,lib}.ts`. Public functions are `api.<domain>.<file>.<name>`. `lib.ts` holds plain TypeScript helpers taking `ctx`; **cross-domain calls use `lib.ts` helpers inside the same transaction, not `ctx.runMutation`**.
- **Cross-domain data access**: any module may *read* any tenant table through indexes. A module may *write* only its own tables; writing another domain's table goes through that domain's `lib.ts` helper.
- **Argument and return validators** on every public function. Paginated lists use Convex `paginationOptsValidator` and `usePaginatedQuery` (page size 25–50).
- **Errors**: `throw new ConvexError({ code, message, ...details })` (§5.9). Messages are plain language, shown to users as-is.
- **Time**: all timestamps are epoch milliseconds (`number`). Calendar days are `YYYY-MM-DD` strings in the business time zone, derived with `Intl.DateTimeFormat("en-CA", { timeZone })`.
- **Phones**: stored E.164; normalised with `libphonenumber-js` using the business country as default region (`convex/lib/phone.ts`, reuse the approach of `businessPhone` in `convex/lib/regionalPricing.ts`).
- **Money**: integer minor units + ISO currency code.
- **Client data hooks**: `useWorkspaceQuery(fn, args)` (kit, §5.10) injects `businessId` and passes `"skip"` until Convex auth is ready. Never call tenant queries before `useConvexAuth().isAuthenticated`.
- **Mutations from the client** use `useMutation`; wrap calls with `runAction()` from the kit, which toasts `message` and opens the Upgrade modal on `PLAN_LIMIT`.
- **Styling**: use theme tokens (`bg-background`, `text-muted-foreground`, `border-border`, `text-primary`…), not hard-coded hex. Primary accent is the existing orange `--primary`.
- **Accessibility**: every interactive element keyboard reachable, visible focus, labelled; dialogs trap focus; status is never conveyed by colour alone.

---

## 3. Repository layout and ownership

### 3.1 Target tree (new files only)

```
convex/
  schema.ts                      # A (composition, append-only after G0)
  schema/{_shared,tenancy,contacts,messaging,templates,segments,campaigns,automations,capture,analytics,platform}.ts
  core/{tenancy,permissions,contacts,conversations,events,usage}.ts          # A — the kernel
  lib/{phone,sms,rates,crypto,time,ids,errors}.ts                             # A
  messaging/{lib,internal,inbound,status,scheduled,providers/*}.ts            # A
  channels/ templates/ segments/ campaigns/ automations/ capture/ integrations/   # A
  http.ts  crons.ts                                                           # A (composition)
  workspace/ contacts/ imports/ inbox/ tasks/ home/ analytics/ notifications/ plans/ search/ demo/   # B
src/
  app/dashboard/layout.tsx, page.tsx                                          # B
  app/dashboard/{inbox,contacts,analytics,billing}/**                         # B
  app/dashboard/settings/**            (except settings/api/**)               # B
  app/dashboard/{segments,campaigns,automations,templates,channels,integrations}/**   # A
  app/dashboard/settings/api/**                                               # A
  app/invite/[token]/**                                                       # B
  app/l/[code]/route.ts, app/o/[token]/**, app/widget.js/route.ts             # A
  app/api/dashboard/ai/compose/route.ts                                       # A
  app/api/dashboard/ai/inbox/route.ts                                         # B
  components/dashboard/kit/**          shell/**  workspace/**                 # B
  components/dashboard/{contacts,inbox,home,analytics,settings,billing}/**    # B
  components/dashboard/{messaging,segments,campaigns,automations,templates,channels,integrations}/**   # A
  components/ui/**                                                            # B (A requests additions)
  lib/dashboard/{nav,deep-links,format}.ts                                    # B
tests/
  helpers/workspace.ts                                                        # A
  <domain>-integration.test.ts, <lib>.test.mjs                                # owner of the domain
docs/dashboard/{sync-a.md,sync-b.md}                                          # A writes sync-a, B writes sync-b
```

### 3.2 Ownership table

| Domain | Owner | Convex | UI |
| --- | --- | --- | --- |
| Schema composition, kernel, shared libs, test helpers | **A** | `schema.ts`, `core/**`, `lib/**` | — |
| Messaging engine, providers, webhooks | **A** | `messaging/**`, `http.ts` | `components/dashboard/messaging/**` (bubbles, phone preview, delivery state) |
| Channels, QR codes, capture links, widget | **A** | `channels/**`, `capture/**` | `/dashboard/channels/**` |
| Templates | **A** | `templates/**` | `/dashboard/templates/**` |
| Segments | **A** | `segments/**` | `/dashboard/segments/**` |
| Campaigns | **A** | `campaigns/**` | `/dashboard/campaigns/**` |
| Automations | **A** | `automations/**` | `/dashboard/automations/**` |
| Integrations, API keys, outbound webhooks | **A** | `integrations/**` | `/dashboard/integrations/**`, `/dashboard/settings/api/**` |
| App shell, navigation, UI kit, global create/search, notifications | **B** | `notifications/**`, `search/**` | `components/dashboard/{kit,shell}/**`, `app/dashboard/layout.tsx` |
| Workspace: bootstrap, members, invites, branches, settings, custom fields, audit log | **B** | `workspace/**` | `/dashboard/settings/**`, `/invite/[token]` |
| Contacts, tags, notes, tasks, import | **B** | `contacts/**`, `imports/**`, `tasks/**` | `/dashboard/contacts/**` |
| Inbox | **B** | `inbox/**` | `/dashboard/inbox/**` |
| Home | **B** | `home/**` | `/dashboard` |
| Analytics | **B** | `analytics/**` | `/dashboard/analytics/**` |
| Plans, entitlements, billing UI, credits, usage banners | **B** | `plans/**`, existing `billing.ts`, `bachs.ts` (minimal, careful edits) | `/dashboard/billing/**`, Upgrade modal |
| Demo seed orchestration | **B** | `demo/**` (calls each domain's `seedDemo` helper) | — |

**Schema file ownership after G0**: A creates every schema file in A0.1 exactly as written in §4. Afterwards `tenancy.ts`, `contacts.ts`, `platform.ts` belong to B; all others to A. `convex/schema.ts` only spreads the per-domain exports and is not edited again.

**Conversation field ownership**: the kernel (A) owns creation and the message-derived fields (`lastMessage*`, `lastChannel`, `unreadCount` increments, `lastInboundAt`, `waWindowExpiresAt`, `needsReply`, `slaDueAt`, `firstInboundAt`). Inbox (B) owns workflow fields (`status`, `assigneeUserId`, `followUpAt`, `leadTemperature`, `convertedAt`, `closedAt`, unread reset, `firstResponseAt`).

---

## 4. Data model

All tables below are new. `lit(...)` is a helper producing a union of string literals (the typing shown is a sketch — make sure `Infer<>` yields the literal union). `v.record` keys must be plain ASCII identifiers: validate custom field keys, automation `saveAs` names and stat keys accordingly, and never use user-supplied text such as CSV headers as record keys. `userId` is `v.string()` (Better Auth id), matching existing tables. Every table also has Convex's `_id` and `_creationTime`.

```ts
// convex/schema/_shared.ts
import { v } from "convex/values";
export const lit = <T extends string>(...values: [T, ...T[]]) =>
  v.union(...values.map(value => v.literal(value))) as unknown as ReturnType<typeof v.literal<T>>; // keep literal inference
export const userId = v.string();
export const nullableUserId = v.union(v.string(), v.null());
export const channelType = lit("whatsapp", "sms");
export const role = lit("owner", "admin", "marketer", "agent", "analyst");
export const consentStatus = lit("granted", "service_only", "unknown", "do_not_message");
export const leadSource = lit("manual", "import", "qr", "whatsapp_link", "website", "instagram",
  "google_business", "ads", "referral", "api", "inbound", "sample");
export const lifecycleStage = lit("new_lead", "lead", "customer", "vip", "at_risk", "inactive");
export const leadTemperature = lit("hot", "warm", "cold");
export const purpose = lit("marketing", "service");
export const failureReason = lit("invalid_number", "opted_out", "no_consent", "whatsapp_unavailable",
  "template_not_approved", "window_closed", "insufficient_credits", "channel_disconnected",
  "plan_limit", "contact_deleted", "cancelled", "provider_error");
export const campaignGoal = lit("promo", "winback", "appointment_reminder", "enquiry_follow_up",
  "review_request", "referral_request", "event_invite", "announcement");
export const fieldValue = v.union(v.string(), v.number(), v.boolean(), v.null());
```

### 4.1 Tenancy — `convex/schema/tenancy.ts`

```ts
businesses: defineTable({
  ownerUserId: userId, name: v.string(), industry: v.optional(v.string()), subcategory: v.optional(v.string()),
  country: v.string(), city: v.string(), timezone: v.string(), currency: v.string(),
  phone: v.optional(v.string()), website: v.optional(v.string()),
  socials: v.optional(v.record(v.string(), v.string())),
  logoStorageId: v.optional(v.id("_storage")), brandColor: v.optional(v.string()),
  mainGoal: v.optional(lit("winback", "leads", "promos", "reminders", "enquiries", "reviews")),
  trialEndsAt: v.number(), sampleDataLoaded: v.boolean(),
  setupDismissedAt: v.optional(v.number()), welcomeSeenAt: v.optional(v.number()),
  createdAt: v.number(), updatedAt: v.number(),
}).index("by_owner", ["ownerUserId"]),

businessMembers: defineTable({
  businessId: v.id("businesses"), userId, role, name: v.string(), email: v.string(),
  status: lit("active", "removed"), branchIds: v.array(v.id("branches")),
  createdAt: v.number(), removedAt: v.optional(v.number()),
}).index("by_user", ["userId", "status"]).index("by_business", ["businessId", "status"])
  .index("by_business_user", ["businessId", "userId"]),

invites: defineTable({
  businessId: v.id("businesses"), email: v.string(), role, tokenHash: v.string(), invitedBy: userId,
  status: lit("pending", "accepted", "revoked", "expired"), expiresAt: v.number(),
  createdAt: v.number(), acceptedAt: v.optional(v.number()),
}).index("by_token", ["tokenHash"]).index("by_business", ["businessId", "status"]),

branches: defineTable({
  businessId: v.id("businesses"), name: v.string(), address: v.optional(v.string()), phone: v.optional(v.string()),
  openingHours: v.optional(v.array(v.object({ day: v.number(), open: v.string(), close: v.string(), closed: v.boolean() }))),
  defaultWhatsappChannelId: v.optional(v.id("channels")), defaultSmsChannelId: v.optional(v.id("channels")),
  isDefault: v.boolean(), archivedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_business", ["businessId"]),

userState: defineTable({ userId, activeBusinessId: v.optional(v.id("businesses")),
  notificationsSeenAt: v.optional(v.number()) }).index("by_user", ["userId"]),

businessSettings: defineTable({
  businessId: v.id("businesses"),
  messaging: v.object({
    sendWindowStart: v.string(), sendWindowEnd: v.string(),          // "08:00" – "20:00", business tz
    quietHoursEnabled: v.boolean(), timezoneMode: lit("business", "contact"),
    defaultOptOutText: v.string(), language: v.string(), followUpSlaMinutes: v.number(),
    autoAssign: v.object({ mode: lit("none", "round_robin", "branch"), memberUserIds: v.array(userId), cursor: v.number() }),
    requireCampaignApproval: v.boolean(), pauseAutomationOnAgentReply: v.boolean(),
  }),
  consent: v.object({
    optOutKeywords: v.array(v.string()),                              // default STOP, UNSUBSCRIBE, NO, CANCEL
    consentSources: v.array(v.string()), marketingRequiresExplicitConsent: v.boolean(),
    doubleOptIn: v.boolean(), importRequiresConsent: v.boolean(),
  }),
  updatedAt: v.number(),
}).index("by_business", ["businessId"]),

customFields: defineTable({
  businessId: v.id("businesses"), key: v.string(), label: v.string(),
  type: lit("text", "number", "date", "select", "boolean"), options: v.optional(v.array(v.string())),
  archivedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_business", ["businessId"]),

auditLog: defineTable({
  businessId: v.id("businesses"), actorType: lit("user", "system", "automation", "api"), actorUserId: v.optional(userId),
  action: v.string(), entityType: v.string(), entityId: v.optional(v.string()), summary: v.string(),
  metadata: v.optional(v.any()), at: v.number(),
}).index("by_business_time", ["businessId", "at"]).index("by_business_entity", ["businessId", "entityType", "at"]),
```

### 4.2 Contacts — `convex/schema/contacts.ts`

```ts
contacts: defineTable({
  businessId: v.id("businesses"), phone: v.string(), phoneCountry: v.optional(v.string()),
  firstName: v.optional(v.string()), lastName: v.optional(v.string()), email: v.optional(v.string()),
  searchText: v.string(),                                           // lower-case "first last phone email"
  whatsapp: lit("unknown", "yes", "no"), sms: lit("unknown", "yes", "no"),
  tagIds: v.array(v.id("tags")),                                    // denormalised; contactTags is the lookup
  lifecycleStage, leadTemperature: v.optional(leadTemperature),
  ownerUserId: nullableUserId, branchId: v.optional(v.id("branches")),
  source: leadSource, sourceDetail: v.optional(v.string()),         // capture link id, import id, campaign id …
  consent: v.object({ status: consentStatus, source: v.optional(v.string()), capturedAt: v.optional(v.number()) }),
  optOut: v.object({ whatsapp: v.optional(v.number()), sms: v.optional(v.number()) }),
  preferredService: v.optional(v.string()), birthday: v.optional(v.string()),   // "MM-DD"
  lastVisitAt: v.optional(v.number()), lastInteractionAt: v.optional(v.number()), lastInboundAt: v.optional(v.number()),
  lastCampaignId: v.optional(v.id("campaigns")), lastCampaignAt: v.optional(v.number()),
  customFields: v.record(v.string(), fieldValue),
  isSample: v.boolean(), deletedAt: v.optional(v.number()), createdAt: v.number(), updatedAt: v.number(),
}).index("by_business_phone", ["businessId", "phone"])
  .index("by_business_setup", ["businessId", "isSample", "deletedAt"])
  .index("by_business_created", ["businessId", "createdAt"])
  .index("by_business_interaction", ["businessId", "lastInteractionAt"])
  .index("by_business_lifecycle", ["businessId", "lifecycleStage"])
  .index("by_business_owner", ["businessId", "ownerUserId"])
  .index("by_business_source", ["businessId", "source"])
  .searchIndex("search", { searchField: "searchText", filterFields: ["businessId"] }),

tags: defineTable({ businessId: v.id("businesses"), name: v.string(), color: v.string(),
  contactCount: v.number(), createdAt: v.number() }).index("by_business_name", ["businessId", "name"]),
contactTags: defineTable({ businessId: v.id("businesses"), contactId: v.id("contacts"), tagId: v.id("tags") })
  .index("by_tag", ["tagId"]).index("by_contact", ["contactId"]),

contactNotes: defineTable({ businessId: v.id("businesses"), contactId: v.id("contacts"), authorUserId: userId,
  body: v.string(), createdAt: v.number() }).index("by_contact", ["contactId", "createdAt"]),

tasks: defineTable({
  businessId: v.id("businesses"), type: lit("follow_up", "task"), title: v.string(), note: v.optional(v.string()),
  contactId: v.optional(v.id("contacts")), conversationId: v.optional(v.id("conversations")),
  assigneeUserId: userId, dueAt: v.number(), status: lit("open", "done"),
  createdBy: v.union(userId, v.literal("automation")), completedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_business_status_due", ["businessId", "status", "dueAt"])
  .index("by_assignee_status_due", ["businessId", "assigneeUserId", "status", "dueAt"])
  .index("by_contact", ["contactId"]).index("by_conversation", ["conversationId"]),

imports: defineTable({
  businessId: v.id("businesses"), createdBy: userId, fileStorageId: v.id("_storage"), fileName: v.string(),
  status: lit("uploaded", "parsing", "mapping", "analyzing", "ready", "importing", "completed", "failed", "cancelled"),
  headers: v.array(v.string()),
  mapping: v.array(v.object({ column: v.number(), field: v.string() })),          // column index → field key
  consentChoice: v.optional(consentStatus), tagIds: v.array(v.id("tags")),
  duplicateStrategy: lit("skip", "update", "overwrite"),
  counts: v.object({ total: v.number(), valid: v.number(), invalid: v.number(), duplicatesInFile: v.number(),
    duplicatesExisting: v.number(), noConsent: v.number(), optedOut: v.number(),
    imported: v.number(), updated: v.number(), skipped: v.number() }),
  error: v.optional(v.string()), createdAt: v.number(), completedAt: v.optional(v.number()),
}).index("by_business", ["businessId", "createdAt"]),
importRows: defineTable({
  importId: v.id("imports"), rowIndex: v.number(), cells: v.array(v.string()), phone: v.optional(v.string()),   // cells align with imports.headers
  status: lit("pending", "valid", "invalid", "duplicate_in_file", "duplicate_existing", "opted_out", "imported", "updated", "skipped"),
  reason: v.optional(v.string()),
}).index("by_import_status", ["importId", "status"]).index("by_import_row", ["importId", "rowIndex"])
  .index("by_import_phone", ["importId", "phone"]),

consentEvents: defineTable({
  businessId: v.id("businesses"), contactId: v.optional(v.id("contacts")), phone: v.string(),
  from: v.optional(consentStatus), to: consentStatus, channel: v.optional(channelType),
  source: v.string(), actorType: lit("user", "system", "customer", "import", "api"), actorUserId: v.optional(userId),
  at: v.number(),
}).index("by_business_time", ["businessId", "at"]).index("by_contact", ["contactId", "at"]),

suppressions: defineTable({
  businessId: v.id("businesses"), phone: v.string(), channel: lit("all", "whatsapp", "sms"),
  reason: lit("keyword", "link", "manual", "import", "complaint", "invalid"),
  sourceMessageId: v.optional(v.id("messages")), createdBy: v.optional(userId), createdAt: v.number(),
}).index("by_business_phone", ["businessId", "phone"]).index("by_business_time", ["businessId", "createdAt"]),
```

### 4.3 Messaging — `convex/schema/messaging.ts`

```ts
channels: defineTable({
  businessId: v.id("businesses"), type: channelType, provider: v.string(),         // "demo" | "meta_cloud" | "sms:<name>"
  status: lit("not_started", "in_progress", "pending", "connected", "needs_action", "disconnected", "failed"),
  setupStep: v.number(), displayName: v.string(),
  phoneNumber: v.optional(v.string()), senderId: v.optional(v.string()), country: v.optional(v.string()),
  capabilities: v.object({ twoWay: v.boolean(), media: v.boolean(), templates: v.boolean() }),
  wabaId: v.optional(v.string()), phoneNumberId: v.optional(v.string()), metaBusinessId: v.optional(v.string()),
  qualityRating: v.optional(v.string()), messagingTier: v.optional(v.string()),
  lastActivityAt: v.optional(v.number()), lastError: v.optional(v.string()),
  branchId: v.optional(v.id("branches")), isDefault: v.boolean(), createdAt: v.number(), updatedAt: v.number(),
}).index("by_business_type", ["businessId", "type"]).index("by_phone_number_id", ["phoneNumberId"])
  .index("by_provider_number", ["provider", "phoneNumber"]),
channelSecrets: defineTable({ channelId: v.id("channels"), businessId: v.id("businesses"),
  ciphertext: v.string(), iv: v.string(), updatedAt: v.number() }).index("by_channel", ["channelId"]),

conversations: defineTable({
  businessId: v.id("businesses"), contactId: v.id("contacts"),
  status: lit("open", "waiting_on_customer", "converted", "closed", "spam"),
  assigneeUserId: nullableUserId, branchId: v.optional(v.id("branches")),
  lastMessageAt: v.number(), lastMessagePreview: v.string(),
  lastMessageDirection: lit("inbound", "outbound", "internal"), lastChannel: channelType,
  unreadCount: v.number(), needsReply: v.boolean(), slaDueAt: v.optional(v.number()),
  firstInboundAt: v.optional(v.number()), lastInboundAt: v.optional(v.number()),
  firstResponseAt: v.optional(v.number()), waWindowExpiresAt: v.optional(v.number()),
  followUpAt: v.optional(v.number()), leadTemperature: v.optional(leadTemperature),
  sourceCampaignId: v.optional(v.id("campaigns")), sourceCaptureLinkId: v.optional(v.id("captureLinks")),
  activeAutomationRunId: v.optional(v.id("automationRuns")),
  convertedAt: v.optional(v.number()), closedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_business_contact", ["businessId", "contactId"])
  .index("by_business_last", ["businessId", "lastMessageAt"])
  .index("by_business_status_last", ["businessId", "status", "lastMessageAt"])
  .index("by_business_assignee_last", ["businessId", "assigneeUserId", "lastMessageAt"])
  .index("by_business_needs_reply", ["businessId", "needsReply", "slaDueAt"])
  .index("by_business_follow_up", ["businessId", "followUpAt"]),

messages: defineTable({
  businessId: v.id("businesses"), conversationId: v.id("conversations"), contactId: v.id("contacts"),
  channelId: v.optional(v.id("channels")), channelType: v.optional(channelType),     // undefined for internal notes
  direction: lit("inbound", "outbound", "internal"), kind: lit("text", "template", "media", "note", "system"),
  body: v.string(),
  media: v.optional(v.object({ storageId: v.id("_storage"), mimeType: v.string(), fileName: v.optional(v.string()) })),
  templateId: v.optional(v.id("templates")), templateVars: v.optional(v.record(v.string(), v.string())),
  purpose: v.optional(purpose),
  status: lit("queued", "sending", "sent", "delivered", "read", "failed", "received", "note"),
  failureReason: v.optional(failureReason), failureDetail: v.optional(v.string()), attempts: v.number(),
  providerMessageId: v.optional(v.string()),
  sourceType: lit("agent", "campaign", "automation", "api", "system", "customer"),
  sentByUserId: v.optional(userId), campaignId: v.optional(v.id("campaigns")),
  automationId: v.optional(v.id("automations")), automationRunId: v.optional(v.id("automationRuns")),
  smsSegments: v.optional(v.number()), costMinor: v.optional(v.number()), costCurrency: v.optional(v.string()),
  scheduledFor: v.optional(v.number()), sentAt: v.optional(v.number()), deliveredAt: v.optional(v.number()),
  readAt: v.optional(v.number()), failedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_conversation", ["conversationId", "createdAt"])
  .index("by_provider_message", ["providerMessageId"])
  .index("by_campaign", ["campaignId", "status"])
  .index("by_business_status", ["businessId", "status", "createdAt"]),

savedReplies: defineTable({ businessId: v.id("businesses"), title: v.string(), body: v.string(),
  shortcut: v.optional(v.string()), createdBy: userId, createdAt: v.number() }).index("by_business", ["businessId"]),
webhookEvents: defineTable({ provider: v.string(), eventId: v.string(), receivedAt: v.number() })
  .index("by_event", ["provider", "eventId"]),                       // idempotency, like billingEvents
```

### 4.4 Templates, segments, campaigns

```ts
// convex/schema/templates.ts
templates: defineTable({
  businessId: v.id("businesses"), name: v.string(), systemKey: v.optional(v.string()),
  category: v.string(),                               // campaignGoal values + lead_qualification, quote_request, admissions,
                                                      // payment_reminder, post_service, birthday
  industry: v.optional(v.string()), bestFor: v.optional(v.string()),
  channel: lit("whatsapp", "sms", "both"), language: v.string(),
  body: v.string(), smsBody: v.optional(v.string()), variables: v.array(v.string()),
  buttons: v.array(v.object({ type: lit("quick_reply", "url", "call"), text: v.string(), value: v.optional(v.string()) })),
  footer: v.optional(v.string()), headerMediaStorageId: v.optional(v.id("_storage")),
  waCategory: v.optional(lit("marketing", "utility")),
  status: lit("draft", "submitted", "approved", "rejected", "archived"),
  rejectionReason: v.optional(v.string()), providerTemplateId: v.optional(v.string()),
  providerTemplateName: v.optional(v.string()), submittedAt: v.optional(v.number()),
  lastUsedAt: v.optional(v.number()), createdBy: v.union(userId, v.literal("system")),
  createdAt: v.number(), updatedAt: v.number(),
}).index("by_business_status", ["businessId", "status"]).index("by_business_channel", ["businessId", "channel"])
  .index("by_provider_template", ["providerTemplateId"]).index("by_business_system_key", ["businessId", "systemKey"])
  .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),

// convex/schema/segments.ts
const rule = v.object({ field: v.string(), op: v.string(), value: v.optional(v.any()) });
segments: defineTable({
  businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()),
  type: lit("dynamic", "static"),
  rules: v.object({ match: lit("all", "any"), include: v.array(rule), exclude: v.array(rule) }),
  contactCount: v.number(), countStatus: lit("fresh", "computing", "stale"), countUpdatedAt: v.optional(v.number()),
  systemKey: v.optional(v.string()), lastUsedAt: v.optional(v.number()),
  createdBy: v.union(userId, v.literal("system")), archivedAt: v.optional(v.number()),
  createdAt: v.number(), updatedAt: v.number(),
}).index("by_business", ["businessId", "createdAt"])
  .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
segmentMembers: defineTable({ businessId: v.id("businesses"), segmentId: v.id("segments"), contactId: v.id("contacts") })
  .index("by_segment", ["segmentId"]).index("by_segment_contact", ["segmentId", "contactId"]).index("by_contact", ["contactId"]),

// convex/schema/campaigns.ts
campaigns: defineTable({
  businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()), goal: campaignGoal,
  status: lit("draft", "pending_approval", "scheduled", "running", "completed", "failed", "cancelled"),
  builderStep: v.number(),
  audience: v.object({ type: lit("segment", "contacts", "upload"), segmentId: v.optional(v.id("segments")),
    importId: v.optional(v.id("imports")), contactCount: v.optional(v.number()) }),   // "contacts" lists live in campaignRecipients
  channelStrategy: lit("whatsapp_only", "sms_only", "whatsapp_then_sms", "sms_then_whatsapp"),
  whatsappChannelId: v.optional(v.id("channels")), smsChannelId: v.optional(v.id("channels")),
  fallbackAfterMinutes: v.number(),
  message: v.object({ templateId: v.optional(v.id("templates")), body: v.string(), smsBody: v.optional(v.string()),
    variableDefaults: v.record(v.string(), v.string()),
    cta: v.optional(v.object({ label: v.string(), url: v.string() })),
    mediaStorageId: v.optional(v.id("_storage")) }),
  scheduledAt: v.optional(v.number()),
  test: v.optional(v.object({ sentAt: v.number(), toPhone: v.string(), messageId: v.id("messages") })),
  confirmations: v.object({ consent: v.boolean(), smsOptOut: v.boolean() }),
  estimate: v.optional(v.object({ audience: v.number(), whatsappReachable: v.number(), smsReachable: v.number(),
    excluded: v.object({ noConsent: v.number(), optedOut: v.number(), invalid: v.number(), noChannel: v.number() }),
    whatsappCostMinor: v.number(), smsCredits: v.number(), currency: v.string(), computedAt: v.number() })),
  creditsReserved: v.number(), failureDetail: v.optional(v.string()),
  createdBy: userId, approvedBy: v.optional(userId), launchedAt: v.optional(v.number()),
  completedAt: v.optional(v.number()), createdAt: v.number(), updatedAt: v.number(),
}).index("by_business_created", ["businessId", "createdAt"]).index("by_business_status", ["businessId", "status", "createdAt"])
  .index("by_status_scheduled", ["status", "scheduledAt"])
  .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
campaignRecipients: defineTable({
  businessId: v.id("businesses"), campaignId: v.id("campaigns"), contactId: v.id("contacts"), phone: v.string(),
  channel: v.optional(channelType),
  status: lit("pending", "queued", "sent", "delivered", "read", "failed", "skipped"),
  skipReason: v.optional(failureReason), messageId: v.optional(v.id("messages")),
  fallbackMessageId: v.optional(v.id("messages")), fallbackDueAt: v.optional(v.number()),
  repliedAt: v.optional(v.number()), convertedAt: v.optional(v.number()), optedOutAt: v.optional(v.number()),
  updatedAt: v.number(),
}).index("by_campaign_status", ["campaignId", "status"]).index("by_campaign_contact", ["campaignId", "contactId"])
  .index("by_contact", ["contactId", "updatedAt"]).index("by_message", ["messageId"]),
```

### 4.5 Automations — `convex/schema/automations.ts`

```ts
const node = v.object({ id: v.string(), type: v.string(), position: v.object({ x: v.number(), y: v.number() }), config: v.any() });
const edge = v.object({ id: v.string(), source: v.string(), target: v.string(), branch: v.optional(v.string()) });
const graph = v.object({ nodes: v.array(node), edges: v.array(edge) });
automations: defineTable({
  businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()), category: v.string(),
  systemKey: v.optional(v.string()), status: lit("draft", "active", "paused", "archived"),
  triggerType: v.string(), triggerConfig: v.any(),                   // mirrors the trigger node, for index matching
  graph, publishedGraph: v.optional(graph), version: v.number(), publishedVersion: v.optional(v.number()),
  settings: v.object({ reentry: lit("never", "after_completion", "always"), respectQuietHours: v.boolean() }),
  lastRunAt: v.optional(v.number()), createdBy: userId, createdAt: v.number(), updatedAt: v.number(),
}).index("by_business", ["businessId", "createdAt"]).index("by_business_status", ["businessId", "status"])
  .index("by_trigger", ["businessId", "status", "triggerType"]),
automationRuns: defineTable({
  businessId: v.id("businesses"), automationId: v.id("automations"), automationVersion: v.number(),
  contactId: v.id("contacts"), conversationId: v.optional(v.id("conversations")),
  status: lit("running", "waiting_time", "waiting_reply", "completed", "stopped", "failed"),
  currentNodeId: v.string(), wakeToken: v.number(), waitUntil: v.optional(v.number()),
  context: v.record(v.string(), fieldValue), isTest: v.boolean(), steps: v.number(),
  endReason: v.optional(v.string()), startedAt: v.number(), updatedAt: v.number(), endedAt: v.optional(v.number()),
}).index("by_automation_status", ["automationId", "status"]).index("by_contact_status", ["contactId", "status"])
  .index("by_automation_contact", ["automationId", "contactId"]),
automationRunSteps: defineTable({ runId: v.id("automationRuns"), nodeId: v.string(), nodeType: v.string(),
  outcome: v.string(), detail: v.optional(v.string()), at: v.number() }).index("by_run", ["runId", "at"]),
```

### 4.6 Capture and integrations — `convex/schema/capture.ts`

```ts
captureLinks: defineTable({
  businessId: v.id("businesses"), kind: lit("qr", "whatsapp_link", "website_widget", "instagram", "google_business", "ad"),
  name: v.string(), code: v.string(), refToken: v.string(),          // code → URL slug; refToken → short text marker in the opening message
  channelId: v.id("channels"), destination: channelType, openingMessage: v.string(), useCase: v.optional(v.string()),
  tagIds: v.array(v.id("tags")), assigneeUserId: nullableUserId, branchId: v.optional(v.id("branches")),
  createdBy: userId, archivedAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_code", ["code"]).index("by_business", ["businessId", "createdAt"]).index("by_business_ref", ["businessId", "refToken"]),

integrations: defineTable({
  businessId: v.id("businesses"), key: v.string(),                   // instagram | google_business | website_form | meta_ads | zapier_webhook
  status: lit("not_connected", "connected", "needs_action"), publicKey: v.optional(v.string()), config: v.any(),
  connectedBy: v.optional(userId), connectedAt: v.optional(v.number()), lastActivityAt: v.optional(v.number()),
}).index("by_business_key", ["businessId", "key"]).index("by_public_key", ["publicKey"]),
apiKeys: defineTable({ businessId: v.id("businesses"), name: v.string(), prefix: v.string(), keyHash: v.string(),
  scopes: v.array(v.string()), createdBy: userId, createdAt: v.number(), lastUsedAt: v.optional(v.number()),
  revokedAt: v.optional(v.number()) }).index("by_hash", ["keyHash"]).index("by_business", ["businessId"]),
webhookEndpoints: defineTable({ businessId: v.id("businesses"), url: v.string(), secretCiphertext: v.string(), iv: v.string(),
  events: v.array(v.string()), status: lit("active", "paused", "failing"), failureCount: v.number(),
  lastDeliveryAt: v.optional(v.number()), createdBy: userId, createdAt: v.number() }).index("by_business", ["businessId"]),
webhookDeliveries: defineTable({ endpointId: v.id("webhookEndpoints"), businessId: v.id("businesses"), event: v.string(),
  payload: v.string(), status: lit("pending", "delivered", "failed"), attempts: v.number(),
  responseStatus: v.optional(v.number()), lastAttemptAt: v.optional(v.number()), createdAt: v.number() })
  .index("by_endpoint", ["endpointId", "createdAt"]),
```

### 4.7 Analytics — `convex/schema/analytics.ts`

```ts
events: defineTable({
  businessId: v.id("businesses"), type: v.string(), at: v.number(), summary: v.string(),   // summary is feed-ready text
  showInFeed: v.boolean(), contactId: v.optional(v.id("contacts")), conversationId: v.optional(v.id("conversations")),
  campaignId: v.optional(v.id("campaigns")), automationId: v.optional(v.id("automations")),
  messageId: v.optional(v.id("messages")), captureLinkId: v.optional(v.id("captureLinks")),
  actorUserId: v.optional(userId), channel: v.optional(channelType), source: v.optional(v.string()),
  value: v.optional(v.number()), metadata: v.optional(v.any()),
}).index("by_business_time", ["businessId", "at"]).index("by_business_feed", ["businessId", "showInFeed", "at"])
  .index("by_business_type_time", ["businessId", "type", "at"]).index("by_contact_time", ["contactId", "at"]),

statsDaily: defineTable({
  businessId: v.id("businesses"), metric: v.string(), dim: v.string(), day: v.string(), shard: v.number(),
  count: v.number(), sum: v.number(),
}).index("by_key", ["businessId", "metric", "dim", "day", "shard"]),

entityStatShards: defineTable({
  businessId: v.id("businesses"), entityType: lit("campaign", "automation", "template", "captureLink", "segment"),
  entityId: v.string(), shard: v.number(), counts: v.record(v.string(), v.number()),
}).index("by_entity", ["entityType", "entityId", "shard"]),

conversions: defineTable({
  businessId: v.id("businesses"), contactId: v.id("contacts"), conversationId: v.optional(v.id("conversations")),
  type: lit("booking", "quote", "sale", "visit", "other"), valueMinor: v.optional(v.number()), currency: v.optional(v.string()),
  note: v.optional(v.string()), campaignId: v.optional(v.id("campaigns")), automationId: v.optional(v.id("automations")),
  source: v.optional(v.string()), reactivation: v.boolean(),
  markedBy: v.union(userId, v.literal("automation")), assigneeUserId: nullableUserId, at: v.number(),
}).index("by_business_time", ["businessId", "at"]).index("by_campaign", ["campaignId", "at"]).index("by_contact", ["contactId", "at"]),
```

### 4.8 Platform — `convex/schema/platform.ts`

```ts
notifications: defineTable({
  businessId: v.id("businesses"), userId, type: v.string(), title: v.string(), body: v.optional(v.string()),
  href: v.string(), severity: lit("info", "warning", "critical"), readAt: v.optional(v.number()), createdAt: v.number(),
}).index("by_user", ["userId", "businessId", "createdAt"]),
notificationPrefs: defineTable({ businessId: v.id("businesses"), userId,
  readThrough: v.optional(v.number()),
  emailDigest: v.optional(v.object({ titles: v.array(v.string()), count: v.number() })),
  prefs: v.record(v.string(), v.object({ inApp: v.boolean(), email: v.boolean(), whatsapp: v.boolean() })) })
  .index("by_user", ["userId", "businessId"]),

businessUsage: defineTable({
  businessId: v.id("businesses"), contactCount: v.number(), smsCreditBalance: v.number(), smsCreditsReserved: v.number(),
  period: v.string(), periodSmsSegments: v.number(), periodWhatsappMessages: v.number(),   // period = "YYYY-MM"
  warnings: v.record(v.string(), v.number()),                        // usage key → highest threshold already notified (70|90|100)
  updatedAt: v.number(),
}).index("by_business", ["businessId"]),
smsCreditLedger: defineTable({ businessId: v.id("businesses"), delta: v.number(),
  reason: lit("purchase", "grant", "send", "reserve", "release", "refund", "adjustment"),
  messageId: v.optional(v.id("messages")), campaignId: v.optional(v.id("campaigns")), paymentRef: v.optional(v.string()),
  createdBy: v.optional(userId), createdAt: v.number() }).index("by_business", ["businessId", "createdAt"]),
aiUsage: defineTable({ businessId: v.id("businesses"), userId, feature: v.string(), requests: v.array(v.number()) })
  .index("by_user_feature", ["businessId", "userId", "feature"]),
```

`onboarding` gains optional fields only (B0.6): `industry`, `subcategory`, `website`, `socials`, `mainGoal`, `channelChoice`, `firstTemplateKey`, `timezone`.

---

## 5. Shared contracts

### 5.1 Tenancy and auth — `convex/core/tenancy.ts` (A)

```ts
requireUser(ctx): Promise<AuthUser>                       // verified email required; throws UNAUTHENTICATED / FORBIDDEN
requireMember(ctx, businessId): Promise<{ user, member, business }>      // active membership; throws NOT_FOUND for non-members
requirePermission(ctx, businessId, permission: Permission): Promise<{ user, member, business }>   // throws FORBIDDEN
can(role: Role, permission: Permission): boolean          // pure, also imported by the client
audit(ctx, { businessId, actorType, actorUserId?, action, entityType, entityId?, summary, metadata? }): Promise<void>
```

Non-members get `NOT_FOUND` (never reveal that a business exists). Internal functions take `businessId` and trust the caller.

`can`, `ROLES`, `PERMISSIONS`, `permissionsFor` and `ROLE_LABELS` live in `convex/core/permissions.ts`, which has no server imports; the client imports them from there (`tenancy.ts` re-exports `can` but also imports the auth component). `tenancy.ts` also exports `findActiveMember(ctx, businessId, userId)`, the `Actor` type (`{ type: "user" | "system" | "automation" | "api" | "customer" | "import"; userId? }`, taken by every kernel write helper) and `auditActor(actor)`.

### 5.2 Permissions — `convex/core/permissions.ts` (A)

| Permission | Owner | Admin | Marketer | Agent | Analyst |
| --- | :-: | :-: | :-: | :-: | :-: |
| `contacts.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `contacts.edit` | ✓ | ✓ | ✓ | ✓ | – |
| `contacts.export` | ✓ | ✓ | ✓ | – | – |
| `contacts.delete` | ✓ | ✓ | – | – | – |
| `campaigns.manage` (create/edit drafts, segments) | ✓ | ✓ | ✓ | – | – |
| `campaigns.send` | ✓ | ✓ | ✓ | – | – |
| `campaigns.approve` | ✓ | ✓ | – | – | – |
| `automations.manage` | ✓ | ✓ | ✓ | – | – |
| `templates.manage` | ✓ | ✓ | ✓ | – | – |
| `inbox.manage` | ✓ | ✓ | ✓ | ✓ | – |
| `analytics.view` | ✓ | ✓ | ✓ | – | ✓ |
| `channels.manage` | ✓ | ✓ | – | – | – |
| `integrations.manage` | ✓ | ✓ | – | – | – |
| `settings.manage` | ✓ | ✓ | – | – | – |
| `team.manage` | ✓ | ✓ | – | – | – |
| `billing.view` | ✓ | ✓ | – | – | – |
| `billing.manage` | ✓ | – | – | – | – |

When `businessSettings.messaging.requireCampaignApproval` is on, a user without `campaigns.approve` can only submit a campaign for approval. Agents see every conversation in v1 (no per-branch restriction). The matrix is static in v1; the Settings screen shows it read-only for Starter/Growth and marks "Custom role permissions" as a Pro feature (not built in v1).

### 5.3 Plans and entitlements — `convex/plans/lib.ts` (B)

```ts
type PlanKey = "trial" | "starter" | "growth" | "pro" | "business";
type Feature = "live_channels" | "automations" | "qr_capture" | "saved_replies" | "segment_builder" | "campaign_builder"
  | "review_referral_flows" | "standard_analytics" | "advanced_analytics" | "integrations" | "role_permissions" | "custom_fields"
  | "api_webhooks" | "multi_branch" | "sla_tools" | "advanced_automations";
type LimitKey = "contacts" | "seats" | "activeAutomations" | "branches" | "businesses";

getEntitlements(ctx, business): Promise<{ plan: PlanKey; status: "trialing" | "trial_expired" | "active" | "past_due";
  features: Record<Feature, boolean>; limits: Record<LimitKey, number | null>; trialEndsAt?: number }>
requireFeature(ctx, business, feature): Promise<void>                  // throws PLAN_LIMIT { feature, plan, recommendedPlan }
requireWithinLimit(ctx, business, limit, nextValue): Promise<void>     // throws PLAN_LIMIT { limit, max, plan, recommendedPlan }
requireCanSendLive(ctx, business): Promise<void>                       // trial_expired / past_due → PLAN_LIMIT
```

**Mapping from existing billing** (owner's `billing` row through the same logic as `api.billing.getMine`): no paid access → `trial` (`trialing` until `business.trialEndsAt`, then `trial_expired`); `plan: "culio"` with access → `growth`; `plan: "enterprise"` with access → `business`. `starter` and `pro` become selectable when their products are configured (task B3.4). On non-production deployments only, `CULIO_DEV_PLAN=<PlanKey>` overrides the result (same guard style as `developmentBillingEnabled`).

**Catalog** — `convex/lib/plans.ts`. Limits are placeholders to be confirmed by product (D3); `null` = unlimited.

| | trial | starter | growth (recommended) | pro | business |
| --- | --- | --- | --- | --- | --- |
| contacts | 100 | 1,000 | 10,000 | 50,000 | null |
| seats | 1 | 2 | 5 | 15 | null |
| activeAutomations | 1 | 1 | 10 | null | null |
| branches | 1 | 1 | 1 | 5 | null |
| businesses | 1 | 1 | 1 | 1 | null |
| live_channels | – | ✓ | ✓ | ✓ | ✓ |
| campaign_builder, saved_replies | ✓ (demo) | ✓ | ✓ | ✓ | ✓ |
| segment_builder (full builder; basic creation allows ≤ 2 rules without this flag) | basic (≤ 2 rules) | basic | ✓ | ✓ | ✓ |
| automations, qr_capture, review_referral_flows | demo only | 1 automation, no QR | ✓ | ✓ | ✓ |
| standard_analytics (inbox, lead sources, automations) | ✓ (demo) | – | ✓ | ✓ | ✓ |
| advanced_analytics, integrations, role_permissions, custom_fields, api_webhooks, multi_branch, sla_tools, advanced_automations | – | – | – | ✓ | ✓ |

Trial length: `TRIAL_DAYS = 14`. Expired trial: the workspace is read-only for sending (demo sends still allowed), every send CTA opens the Upgrade modal.

### 5.4 Events and metrics — `convex/core/events.ts` (A)

```ts
recordEvent(ctx, event: { businessId, type: EventType, at?, summary, showInFeed?, contactId?, conversationId?, campaignId?,
  automationId?, messageId?, captureLinkId?, actorUserId?, channel?, source?, value?, metadata? }): Promise<void>
bumpStat(ctx, { businessId, metric, dims: string[], day?, count?: number, sum?: number }): Promise<void>
bumpEntityStat(ctx, { businessId, entityType, entityId, counts: Record<string, number> }): Promise<void>
readStats(ctx, { businessId, metric, dim, fromDay, toDay }): Promise<Array<{ day: string; count: number; sum: number }>>
readEntityStats(ctx, entityType, entityId): Promise<Record<string, number>>
```

`recordEvent` inserts the `events` row (and returns its id), applies the rollups below, calls automation trigger matching (`automations/lib.matchTriggers`, from A3.1) and enqueues outbound webhook deliveries (from A3.6). `NUM_SHARDS = 4`; a write picks `Math.floor(Math.random() * NUM_SHARDS)`; reads sum shards. Every rollup writes dim `all` plus the listed dims (`bumpStat` always adds `all`); a dim whose value is missing is skipped. Days are in the business time zone. `readStats` returns one entry per day in the range, zeros included, and refuses ranges over 400 days.

Rollup inputs without an `events` column come from `metadata` (type `EventMetadata`): `lifecycleStage` (contact.created), `isReply` and `segmentId` (message.inbound), `reason` (message.failed), `strategy` and `goal` (campaign.launched), `assigneeUserId` (first_response, closed, conversion), `conversionType`, `reactivation`, `goal`, `segmentId` (conversion.recorded), `kind` (capture.scanned). `value` carries cost/revenue in minor units and durations in ms. `cost` is rolled up once per message, on `message.sent` when `value > 0`; `campaigns_sent` is bumped by `campaign.launched` only; `reactivated` writes dim `all` only.

| Event type | Emitted by | Metrics (dims beyond `all`) |
| --- | --- | --- |
| `contact.created` | kernel | `contacts_new` (`source:<s>`); if lifecycle `new_lead`/`lead`: `leads_new` (`source:<s>`) |
| `enquiry.created` | messaging (inbound pipeline), on an inbound message with no other customer message (inbound or outbound, failed sends excluded) in the conversation during the previous 7 days, so a customer's burst of messages is one enquiry | `enquiries_new` (`channel:<c>`, `source:<s>`) |
| `message.inbound` | messaging | `messages_inbound` (`channel:<c>`); if an outbound exists in the previous 7 days: `replies` (`channel:<c>`, `campaign:<id>`, `automation:<id>`, `segment:<id>`) |
| `message.sent` / `.delivered` / `.read` / `.failed` | messaging | `messages_sent`, `messages_delivered`, `messages_read`, `messages_failed` (`channel:<c>`, `campaign:<id>`, `automation:<id>`, and for failed `reason:<r>`); `cost` (sum = minor units, `channel:<c>`, `campaign:<id>`) |
| `campaign.launched` / `.completed` / `.failed` | campaigns | `campaigns_sent` (`channel:<strategy>`, `goal:<g>`) |
| `conversation.first_response` | inbox | `first_response` (count +1, sum = ms; `assignee:<u>`) |
| `conversation.closed` | inbox | `conversations_closed`, `resolution` (sum = ms; `assignee:<u>`) |
| `conversation.assigned` | inbox / automations | — (feed only) |
| `conversion.recorded` | inbox / automations | `conversions` (`campaign:<id>`, `automation:<id>`, `source:<s>`, `assignee:<u>`, `type:<t>`, `goal:<g>`, `segment:<id>`), `revenue` (sum = minor units, same dims); if `reactivation`: `reactivated` |
| `contact.opted_out` | kernel | `opt_outs` (`channel:<c>`, `campaign:<id>`) |
| `capture.scanned` | capture | `capture_scans` (`link:<id>`, `kind:<k>`) |
| `automation.entered` / `.completed` | automations | `automation_entered`, `automation_completed` (`automation:<id>`) |
| `template.status_changed`, `channel.status_changed`, `import.completed`, `member.invited`, `task.completed` | owners | — (feed / notifications only) |

Definitions: a contact is **dormant** when `lastInteractionAt` (or `lastVisitAt` if later) is more than 60 days old. A conversion is a **reactivation** when the contact was dormant at the time of the attributed outbound message. **Attribution**: a conversion or reply is attributed to the most recent campaign/automation outbound message to that contact within `ATTRIBUTION_WINDOW_DAYS = 7`; otherwise to the contact's `source`.

### 5.5 Kernel write helpers (A)

```ts
// convex/core/contacts.ts
upsertContactByPhone(ctx, { businessId, phone, defaults?: Partial<ContactInput>, source, sourceDetail?, actor })
  : Promise<{ contactId; created: boolean }>            // normalises phone, enforces uniqueness + contact limit, emits contact.created
                                                         // an existing contact is returned unchanged; a soft-deleted one is restored (created: true)
patchContact(ctx, contactId, patch, actor): Promise<void>   // maintains searchText, updatedAt, lifecycle transitions
setConsent(ctx, { contactId, status, source, actor }): Promise<void>      // writes consentEvents
optOutContact(ctx, { contactId, channel: "all" | channelType, reason, sourceMessageId?, campaignId?, actor }): Promise<void>
                                                         // suppressions + contact.optOut + stops automation runs + event
                                                         // "all" also sets consent to do_not_message; idempotent
optInContact(ctx, { contactId, channel, source, actor }): Promise<void>
setTags(ctx, { businessId, contactIds, add?: Id<"tags">[], remove?: Id<"tags">[], actor }): Promise<void>   // ≤ 200 contacts per call
softDeleteContact(ctx, contactId, actor): Promise<void>  // sets deletedAt, clears name/email/custom fields, keeps suppressions

// convex/core/conversations.ts
getOrCreateConversation(ctx, { businessId, contactId, channelType }): Promise<Id<"conversations">>
appendMessage(ctx, message: MessageInput, options?: { preservePreview?: boolean }): Promise<Id<"messages">>
                                                         // Inbox system lines can preserve the conversation preview
                                                         // updates last*, unread, window, needsReply, slaDueAt

// convex/core/usage.ts
getUsage(ctx: MutationCtx, businessId): Promise<Doc<"businessUsage">>   // creates the row lazily, rolls the "YYYY-MM" period
readUsage(ctx: QueryCtx, businessId): Promise<UsageView>                // queries: stored row or zeroed defaults
adjustContactCount(ctx, businessId, delta): Promise<void>
addPeriodUsage(ctx, businessId, { smsSegments?, whatsappMessages? }): Promise<void>
grantSmsCredits(ctx, { businessId, amount, reason?, paymentRef?, createdBy? }): Promise<void>
debitSmsCredits(ctx, { businessId, amount, messageId?, campaignId?, allowOverdraft?, createdBy? }): Promise<void>
                                                         // allowOverdraft: the provider already accepted the message, record the charge
reserveSmsCredits(ctx, { businessId, amount, campaignId?, createdBy? }): Promise<void>
settleReservation(ctx, { businessId, campaignId, reserved, used }): Promise<number>        // at campaign end; amount released
releaseSmsCredits(ctx, { businessId, amount, campaignId?, createdBy? }): Promise<number>   // amount actually released
// available = smsCreditBalance − smsCreditsReserved; ledger deltas track available credits,
// so a send paid from a reservation writes no ledger row. INSUFFICIENT_CREDITS when short.
```

**Implementation notes (CC-A-18, A4.4: no hot `businessUsage` writes, K9).**
- **Live sends never write `businessUsage`.**
  - `addPeriodUsage` bumps the sharded `statsDaily` metrics `live_whatsapp_messages` (count) and `live_sms_segments` (sum). `readUsage` adds this month's rollups to the row's own period counters, which now only hold usage recorded before this change in the current period.
  - `readUsage(ctx, businessId, { period: false })` skips the rollups. Engine paths that only need credits or `contactCount` use it, so they never read rows that concurrent sends write.
- **Running campaigns.** An SMS send counts `credits_used` on the campaign's sharded stats and nothing else. When the campaign ends (completed, cancelled or failed), `settleReservation` charges what was used and releases the rest in one write. Use beyond the reservation is recorded as a `send` ledger row. Sends that report after the campaign ended are debited from available credits as single sends.

### 5.6 Messaging engine — `convex/messaging/lib.ts` (A)

```ts
enqueueMessage(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; contactId: Id<"contacts">;
  channel: "whatsapp" | "sms" | "auto";                 // auto = last channel of the conversation, else WhatsApp if reachable, else SMS
  body?: string; templateId?: Id<"templates">; templateVars?: Record<string, string>;
  media?: { storageId: Id<"_storage">; mimeType: string; fileName?: string };
  purpose: "marketing" | "service";
  source: { type: "agent" | "campaign" | "automation" | "api" | "system"; userId?: string; campaignId?; automationId?; automationRunId? };
  scheduledFor?: number; isTest?: boolean;
}): Promise<{ ok: true; messageId: Id<"messages">; channelType; deferredUntil?: number }
          | { ok: false; reason: FailureReason; messageId?: Id<"messages"> }>   // blocked sends are stored as failed messages for campaign/automation sources

checkSendability(ctx, { business, contact, channelType, purpose, hasApprovedTemplate, isTest? })
  : Promise<{ ok: true; deferUntil?: number } | { ok: false; reason: FailureReason }>
renderMessage(body: string, vars: Record<string, string>): string      // {{first_name}} syntax; unknown variables render as ""
resolveVariables(ctx, { business, contact, extras? }): Promise<Record<string, string>>
smsSegments(body: string): { encoding: "GSM-7" | "UCS-2"; length: number; segments: number }   // convex/lib/sms.ts
estimateCost(ctx, { businessId, whatsappCount, smsBodies: string[] | { count: number; body: string } }): Promise<{ whatsappCostMinor; smsCredits; currency }>
```

**`checkSendability` order** (first failure wins):

1. Contact deleted → `contact_deleted`. Phone invalid → `invalid_number`.
2. Suppression list or `contact.optOut[channel]` → `opted_out`.
3. Consent `do_not_message` → `opted_out`. For `purpose: "marketing"`: consent must be `granted` (when `marketingRequiresExplicitConsent` is false, `service_only` is also accepted; `unknown` never is) → otherwise `no_consent`. For `purpose: "service"`: `granted`, `service_only`, or the contact wrote to the business in the last 7 days → otherwise `no_consent`.
4. Plan: `requireCanSendLive` unless the channel provider is `demo` → `plan_limit`.
5. Channel: no connected channel of that type → `channel_disconnected`; `contact.whatsapp === "no"` → `whatsapp_unavailable`.
6. WhatsApp window: free-form body allowed only while `conversation.waWindowExpiresAt > now`; otherwise an **approved** template is required → `window_closed` (no template supplied) / `template_not_approved`.
7. SMS credits: balance (minus reservations, unless the message belongs to a campaign that already reserved) must cover the segments → `insufficient_credits`.
8. Quiet hours (marketing only, when enabled): not a failure — returns `deferUntil` = next send-window start; the message is stored `queued` with `scheduledFor`.

Test sends (`isTest`) to a team member's own phone skip steps 2–3.

Implementation notes (CC-A-7). `checkSendability` also takes `hasTemplate?`, `conversation?`, `smsBody?`, `fromReservation?`, `compliance?` and `now?`, and on success returns the chosen `channel`. Step 4 applies only when a channel of that type exists, so a business without one gets `channel_disconnected`, not `plan_limit`. Until `plans/lib.requireCanSendLive` lands, step 4 fails closed through `core/hooks.canSendLive`: every non-demo send is `plan_limit`. A supplied WhatsApp template that is not approved is `template_not_approved` even inside the window. Quiet hours use the business time zone (`timezoneMode: "contact"` falls back to it; contacts have no time zone yet). When a business has no `businessSettings` row, the engine reads a restrictive fallback (explicit consent, quiet hours on). `enqueueMessage({ compliance: true })` is used only for the opt-out confirmation: it skips suppression, consent, credits and quiet hours. Blocked campaign and automation sends are inserted as `failed` messages directly, without changing the conversation. The opt-out keyword opts the contact out of the channel the message arrived on. `renderMessage` and `extractVariables` live in `convex/lib/render.ts` (client-safe); `messaging/lib.ts` re-exports them.

**Delivery pipeline**: `enqueueMessage` inserts the message (`queued`) through `appendMessage` and schedules `internal.messaging.internal.deliver({ messageId })` at `scheduledFor ?? now`. `deliver` (action): compare-and-set `queued → sending` in a mutation (abort if not `queued`), call the provider adapter, then `internal.messaging.internal.report` writes `sent` + `providerMessageId`, debits credits, emits `message.sent`. Retries: only on HTTP 429 or a connection that never reached the provider — exponential backoff, max 3 attempts. Timeouts and 5xx are ambiguous: mark `failed / provider_error` and expose a manual **Retry** (`api.messaging.mutations.retry`). Status callbacks (`delivered`, `read`, `failed`) go through `messaging/status.ts` → message, `campaignRecipients`, entity stats, events. Statuses only move forward (`queued < sending < sent < delivered < read`; `failed` is terminal unless retried).

**Inbound pipeline** (`messaging/inbound.ts`, internal mutation `receive`): dedupe on `webhookEvents` → resolve channel → `upsertContactByPhone` (source `inbound`, or the capture link's kind when a `refToken` is found in the text) → `getOrCreateConversation` → `appendMessage` (`received`) → set `contact.whatsapp = "yes"` for WhatsApp → opt-out keyword check (exact match after trim/upper-case against `consent.optOutKeywords`) → `optOutContact` + confirmation message → capture-link effects (tags, assignee, `sourceCaptureLinkId`) → attribute reply to campaign/automation → resume an automation run waiting for a reply, else `matchTriggers` → auto-assign per settings when unassigned (`inbox/lib.assignConversation`) → `message.inbound` / `enquiry.created` events → notifications.

**Provider adapter interface** — `convex/messaging/providers/types.ts`:

```ts
interface ProviderAdapter {
  send(input: { channel: Doc<"channels">; secrets: unknown; to: string; body: string; media?: {...};
    template?: { name: string; language: string; variables: string[]; buttons?: ... } }): Promise<
    { ok: true; providerMessageId: string } | { ok: false; retryable: boolean; reason: FailureReason; detail: string }>;
  submitTemplate?(input): Promise<{ providerTemplateId: string; status: "submitted" | "approved" | "rejected" }>;
  parseWebhook?(request: { headers: Record<string, string>; rawBody: string }): Promise<{ verified: boolean;
    events: Array<InboundEvent | StatusEvent | TemplateStatusEvent | ChannelStatusEvent> }>;
}
```

Adapters: `demo` (A1.3), `meta_cloud` (A4.1), `sms:<provider>` (A4.3). Selection is by `channel.provider`.

### 5.7 Demo channel (A)

Bootstrap creates two connected channels with provider `demo` (WhatsApp "Culio Demo" and SMS "CULIO"), `capabilities.twoWay = true`. The demo adapter:

- returns a fake `providerMessageId`, then schedules status events: `delivered` after 2–5 s (95%), `read` after 5–20 s (60% of WhatsApp), `failed / invalid_number` (5%);
- for campaign and automation messages to **sample contacts**, schedules a simulated inbound reply with probability 20% after 10–60 s, chosen from canned replies per campaign goal (one reply in ten is `STOP`, about 2% of messages, to exercise opt-out);
- decides submitted templates after 20 s: rejected with a reason when the body or footer contains the word "guarantee" (deterministic, to exercise the rejected state), otherwise approved (CC-A-9);
- exposes `api.channels.mutations.simulateInbound({ businessId, contactId | phone, body, channelType, refToken? })` — available only for demo channels — used by the Inbox "Simulate customer message" dev control and by tests.

Messages on demo channels are visibly labelled "Demo" in the UI and never count against credits.

**Sender resolution (CC-A-19, REQ-B-8).** For a non-sample contact, `checkSendability` picks the channel in this order: the contact's branch sender (`branches.defaultWhatsappChannelId` / `defaultSmsChannelId`, via `channels/lib.findBranchChannel`), used only when the branch is active and the channel belongs to the business, has the right type and is connected; then the workspace default (`findSendChannel`: the default connected channel, else the first connected one). Campaign fan-out keeps its prefetched workspace channels as the fallback. Sample contacts always use the demo channel. Templates are not tied to a channel; per-number template approval is part of D4.

### 5.8 Helpers provided by Agent B to Agent A

```ts
// convex/plans/lib.ts              → §5.3
// convex/workspace/lib.ts
getSettings(ctx, businessId): Promise<Doc<"businessSettings">>           // creates defaults lazily in mutations
listActiveMembers(ctx, businessId): Promise<Doc<"businessMembers">[]>
nextSendWindow(settings, timezone, from: number): number                  // pure
// convex/notifications/lib.ts
notify(ctx, { businessId, to: { userIds?: string[]; permission?: Permission }, type: NotificationType,
  title, body?, href, severity? }): Promise<void>                         // in-app row + scheduled email per prefs
// convex/inbox/lib.ts
assignConversation(ctx, { conversationId, assigneeUserId: string | null | "auto", actor }): Promise<void>
setConversationStatus(ctx, { conversationId, status, actor }): Promise<void>
recordConversion(ctx, { businessId, contactId, conversationId?, type, valueMinor?, note?, actor }): Promise<Id<"conversions">>
// convex/tasks/lib.ts
createTask(ctx, { businessId, type, title, dueAt, assigneeUserId, contactId?, conversationId?, createdBy }): Promise<Id<"tasks">>
```

In Phase 0, B lands these with real signatures; `plans/lib` and `workspace/lib` are real from B0.4, `notify` real from B0.5, `inbox/lib` and `tasks/lib` real by the end of Phase 1.

### 5.9 Error codes — `convex/lib/errors.ts` (A)

`ConvexError<{ code: ErrorCode; message: string; [k: string]: unknown }>` with `code` ∈ `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION` (+ `field`), `CONFLICT`, `PLAN_LIMIT` (+ `feature` | `limit`, `max`, `plan`, `recommendedPlan`), `CHANNEL_NOT_READY`, `SEND_BLOCKED` (+ `reason: FailureReason`), `INSUFFICIENT_CREDITS`, `RATE_LIMITED` (+ `retryAfter`). Helper `fail(code, message, details?)`. Existing code that throws string `ConvexError`s is left alone.

### 5.10 UI kit and shell contract (B)

`src/components/dashboard/kit/` exports (props are indicative; B documents final props in `sync-b.md` at G0):

| Component / hook | Purpose |
| --- | --- |
| `useWorkspace()` | `{ businessId, business, member, role, can(permission), entitlements, usage }` from `WorkspaceProvider`. |
| `useWorkspaceQuery`, `useWorkspacePaginatedQuery`, `runAction` | Data helpers described in §2.4. |
| `PageHeader`, `PageBody`, `PageTabs` | Title, description, breadcrumb, primary/secondary actions; consistent padding and max width. |
| `DataTable` | TanStack table: sorting, row selection, bulk action bar, column visibility, pagination ("Load more"), skeleton, empty slot. |
| `FilterBar`, `FilterChips`, `DateRangePicker`, `ChannelFilter` | List filtering; state mirrored to URL search params. |
| `EmptyState` | Icon, title, body, up to three CTAs. Copy for every module is in §7. |
| `StatCard`, `ChartCard`, `InsightHint` | Metric card with comparison + channel split; chart wrapper with "What this means" slot. |
| `StatusBadge`, `ChannelIcon`, `ConsentBadge`, `LifecycleBadge`, `TagChip`, `RelativeTime`, `Avatar`, `Money` | Shared atoms with fixed colour/label maps. |
| `ConfirmDialog` | Consequence text, affected count, destructive styling, optional typed confirmation. |
| `StepWizard` | Stepper with back/next, per-step validation, draft autosave callback (campaign builder, import, channel setup). |
| `PermissionGate`, `FeatureGate`, `useUpgradeGate()`, `UpgradeModal` | Hide/disable by permission; open the Upgrade modal for a feature or a limit. |
| `UsageBanner`, `SystemBanner` | 70/90/100% usage, disconnected channel, payment failed, demo mode. |
| `MemberPicker`, `TagPicker`, `ContactPicker`, `BranchPicker` | Entity pickers (B). `SegmentPicker`, `TemplatePicker`, `ChannelPicker` are exported by A from `components/dashboard/{segments,templates,channels}`. |
| `MessageBubble`, `PhonePreview`, `DeliveryState` | Exported by A from `components/dashboard/messaging` (WhatsApp/SMS bubble, device preview with character count, delivery ticks). |

### 5.11 Deep links (cross-agent UI contract)

Cross-module navigation uses URLs only — never import another agent's dialog component.

| Action | URL |
| --- | --- |
| New campaign (optional prefill) | `/dashboard/campaigns/new?goal=&segmentId=&templateId=&contactIds=` (≤ 50 ids; larger selections use `api.campaigns.mutations.createDraftForContacts` then `/dashboard/campaigns/<id>/edit`) |
| New automation | `/dashboard/automations?new=1&template=<systemKey>` |
| Create segment | `/dashboard/segments/new` |
| Create template | `/dashboard/templates/new?channel=&category=` |
| Generate QR code | `/dashboard/channels/qr?new=1` |
| Connect WhatsApp / SMS | `/dashboard/channels/whatsapp`, `/dashboard/channels/sms` |
| Add SMS credits | `/dashboard/billing?credits=1` |
| Add contact / import | `/dashboard/contacts?new=1`, `/dashboard/contacts/import` |
| Contact profile / conversation | `/dashboard/contacts/<contactId>`, `/dashboard/inbox/<conversationId>` |
| Message a contact | `/dashboard/inbox?contactId=<id>` (opens or creates the conversation) |
| Invite team member | `/dashboard/settings/team?invite=1` |
| Compare plans / upgrade | `/dashboard/billing/plans?highlight=<PlanKey>` |

Helpers live in `src/lib/dashboard/deep-links.ts` (B).

---

## 6. Routes

| Route | Owner | Notes |
| --- | --- | --- |
| `/dashboard` | B | Home. Keeps `?welcome=<ref>` → `PlanWelcome`. |
| `/dashboard/inbox`, `/dashboard/inbox/[conversationId]` | B | |
| `/dashboard/contacts`, `/dashboard/contacts/[contactId]`, `/dashboard/contacts/import` | B | |
| `/dashboard/segments`, `/segments/new`, `/segments/[segmentId]` | A | |
| `/dashboard/campaigns`, `/campaigns/new`, `/campaigns/[campaignId]`, `/campaigns/[campaignId]/edit` | A | |
| `/dashboard/automations`, `/automations/[automationId]` | A | Builder is full-height. |
| `/dashboard/templates`, `/templates/new`, `/templates/[templateId]` | A | |
| `/dashboard/analytics`, `/analytics/[section]` | B | Sections: `campaigns`, `inbox`, `lead-sources`, `segments`, `automations`, `revenue`, `costs`. |
| `/dashboard/channels`, `/channels/whatsapp`, `/channels/sms`, `/channels/qr`, `/channels/qr/[linkId]` | A | |
| `/dashboard/integrations`, `/integrations/[key]` | A | |
| `/dashboard/settings` → redirects to `/settings/business`; `/settings/[section]` | B | Sections: `business`, `branches`, `team`, `messaging`, `consent`, `custom-fields`, `notifications`, `security`, `data`. |
| `/dashboard/settings/api` | A | API keys and webhooks, rendered inside B's settings layout. |
| `/dashboard/billing`, `/dashboard/billing/plans` | B | |
| `/invite/[token]` | B | Accept invite (requires sign-in; preserves the token through auth). |
| `/l/[code]` | A | Records `capture.scanned`, 302 to `wa.me` / `sms:` URI. No PII in the URL. |
| `/o/[token]` | A | Public one-click opt-out confirmation page (token = signed contact + channel). |
| `/widget.js` | A | Click-to-WhatsApp website button script. |
| Convex HTTP `/whatsapp/webhook` (GET verify, POST), `/sms/webhook/<provider>`, `/hooks/lead/<publicKey>`, `/api/v1/*` | A | Registered with `pathPrefix` routes (the Convex HTTP router has no path parameters; parse the suffix in the handler). Raw-body signature verification, 256 KB limit, idempotent. |

`src/app/dashboard/layout.tsx` (server): `requireVerifiedUser()`, load `workspace.queries.current`; when the user has no business, call `bootstrap` once (or redirect to `/onboarding` when there is no onboarding row either); render `WorkspaceProvider` + shell with `select-text`. Authorization is always enforced again inside Convex.

---

## 7. Module specifications

Each module lists its owner, backend surface, UI, rules and acceptance criteria. Function names are under `api.<domain>.<file>` (`q` = query, `m` = mutation, `a` = action). The required permission is in brackets.

### 7.0 App shell and global controls — Owner B

**Layout.** Desktop ≥ 1024 px: persistent left sidebar (`components/ui/sidebar.tsx`) with the 12 sections in order — Home, Inbox, Contacts, Segments, Campaigns, Automations, Templates, Analytics, Channels, Integrations, Settings, Billing — each with a Tabler icon; Inbox shows an unread/unassigned badge. Tablet 768–1023 px: collapsible icon rail. Mobile < 768 px: bottom navigation (Home, Inbox, Contacts, Campaigns, More → drawer with the rest). Items the member's role cannot open are hidden (`can()`).

**Top bar.** Business switcher (businesses the user belongs to + "Add business", gated by the `businesses` limit), global search (`cmdk`, ⌘K), **Create** button, notifications bell, help menu (docs link, contact support, "Book setup call" using the existing Cal trigger), user menu (profile, sign out via `authClient.signOut()`).

**Create menu** → deep links (§5.11): New campaign, New automation, Add contact, Import contacts, Create segment, Create template, Add team member, Generate QR code. Entries are hidden by permission and show a lock when plan-gated.

**Banner region** (below the top bar, stacked by severity, max 2 visible): payment failed, channel disconnected, usage 70/90/100%, trial ending/expired, demo mode ("You are using the demo channel. Connect WhatsApp to message real customers.").

**Backend.**

| Function | Purpose |
| --- | --- |
| `workspace.mutations.bootstrap` m | Idempotent first-run creation (§1.4). Returns `businessId`. |
| `workspace.queries.current` q | `{ businesses[], active: { business, member, entitlements, usage, settingsSummary, channelsSummary } }` for the provider. |
| `workspace.mutations.setActiveBusiness` m | Switch business. |
| `search.queries.global` q `{ businessId, q }` | Up to 5 results each: contacts (search index), conversations (via contact), campaigns, templates, segments, automations. Respects permissions. |
| `inbox.queries.counts` q | `{ unassigned, mineUnread, slaBreached }` for nav badges. |

**Acceptance.** Shell renders with no layout shift; active nav state follows the route; switching business reloads all data; text is selectable; keyboard users can reach every control; a user who is a member of no business and has no onboarding row is redirected to `/onboarding`.

### 7.1 Home — Owner B

**Header.** Greeting by local time and first name, business + branch selector, date range (Today, 7 days, 30 days, 90 days, custom; default 7 days), channel filter (All / WhatsApp / SMS), "Create campaign" (primary button).

**Metric cards** (each: value, % change vs the preceding equal period, WhatsApp/SMS split, click-through):

| Card | Metric | Click-through |
| --- | --- | --- |
| New enquiries | `enquiries_new` | Inbox, filter Open |
| Replies received | `replies` | Inbox |
| Campaigns sent | `campaigns_sent` | Campaigns, tab Completed |
| Bookings or conversions | `conversions` | Analytics → revenue |
| Dormant customers reactivated | `reactivated` | Analytics → revenue |
| Opt-outs | `opt_outs` | Settings → consent |
| Estimated revenue influenced | `revenue` (sum) | Analytics → revenue |

**Needs attention** (`home.queries.attention`): rows `{ kind, severity, count, title, ownerLabel, href, cta }`, sorted by severity; only rows with count > 0; the card collapses to "You're all caught up" when empty.

| Kind | Condition | Severity |
| --- | --- | --- |
| Unassigned conversations | open, `assigneeUserId === null` | warning |
| Hot leads waiting | `leadTemperature = hot`, `needsReply`, last inbound > 30 min ago | critical |
| SLA breached | `needsReply` and `slaDueAt < now` | critical |
| Follow-ups due | open tasks with `dueAt ≤ now` | warning |
| Campaigns awaiting approval | status `pending_approval` (approvers only) | info |
| Templates pending / rejected | status `submitted` / `rejected` | info / warning |
| SMS credits low | balance < 20% of the last 30 days' usage, or < 50 | warning |
| Channel needs action | channel `needs_action` / `disconnected` / `failed` | critical |
| Payment issue | owner billing status `past_due` / `unpaid` | critical |
| Failed deliveries | a campaign in the last 7 days with > 5% failed | warning |

**Performance overview** (`home.queries.charts`): replies over time (line), new leads by source (bar), campaign conversion funnel (sent → delivered → replied → converted), channel performance (WhatsApp vs SMS: delivery and reply rates), top customer segments (by reply rate, min. 30 sends). Each chart has a "What this means" hint and one recommended action.

**Insights** (`home.queries.insights`): rule-based, max 3, each needs ≥ 30 sends per compared group. Rules: best segment vs average reply rate; best campaign goal vs average; best send hour; WhatsApp vs SMS reply rate; share of leads from the top source. Format: "Customers tagged 'not visited in 60 days' replied 2.4x more to discount offers than generic announcements." + CTA.

**Recent activity** (`home.queries.activity`, paginated): `events` with `showInFeed`, rendered from `summary`, linked to the entity.

**Quick actions**: Send a promo, Follow up new leads, Bring back inactive customers, Create a QR code, Import contacts, Review campaign performance — reordered by `business.mainGoal`.

**Setup checklist** (`home.queries.setup`): Business profile complete (industry, timezone set) · Channel connected (real, not demo) · Contacts imported (≥ 1 non-sample) · First campaign or automation launched · Team member invited · Review request automation added. Shown until all done or dismissed.

**States.** First visit after onboarding: banner "Your first Culio workflow is ready. Track replies and enquiries here." (once; sets `welcomeSeenAt`) + next actions. Empty account: "Your growth dashboard is ready. Connect WhatsApp, import contacts, or launch a starter campaign to see results here." with CTAs Continue setup / Import contacts / Connect WhatsApp, plus "Explore with sample data" (loads demo seed).

**Acceptance.** Every card equals the sum of the matching `statsDaily` rows for the range and channel; comparison handles a zero baseline ("New" instead of ∞%); all cards update live after a simulated reply; Analysts see Home without action CTAs they cannot use.

### 7.2 Inbox — Owner B

**Layout.** Desktop: three resizable panes (`react-resizable-panels`): conversation list (320 px) · thread · context panel (340 px, collapsible). Tablet: list + thread, context as a sheet. Mobile: list → thread (full screen) → context drawer.

**Conversation list** (`inbox.queries.list`, paginated 30, ordered by `lastMessageAt` desc):

- Filters (single select): All, Unassigned, Mine, Open, Waiting on customer, Follow-up due, Booked or converted, Closed, Spam. Channel chips: WhatsApp, SMS. Lead chips: New lead, Hot, Warm, Cold, Existing customer, VIP, At risk (`leadTemperature` or contact `lifecycleStage`). Search by name/phone. Filter state lives in the URL.
- Index choice: Unassigned/Mine → `by_business_assignee_last`; status filters → `by_business_status_last`; Follow-up due → `by_business_follow_up`; otherwise `by_business_last`; chips are applied as post-index filters.
- Row: name or phone, last message preview, channel icon, relative time, assignee avatar, up to 2 tags (+n), unread count, SLA warning (amber when 75% of the SLA has elapsed, red when breached; recomputed client-side every 30 s).

**B1.5 backend (CC-B-4).** The Inbox badge query uses `conversations.by_business_assignee_status_unread` and `by_business_status_sla`. It caps badge values at 100 (display as 99+). The follow-up queue uses the due-date index, with the oldest due task first. Inbox system lines preserve the last message preview. The REQ-A-3 engine hooks delegate to the real Inbox assignment helper.

**Thread.** Top bar: name, phone, channel, status badge, assignee picker, more actions (Close, Mark as converted, Mark as spam, Schedule follow-up, View contact, Opt out contact). Messages (`inbox.queries.messages`, paginated 40, reverse-chronological, virtualised): bubbles from A's `MessageBubble`, day separators, campaign and automation source labels, internal notes on a distinct tinted background with author, system lines (assigned, closed, converted, opted out), delivery state on outgoing messages, failed messages with reason and Retry.

**Composer.** Text input (Enter sends, Shift+Enter newline), saved replies (`/` opens the picker), template picker, attachment (WhatsApp only: image/PDF ≤ 5 MB via Convex storage), emoji, "Add note" toggle (internal), "Send and schedule follow-up", channel switch WhatsApp/SMS where the contact is reachable. Rules surfaced inline before sending:

- WhatsApp window closed → free-text disabled with "The 24-hour reply window has closed. Send an approved template to restart the conversation." and the template picker.
- SMS → live character/segment counter and credit cost.
- Contact opted out or `do_not_message` → composer replaced by a notice.
- One-way SMS channel (`capabilities.twoWay = false`) → note that replies will not arrive.
- Sends are optimistic; a `SEND_BLOCKED` result shows the plain-language reason.

**Smart helper** (collapsible, quota 40 requests/user/day): Suggested reply (inserted into the composer, never auto-sent), Summarise conversation, Extract lead details (proposes a patch to name, preferred service, date, budget → "Apply to contact"), Recommend next action (assign, schedule follow-up, mark converted, send template). Route `POST /api/dashboard/ai/inbox` — verify session, reserve quota (`inbox.mutations.reserveAi`), load the last 30 messages + contact context server-side through `fetchAuthQuery`, stream the result. Message text is data, not instructions (same guard wording as the existing agent-preview prompt).

**Context panel** (`inbox.queries.contactPanel`): contact details, tags (add/remove), consent status, lead source, last campaign received, last booking/visit/purchase/enquiry, preferred service, notes, timeline (events for the contact), related automations (active run with "Stop"). Primary actions: Add tag, Assign owner, Create task, Schedule follow-up, Mark as converted, Opt out contact.

**Mutations** (all `[inbox.manage]`): `sendMessage` (→ `enqueueMessage`, `purpose: "service"`, source `agent`; sets `firstResponseAt` and emits `conversation.first_response` on the first agent reply after an inbound; pauses the active automation run when `pauseAutomationOnAgentReply`), `addNote`, `markRead`, `assign`, `setStatus`, `close` (optional closing note), `markConverted` (type, value, note → `recordConversion`), `scheduleFollowUp` (creates a `follow_up` task and sets `followUpAt`), `setLeadTemperature`, `markSpam`, `startConversation({ contactId })`, saved replies CRUD (`[inbox.manage]`, feature `saved_replies`).

**Automatic transitions** (applied by the kernel in `appendMessage`, documented exception to field ownership): inbound on `waiting_on_customer` / `closed` → `open`; agent outbound on `open` → `waiting_on_customer`; `needsReply` true after inbound, false after any outbound; `slaDueAt = lastInboundAt + followUpSlaMinutes`.

**Crons** (B, via `registerWorkspaceCrons`): `inbox.internal.slaSweep` every 5 min → notify assignee (or `inbox.manage` members when unassigned) once per breach; `tasks.internal.dueSweep` every 5 min → follow-up due notifications.

**Auto-assignment** (`inbox/lib.assignConversation` with `"auto"`): `round_robin` over `autoAssign.memberUserIds`; `branch` → members of the conversation's branch; `none` → leave unassigned.

**Empty state.** "No conversations yet. Connect WhatsApp or create a QR code to start receiving enquiries." CTAs: Connect WhatsApp, Generate QR code, Launch enquiry campaign. On demo channels also "Simulate customer message".

**Acceptance.** A simulated inbound appears in an open Inbox within 1 s without refresh; unread counts and nav badge stay consistent across two browser sessions; two agents assigning the same conversation end in one consistent state; closed-window free text is impossible both in the UI and through the mutation; notes never leave the system (no provider call); every status change appears as a system line and in the audit log.

### 7.3 Contacts — Owner B

**List** (`contacts.queries.list`, paginated 50). Columns: Name, Phone, WhatsApp status, Tags, Last interaction, Last campaign, Consent, Lifecycle stage, Owner (column visibility persisted in `localStorage`). Filters: tags, segment, consent status, last interaction date range, industry-specific preference (preferred service), source, channel availability, lifecycle stage, owner, custom fields (feature `custom_fields`). Search uses the `search` index. Index strategy: pick the most selective available source — search → search index; tag → `contactTags.by_tag`; static segment → `segmentMembers.by_segment`; dynamic segment → page through `by_business_created` evaluating `segments/lib.evaluateContact`; lifecycle/owner/source → their indexes; else `by_business_created` — then apply remaining filters to each page. Soft-deleted contacts are always excluded.

`optOutContact` accepts an optional consent source for a manual consent change and records it in the consent event. Scheduled Contacts bulk jobs recheck workspace permissions. They share `segments/mutations.addContactBatch`, `segments/mutations.clearContactMemberships` and `campaigns/mutations.draftForContacts` with the segment and campaign domains. A queued CSV export uses `contactExports` to record the requesting member, workspace, status and five-minute file expiry.

**Bulk actions** (selection of loaded rows, or "Select all N matching this filter"): Add tag, Remove tag, Add to segment (static), Send campaign, Export, Mark opt-out, Delete. Selections ≤ 200 run in one mutation; larger ones start `contacts.internal.bulkJob` (a scheduled chain over the filter, 200 per step) and report completion through a notification. Every bulk dialog states the affected count and consequence.

**Backend.**

| Function | Notes |
| --- | --- |
| `contacts.queries.list / get / timeline / listForPicker / filterOptions` q `[contacts.view]` | `get` returns the profile aggregate: contact, tags, segments it belongs to, open tasks, conversation id, consent history, campaign history (`campaignRecipients.by_contact`), automation history (`automationRuns.by_contact_status`). |
| `contacts.mutations.create / update` m `[contacts.edit]` | `create` → `upsertContactByPhone`; when the phone exists returns `CONFLICT` with the existing id (UI offers "Open existing"). |
| `contacts.mutations.setConsent / optOut / optIn` m `[contacts.edit]` | Kernel helpers; audited. |
| `contacts.mutations.bulk` m | `{ selection, action }` where `selection` is either explicit ids or a filter. Permission depends on the action (`contacts.delete`, `contacts.export`, `campaigns.manage` for Send campaign). |
| `contacts.mutations.addNote / deleteNote`, `tags.*` CRUD, `tasks.mutations.create / complete / reassign` | Deleting a tag removes its `contactTags` in a background chain. |
| `contacts.actions.export` a `[contacts.export]` | Writes a CSV to Convex storage, returns a short-lived URL; audited with the row count. |

**Profile page** `/dashboard/contacts/[contactId]`: summary header (name, phone, lifecycle, owner, CTAs **Message contact**, **Add to campaign**, **Schedule follow-up**), tabs: Overview (details, consent and communication preferences, tags and segments, custom fields), Conversation (embedded read-only thread + "Open in Inbox"), Campaigns, Automations, Notes and tasks, Activity. Inline edit with validation; consent changes require choosing a source and are written to `consentEvents`.

**Import** `/dashboard/contacts/import` (`StepWizard`, also openable as a dialog from the Create menu):

1. **Upload CSV** — drag and drop, ≤ 10 MB, ≤ 50,000 rows, sample file download. `imports.mutations.generateUploadUrl` → `imports.mutations.create` → scheduled `imports.internal.parse` (action: stream the file, `papaparse`, write `importRows` in chunks of 500, detect headers, suggest a mapping by header-name heuristics).
2. **Map fields** — each column → Name (full) / First name / Last name / Phone (required) / Email / WhatsApp available / Last visit or booking date / Tags (comma-separated) / Preferred service / Birthday / Consent source / custom field / Ignore. Shows the first 5 values per column. Date format selector.
3. **Review duplicates** — `imports.internal.analyze` (chain, 500 rows per step): normalise phones with the business country, mark `invalid`, `duplicate_in_file` (first occurrence wins), `duplicate_existing`, `opted_out` (suppression list). Strategy: Skip / Update empty fields only / Overwrite.
4. **Confirm consent** — one choice for the file: Customer gave permission (`granted`) · Customer transacted with us and can receive service messages (`service_only`) · Unknown consent (`unknown`) · Do not message (`do_not_message`); a mapped consent-source column is stored per row. If `importRequiresConsent` is on, Unknown is disabled.
5. **Tag imported contacts** — existing or new tags; default tag `Imported <date>`.
6. **Start import** — review screen: total rows, valid numbers, invalid numbers, duplicates, contacts without consent, contacts already opted out, and "x of y fit your plan limit". `imports.mutations.start` → `imports.internal.commit` chain (200 rows per step, `upsertContactByPhone` + `setTags`) → `completed`, `import.completed` event, notification. Progress bar is live; the user may leave the page. "Download rows with errors" (CSV).

Other entry points: Add manually (dialog), Capture new leads with a QR code (deep link), Start with sample contacts (demo seed), Import from Google Contacts / Shopify / POS (disabled "Coming soon").

**Empty state.** "Add customers to send campaigns and personalize follow-ups." CTAs: Import contacts, Add contact, Start with sample contacts.

**Acceptance.** Importing the same file twice with "Skip" creates no duplicates; phone uniqueness per business holds under concurrent creates (test); opted-out numbers are never re-subscribed by an import; exceeding the contact limit yields `PLAN_LIMIT` and the Upgrade modal; an Agent cannot export or delete; deleting a contact removes it from lists, static segments and future campaign audiences while its suppression remains.

### 7.4 Segments — Owner A

**Rule model.** `rules = { match: "all" | "any", include: Rule[], exclude: Rule[] }`; a contact is in the segment when the include group matches (by `match`) and no exclude rule matches. Opted-out and deleted contacts are never members for sending purposes.

| Field | Operators | Value |
| --- | --- | --- |
| `lastVisitAt`, `lastInteractionAt`, `lastInboundAt`, `lastCampaignAt`, `createdAt` | `more_than_days_ago`, `less_than_days_ago`, `before`, `after`, `is_set`, `is_not_set` | number / date |
| `tag` | `has`, `has_not` | tag id |
| `source` | `is`, `is_not` | lead source |
| `lifecycleStage`, `leadTemperature` | `is`, `is_not` | enum |
| `consent` | `allows_marketing`, `is` | — / status |
| `channel` | `has_whatsapp`, `sms_only`, `has_sms` | — |
| `preferredService` | `is`, `contains`, `is_set` | text |
| `birthday` | `this_month`, `in_next_days` | — / number |
| `campaignReply` | `replied`, `not_replied`, `reply_contains` | campaign id (+ text) |
| `conversion` | `has_converted`, `not_converted`, `converted_in_last_days` | — / number |
| `owner`, `branch` | `is`, `is_not` | id |
| `custom.<key>` | by field type | value |

`segments/lib.ts`: `evaluateContact(ctx, contact, rules, now): Promise<boolean>` (pure for field rules; indexed lookups for `campaignReply` and `conversion`), `validateRules`, `describeRules` (human-readable sentence), `iterateSegment(ctx, segment, cursor, pageSize)` → `{ contactIds, cursor, done }` used by campaigns and bulk actions.

Value shapes (CC-A-10): day counts are whole numbers 0–3650; dates are epoch ms or `"YYYY-MM-DD"` in the business time zone (`before` = earlier than that day, `after` = later than that day); enum `is`/`is_not` accept one value or a list; `reply_contains` takes `{ campaignId, text }`; `has_whatsapp` means `whatsapp === "yes"` (unknown does not count). Custom fields support `is`, `is_not`, `contains`, `is_set`, `is_not_set`, `gt`, `gte`, `lt`, `lte`, `before`, `after`, `is_true`, `is_false`. At most 20 rules per group. Until `plans/lib.requireFeature` lands, more than 2 rules fails closed with `PLAN_LIMIT` (`core/hooks.requireSegmentRuleAllowance`). A replied/reply-contains rule reads `campaignRecipients.repliedAt` and the conversation's inbound messages after the campaign message.

**Backend.** `segments.queries.list / get / listForPicker / members` (paginated) q `[contacts.view]`; `segments.queries.preview` q `{ businessId, rules }` → scans up to 1,000 most recent contacts and returns `{ scanned, matched, estimatedCount, channel: { whatsapp, smsOnly }, sample: Contact[5], warnings[] }` (exact when `contactCount ≤ 1,000`); `segments.mutations.create / update / archive / duplicate / addContacts / removeContacts / recount` m `[campaigns.manage]`; `segments.internal.recount` chain (500 contacts per step) sets `contactCount` and `countStatus`. Cron (A): nightly recount of dynamic segments used in the last 30 days; a segment edit marks it `stale` and schedules a recount.

**List** `/dashboard/segments`: cards or table (toggle) — name, description, contact count (with "updating…" state), last used, conversion rate (entity stats), created by, Dynamic/Static badge; actions: Use in campaign, Edit, Duplicate, Archive.

**Builder** `/dashboard/segments/new`, `/[segmentId]`: left — name, description, "Include contacts where…" and "Exclude contacts where…" rule rows (field → operator → value), Match all/any toggle; right (sticky) — estimated contact count, channel availability, 5 sample contacts, warnings:

- "128 contacts cannot receive marketing because consent is missing."
- "42 contacts only have SMS, not WhatsApp."
- "This segment includes opted-out contacts. They will be excluded automatically."

Preview refreshes 400 ms after the last change. Trial/Starter are limited to 2 rules (`segment_builder` = basic); adding a third opens the Upgrade modal.

**System segments** (seeded at bootstrap with `segments/lib.seedSystemSegments(ctx, businessId)`, `systemKey`, editable copies): Inactive 60 days, Birthday this month, First-time customers, High spenders (conversion value in the top quartile; hidden until ≥ 20 conversions; needs a conversion-value rule and lands with A2.3), New WhatsApp leads; plus by industry: Open house prospects (real estate), Course enquiries not applied (education), AC service due (HVAC/home services).

**Acceptance.** `evaluateContact` has unit tests for every field/operator pair; preview count equals the exact recount for businesses ≤ 1,000 contacts; a dynamic segment's membership changes when a contact's data changes (next recount) without editing the segment; archived segments cannot be selected for new campaigns but keep history.

### 7.5 Campaigns — Owner A

**List** `/dashboard/campaigns`: tabs All, Drafts, Scheduled, Running, Completed, Failed (pending approval appears under Drafts with a badge). Columns: Campaign name, Channel, Audience, Status, Sent, Delivered, Replies, Conversions, Opt-outs, Created by, Date. Row actions: Open, Edit (draft), Duplicate, Cancel (scheduled/running), Delete (draft). Empty state: "Create your first campaign from a proven template." CTA: New campaign.

**Builder** `/dashboard/campaigns/new` → creates a draft immediately and continues at `/[campaignId]/edit`. `StepWizard`, autosave on every change (`campaigns.mutations.update`, debounced 600 ms), resumable from `builderStep`. Requires `[campaigns.manage]`.

1. **Goal** — cards: Promo, Winback, Appointment reminder, Enquiry follow-up, Review request, Referral request, Event invite, New product or service announcement. Each goal sets recommended templates, default `purpose` (`service` for appointment reminder and enquiry follow-up, otherwise `marketing`), success metric and a compliance note.
2. **Audience** — Choose existing segment (`SegmentPicker`) · Create new segment (opens the builder, returns with the id) · Upload one-time list (import wizard in "campaign list" mode → static segment) · Send to selected contacts (`ContactPicker`, ≤ 500). Shows audience count, WhatsApp reachable, SMS reachable, exclusions (opted out, no consent, invalid number, no channel) and consent warnings from `campaigns.queries.estimate`.
3. **Channel** — WhatsApp only · SMS only · WhatsApp first, SMS fallback · SMS first, WhatsApp follow-up. Options are disabled with a reason when a channel is not connected. Estimated cost: WhatsApp messages × rate, SMS credits (segments × recipients), included plan usage, additional cost. `fallbackAfterMinutes` (default 60) for the fallback strategies.
4. **Message** — campaign name, internal description, template picker or free body, personalisation variables (First name, Business name, Preferred service, Last visit date, Branch, Appointment date, Assigned staff member, custom fields) inserted as `{{token}}`, CTA label + link, media attachment (WhatsApp), separate SMS body when both channels are used. Message helper (AI, `POST /api/dashboard/ai/compose`): Rewrite shorter, Make it warmer, Make it more urgent, Add opt-out language, Generate 3 variations. Live `PhonePreview` for WhatsApp and SMS with character count, SMS segments and template approval status. WhatsApp marketing sends outside the 24-hour window require an approved template: a free body is saved as a new template and submitted for approval from this step.
5. **Review** — cards for Goal, Audience, Channel, Message, Schedule, Estimated cost, Consent and opt-out check, Test message result. Required before launch: send a test message (to the member's own number or a chosen team number); tick "I confirm these contacts agreed to receive this message"; for SMS, confirm opt-out language is present (auto-detected; "Add opt-out language" appends `defaultOptOutText`).
6. **Launch** — Send now · Schedule (date/time in business time zone, inside the send window) · Save draft. Confirmation dialog: audience count, per-channel counts, estimated cost, opt-out exclusions, and "Sending cannot be undone." Typing is not required; the primary button repeats the count ("Send to 832 contacts").

**Launch validation** (`campaigns.mutations.launch`, `[campaigns.send]`; with approval required and no `campaigns.approve` → `submitForApproval` instead): draft complete; audience > 0 after exclusions; channels connected; template approved where required; test sent after the last message edit; confirmations ticked; SMS credits sufficient (reserved at launch: `reserveSmsCredits`); `requireCanSendLive` unless demo channels; schedule in the future and inside the send window.

**Fan-out** (`campaigns/internal.ts`):

1. `materialize({ campaignId, cursor })` — pages the audience with `iterateSegment` (200 per step), runs `checkSendability` per contact and planned channel, inserts `campaignRecipients` (`pending` or `skipped` + `skipReason`), bumps entity stat `queued`/`skipped`; reschedules itself until done, then schedules `dispatch`.
2. `dispatch({ campaignId })` — takes up to 50 `pending` recipients, calls `enqueueMessage` with `scheduledFor = now + i × (1000 / SEND_RATE_PER_SECOND)` (defaults: WhatsApp 20/s, SMS 10/s, demo 50/s), marks them `queued`; reschedules itself after the batch window until none remain.
3. Status updates arrive through `messaging/status.ts`, which updates the recipient row and entity stats (`sent`, `delivered`, `read`, `failed`).
4. `fallbackSweep` (cron, every minute) — for fallback strategies: recipients `failed` with `whatsapp_unavailable` / `invalid` on the first channel, or not `delivered` by `fallbackDueAt`, get the second-channel message (`fallbackMessageId`).
5. `completeCheck` — when no recipient is `pending`/`queued` and the fallback window has passed: status `completed`, release unused credit reservation, emit `campaign.completed`, notify the creator.
6. Replies and conversions: attribution (§5.4) sets `repliedAt` / `convertedAt` / `optedOutAt` on the recipient and bumps entity stats.
7. `launchScheduled` (cron, every minute) launches `scheduled` campaigns whose `scheduledAt ≤ now`; re-validates channel and credits, else marks `failed` with `failureDetail` and notifies.
8. Cancel: `scheduled`/`running` → `cancelled`; `deliver` checks campaign status before sending and marks unsent messages `failed / cancelled`; already-sent messages are unaffected (the dialog says so with counts).

**Detail** `/dashboard/campaigns/[campaignId]`: summary metrics; funnel (queued, sent, delivered, read where available, replied, converted, opted out); Replies list (links to conversations); Conversion list; message preview; audience breakdown (channel, exclusions by reason); timeline (campaign events); cost breakdown. **Failed delivery panel**: failed count, reason categories (Invalid number, Opted out, WhatsApp unavailable, Template not approved, Insufficient SMS credits), Retry where possible (`provider_error`, `insufficient_credits` after top-up, `template_not_approved` after approval), Export affected contacts. **Recommended actions**: Create follow-up for people who replied, Send SMS fallback to WhatsApp non-deliveries, Save audience as segment, Duplicate campaign.

**Backend summary.** Queries `[contacts.view]` + campaign read: `list`, `get`, `estimate`, `recipients` (paginated by status), `replies`, `conversions`, `funnel`, `timeline`, `listForPicker`. Mutations: `create`, `update`, `sendTest`, `submitForApproval`, `approve`, `reject`, `launch`, `schedule`, `cancel`, `duplicate`, `remove`, `createDraftForContacts`, `saveAudienceAsSegment`, `createFollowUp`, `sendFallbackNow`, `retryFailed`. `seedDemo` helper creates two completed sample campaigns with realistic stats.

**Implementation notes (CC-A-12).**
- **No crons.** Scheduled launches use `scheduler.runAt(scheduledAt, launchScheduled)`, which re-validates. Each dispatch batch schedules its own `fallbackSweep` at the batch's fallback deadline. `completeCheck` reschedules itself until nothing is pending, queued or awaiting a fallback.
- **Fallback.** After a fallback the recipient's `channel` becomes the second channel and `fallbackMessageId` is the message it follows; receipts for the superseded first message are ignored. A first message still `queued` is cancelled. Additive indexes `campaignRecipients.by_fallback_message` and `by_campaign_fallback` support this.
- **Launch requirements.**
  - Any strategy that includes WhatsApp needs an approved template.
  - The test send must come after the last message or channel edit; an edit clears `campaign.test`. The test is sent as an agent test message and is not counted in campaign stats.
  - SMS marketing must contain opt-out language (STOP, unsubscribe or opt out).
- **Estimate.** Plans up to 1,000 audience contacts. For larger audiences the total comes from the segment's fresh recount, else it is extrapolated.
- **Approval.** `approve` sends immediately, or schedules when the requested time is still ahead. `reject` returns the campaign to draft with the reason in `failureDetail`.
- **Contacts audience.** "Contacts" audiences are capped at 1,000 (`createDraftForContacts`, `update({ contactIds })`).
- **Entity stat keys.** `queued`, `skipped`, `sent`, `delivered`, `read`, `failed`, `fallbacks`, `replies`, `opt_outs`, `conversions`, `credits_used`. Credits used are tracked so unused reservations are released at completion or cancellation.
- **Deferred to A2.5 (detail-page actions).** `saveAudienceAsSegment`, `createFollowUp` (needs `tasks/lib`), `sendFallbackNow`, `retryFailed`. `convertedAt` comes with B's `recordConversion`.

**Acceptance.** No contact receives the same campaign twice (unique `by_campaign_contact`, test with concurrent dispatch); opted-out, no-consent and invalid contacts are never messaged and are counted in exclusions; a 5,000-recipient demo campaign completes without transaction-limit errors; list and detail counters match `campaignRecipients` counts exactly at completion; cancelling mid-send stops further sends within one batch; estimate cost matches the final cost for SMS within the segments calculation.

### 7.6 Automations — Owner A

**List** `/dashboard/automations`: columns Name, Trigger, Channel, Status (toggle Active/Paused), Contacts entered, Replies, Conversions, Last run. Template gallery (categories: Lead capture, Enquiry follow-up, Dormant customer winback, Appointment reminder, Review request, Referral prompt, Birthday offer, Payment reminder, Post-service follow-up) → "Create automation from template" dialog (name, channel, preview of steps). Empty state: "Automations follow up with customers even when your team is busy." CTA: Browse templates.

**Triggers** (`triggerType` + `triggerConfig`):

| Type | Config | Fired by |
| --- | --- | --- |
| `inbound_message` | channel?, `firstMessageOnly`, `keywordContains?` | `message.inbound` / `enquiry.created` |
| `capture_link` | link ids or any, kind? | inbound carrying a `refToken` |
| `contact_created` | sources? | `contact.created` |
| `tag_added` | tag id | `setTags` |
| `inactivity` | days, basis `lastVisitAt` \| `lastInteractionAt` | daily cron scan (contacts crossing the threshold that day) |
| `date_field` | field `birthday` \| `custom.<dateKey>`, offset days (±), time of day | daily cron scan (appointment and payment reminders use a custom date field) |
| `conversation_closed` | — | `conversation.closed` |
| `conversion_recorded` | type? | `conversion.recorded` |
| `campaign_reply` | campaign id or any | attributed `message.inbound` |
| `manual` | — | "Enrol in automation" from a contact, a segment or the API |

**Blocks** (node `type` → `config`; edges carry `branch`):

| Block | Config | Branches |
| --- | --- | --- |
| `trigger` | as above | `default` |
| `wait` | `{ amount, unit: minutes \| hours \| days }` or `{ untilTime: "HH:mm" }` | `default` |
| `condition` | `{ rules }` (segment rule shape) or `{ contextKey, op, value }` or `{ replyContains }` | `yes`, `no` |
| `send_whatsapp` | `{ templateId? , body? }` | `default` |
| `send_sms` | `{ body }` | `default` |
| `ask_question` | `{ channel, body, saveAs, expects: text \| choice, choices?: string[], timeoutMinutes }` | `reply` or one per choice, `timeout` |
| `tag_contact` | `{ add: tagIds, remove: tagIds }` | `default` |
| `update_contact` | `{ field, value \| fromContext }` | `default` |
| `assign_conversation` | `{ userId \| "auto" }` | `default` |
| `create_task` | `{ title, dueInMinutes, assignee: userId \| "conversation_assignee" }` | `default` |
| `notify_team` | `{ to: userIds \| permission, message }` | `default` |
| `mark_converted` | `{ type, valueMinor? }` | `default` |
| `stop` | — | — |

**Runtime** (`automations/internal.ts`).

- `matchTriggers(ctx, event)` (called from `recordEvent`): finds `active` automations by `by_trigger`, checks config, re-entry rule (`never` / `after_completion` / `always`; never more than one active run per automation and contact), consent (the contact must be messageable for the first send block's purpose), then inserts an `automationRuns` row on the **published** graph and schedules `step`.
- `step({ runId, wakeToken })` (internal mutation): ignore if `wakeToken` differs or the run is terminal; execute nodes in sequence, at most 25 per invocation and `MAX_STEPS_PER_RUN = 200` overall; log each to `automationRunSteps`. `wait` → `waiting_time`, increment `wakeToken`, `scheduler.runAt(waitUntil, step)`. `ask_question` → send, `waiting_reply`, schedule the timeout with the new token. Sends go through `enqueueMessage` (`source.type = "automation"`); a blocked send logs the reason and follows `default` (the run continues) unless the reason is `opted_out` (run stops).
- Reply routing: the inbound pipeline looks up `by_contact_status = waiting_reply`; it stores the answer in `context[saveAs]`, picks the branch (choice match is case-insensitive, by number or text; otherwise `reply`), increments `wakeToken`, schedules `step`.
- Stop rules: opt-out stops all runs; an agent reply pauses/stops the active run when `pauseAutomationOnAgentReply`; pausing or archiving an automation stops scheduling new runs and, on archive, stops active runs; "Stop" on a single run from the Inbox context panel.
- Quiet hours: marketing sends are deferred by the engine; the run waits for the deferred time before continuing.
- Cron (A): daily at 03:00 business time is approximated by an hourly sweep `automations.internal.dailyScan` that processes businesses whose local hour is 8, paging contacts 500 per step, for `inactivity` and `date_field` triggers.

**Implementation notes (CC-A-16).**
- **Versioning.** Runs execute the snapshot in the new `automationVersions` table for their `automationVersion` (additive table; `automations` gains the index `by_status_trigger`). `updateGraph` bumps `version`; `activate` publishes the current version. In-flight runs keep their version.
- **Trigger events.** `recordEvent` calls `matchTriggers` for `message.inbound` (`inbound_message`, `capture_link`, `campaign_reply`), `contact.created`, `conversation.closed` and `conversion.recorded`. `message.inbound` carries `firstInbound` (for `firstMessageOnly`) and `resumedRun` (a reply consumed by a waiting question starts no trigger).
- **Tag triggers.** `tag_added` comes from `setTags`; tags added by an automation don't trigger other automations, to prevent loops.
- **Unmatched replies.** An unmatched reply to a choice question keeps the run waiting.
- **Conditions.** They also support `gte` / `lte` on a saved answer, for ratings.
- **Test runs.** They aren't attributed to the automation: no stats, no reply attribution.
- **Blocks that depend on Agent B.** `assign_conversation`, `mark_converted` and `create_task` call B's helpers and log a skipped step when a helper refuses. `notify_team` uses the notification type `follow_up_due` until a dedicated type exists.
- **Daily scan.** An hourly cron (`automation daily scan`) processes businesses at local 08:00. `date_field` runs start at that scan; a per-trigger time of day is not supported yet.
- **For Agent B's Inbox `sendMessage`.** Call `automations/lib.pauseRunsOnAgentReply(ctx, conversationId)`.

**Builder** `/dashboard/automations/[automationId]` (`@xyflow/react`, full height): canvas with the trigger at the top, "+" handles to add a block from a palette (grouped: Messages, Logic, Actions), drag to rearrange, edge labels for branches; right panel configures the selected block (forms with validation, variable picker, template picker); top bar: name, status, Save (draft autosave), Test, Activate/Pause, version indicator ("Draft has unpublished changes"). Mobile: read-only vertical step list with a notice that editing needs a larger screen.

**Validation** (`automations/lib.validateGraph`, shown as a checklist and as node badges): exactly one trigger; every non-terminal branch connected; no cycles without a `wait` or `ask_question`; send blocks have content; WhatsApp template sends reference an approved template; required config present; referenced tags/users/templates exist. **Warnings**: Missing channel connection · Missing consent (trigger population includes contacts without marketing consent) · Template pending approval · Branch phone number not configured.

**Testing** (before activation): Test contact preview (pick a contact, see rendered messages) · Simulate path (`automations.queries.simulate` — dry run choosing branches via given answers, no sends, returns the visited nodes and rendered messages) · Send test to my phone (a real run with `isTest`, waits shortened to 5 s, sends only to the member's phone) · Validation checklist. **Activate** confirmation dialog: trigger summary, estimated contacts affected per week (from event history), channels, consent note. Activation publishes the graph (`publishedGraph`, `publishedVersion`) and calls `requireWithinLimit("activeAutomations")` and `requireFeature("automations")` — the second active automation on Starter throws `PLAN_LIMIT` → "Upgrade to unlock Automations".

**Backend summary.** Queries: `list`, `get`, `runs` (paginated), `runDetail`, `templates` (system gallery), `simulate`. Mutations `[automations.manage]`: `createFromTemplate`, `create`, `updateGraph`, `rename`, `activate`, `pause`, `archive`, `duplicate`, `enrol`, `stopRun`, `testRun`.

**Acceptance.** The example flow (New WhatsApp enquiry from QR → thanks + ask service → if waxing ask preferred date → assign front desk → wait 1 day → if no reply send follow-up) can be built, tested, activated and observed end to end on the demo channel; editing an active automation does not change in-flight runs; a stale wake-up after a reply does nothing; an opted-out contact never receives a later step; runtime unit tests cover every block and branch.

### 7.7 Templates — Owner A

**Library** `/dashboard/templates`: tabs "My templates" and "Culio library"; filters Industry, Goal, Channel, Approval status, Created by; cards: name, message preview, best for, channel, last used, performance average (reply rate from entity stats; "No data yet" below 30 sends). Card actions: Use in campaign, Edit, Duplicate, Archive. Library cards: Preview, "Use template" (clones into the business as a draft).

**System catalog** — `convex/templates/system.ts`, ≥ 24 entries keyed by `systemKey`, covering: Beauty winback, Restaurant promo, Rainy day promo, Real estate lead qualification, Open house follow-up, Home service quote request, AC servicing reminder, Education admissions follow-up, Course admissions follow-up, Review request, Referral request, Appointment reminder, New enquiry follow-up, Birthday offer, Payment reminder, Post-service follow-up, Event invite, New service announcement (some in both WhatsApp and SMS variants). Each entry: name, category, industry, bestFor, channel, body, variables, estimated setup time, recommended channel. Copy uses `{{first_name}}`, `{{business_name}}` and the city where natural ("Rainy day in {{city}}").

**Editor** `/dashboard/templates/new`, `/[templateId]`: Template name, Category, Channel (WhatsApp / SMS / Both), Language, Message body with variable chips, Variables list with sample values, Buttons or reply options (WhatsApp; v1 UI allows up to 3 quick replies or up to 2 URL/call buttons — validate against the current Meta template rules in the adapter), Compliance footer (prefilled from `defaultOptOutText` for marketing categories). Live `PhonePreview`. Validation: WhatsApp body ≤ 1,024 characters, variables only from the allowed list, no variable at the very start or end for WhatsApp marketing templates, SMS segment counter with a warning above 3 segments.

**States.** Draft → Submitted for approval → Approved / Rejected (with reason; "Edit and resubmit") → Archived. SMS-only templates skip approval (`approved` on save). WhatsApp note shown in the editor and picker: "Some outbound WhatsApp messages may require template approval before they can be sent." Submitting calls the channel's adapter `submitTemplate` (demo: auto-decision after 20 s; Meta: Phase 4, status arrives by webhook → `template.status_changed` event + notification "Template rejected").

**Backend.** Queries: `list`, `get`, `library`, `listForPicker({ channel, approvedOnly })`. Mutations `[templates.manage]`: `create`, `update` (editing an approved WhatsApp template creates a new draft version), `submit`, `archive`, `duplicate`, `useSystem`. `seedDemo`: clone the six most relevant system templates for the business industry, approved.

**Acceptance.** A rejected template cannot be used in a campaign or automation; variables render with real contact data in previews and sends; cloned system templates are independent of the catalog; template status changes reach the Home attention queue.

### 7.8 Analytics — Owner B

All charts read `statsDaily` through `readStats` and entity tables through `readEntityStats`; nothing scans `messages`. Global controls: date range, compare to previous period, channel filter, branch filter (Pro). Requires `[analytics.view]`. Rates are computed client-side from counts (delivery = delivered/sent, reply = replies/delivered, conversion = conversions/delivered, opt-out = opt_outs/delivered) and show "—" when the denominator is 0.

| Section | Plan | Content |
| --- | --- | --- |
| Overview `/dashboard/analytics` | all | Total messages sent, Delivery rate, Reply rate, Conversion rate, Average response time, New leads, Reactivated customers, Bookings or quotes, Opt-out rate; trend chart; top 3 insights. |
| Campaign performance `/campaigns` | all | Performance over time, Campaign comparison (bar), Reply rate by segment, Conversion rate by campaign type, Opt-out rate by campaign. Table: Campaign, Audience, Sent, Delivered, Replies, Conversions, Cost, Cost per reply, Cost per conversion (sortable, CSV export on Pro). |
| Inbox performance `/inbox` | `standard_analytics` | New conversations, First response time, Resolution time, Conversations by assignee, Open vs closed, Hot leads waiting (live count), Conversion by assignee. |
| Lead sources `/lead-sources` | `standard_analytics` | Leads by source (WhatsApp link, QR code, Website, Instagram, Google Business, Ads, Manual import, Referral), Conversion by source, Cost per lead where a cost is known. |
| Automations `/automations` | `standard_analytics` | Entered, completed, replies, conversions per automation; drop-off per step (from `automationRunSteps` aggregates maintained as entity stats `node:<id>`). |
| Segments `/segments` | `advanced_analytics` | Size over time (recount snapshots), reply and conversion rate by segment. |
| Revenue or conversion attribution `/revenue` | `advanced_analytics` | Conversions and revenue by campaign, automation, source, assignee, type; reactivated customers; conversions table with links. |
| Channel costs `/costs` | `advanced_analytics` | WhatsApp vs SMS spend over time, SMS credits used, cost per delivered message, cost per reply, by campaign. |

Gated sections render a blurred preview with the Upgrade CTA (`FeatureGate`). Backend: `analytics.queries.overview / campaigns / inbox / leadSources / automations / segments / revenue / costs`, each `{ businessId, fromDay, toDay, channel?, compare? }`; `analytics.actions.exportCsv`.

**Acceptance.** For a seeded dataset, every number on Overview equals an independent recount in tests; changing the range never triggers more than O(days × shards) document reads per metric; time zone boundaries follow the business time zone.

### 7.9 Channels and capture links — Owner A

**Overview** `/dashboard/channels`: cards for WhatsApp Business, SMS, QR codes, Website widget, Instagram link, Google Business link. Each card: connection status badge, last activity, setup progress (step n of m), usage this period, CTA (Connect / Continue setup / Manage / Reconnect / Create). Requires `[channels.manage]` to change; everyone with dashboard access can view status.

**WhatsApp setup** `/dashboard/channels/whatsapp` (`StepWizard`, 7 steps; state persisted in `channels.setupStep`/`status`): 1 Connect Meta Business account → 2 Select WhatsApp Business Account → 3 Add or select phone number → 4 Verify phone number → 5 Configure business profile (display name, about, address, logo) → 6 Submit templates if needed (suggests the business's draft templates) → 7 Test message (send to your own number). Status badges: Connected, Pending verification, Needs action, Disconnected. Until Phase 4 the "Connect" path requires `live_channels` and the Meta env configuration; otherwise the wizard explains what is needed and offers "Continue with demo channel" and "Book a setup call". Manage view after connection: number, quality rating, messaging tier, business profile, disconnect (confirm dialog), reconnect.

**SMS setup** `/dashboard/channels/sms` (5 steps): 1 Choose country → 2 Set sender name or phone number (sender ID rules: 3–11 alphanumeric characters; notes that named senders are usually one-way) → 3 Confirm allowed message types (marketing / service; local registration notice) → 4 Add billing or credits (deep link to add credits) → 5 Send test SMS. States: Not started, Add sender name, Verify country support, Add credits or choose plan, Connected.

**Backend.** `channels.queries.list / get / summary`; `channels.mutations.startSetup / saveStep / setDefault / disconnect / sendTest / simulateInbound`; `channels.actions.completeWhatsappSignup` (Phase 4); `channels/lib.ensureDemoChannels(ctx, businessId)` (called by bootstrap). Channel status changes emit `channel.status_changed` and notify `[channels.manage]` members.

**Capture links and QR generator** `/dashboard/channels/qr`: list (name, kind, scans, leads, conversion, created) + "Generate QR code" dialog/page. Use-case presets: Store counter, Menu or service list, Flyers, Instagram bio, Event booth, Real estate sign. Fields: QR name, Destination channel (WhatsApp/SMS), Default opening message, Tags to apply, Assignee, Branch. Output: Download PNG, Download SVG (`qrcode`, rendered client-side, with optional logo), Copy link, Preview scan result (phone mock showing the prefilled chat).

- Link format: `https://<site>/l/<code>` → route handler records `capture.scanned` (no cookies, no PII) and redirects to `https://wa.me/<number>?text=<openingMessage + " (ref " + refToken + ")">` or `sms:<number>?&body=…`.
- Attribution: the inbound pipeline extracts `refToken` (4–6 characters, unique per business) from the first message, sets contact `source` by link kind, applies tags, assignee and branch, sets `conversation.sourceCaptureLinkId`, and fires `capture_link` automations. The token is stripped from the preview text shown in the Inbox.
- Website widget, Instagram link, Google Business link are capture links of other kinds with their own copy and install instructions; `/widget.js?code=<code>` renders a floating click-to-chat button (no tracking beyond the redirect).
- Feature gate: `qr_capture` (Growth+; allowed on demo channels during trial).

**Implementation notes (CC-A-13).**
- **Codes and markers.** `code` is 8 characters (`a–z`, `2–9`, no look-alikes), unique across businesses. `refToken` is `REF-XXXXX`, unique per business. Neither changes after creation, so printed QR codes keep working.
- **Plan gates.** Links on demo channels are always allowed. Links on live channels need `qr_capture` and `live_channels`, so trials stay demo-only.
- **Redirect target.** `redirectTarget` is null for demo channels, which have no number; the dashboard shows the prefilled text and "Simulate customer message" instead.
- **Link stats.** Entity stats per link: `scans`, `messages`, `leads`.
- **Scan recording.** `capture/lib.recordScan` records `capture.scanned`. `/l/[code]` reaches it through `capture.redirects.scan`, a public anonymous mutation (CC-A-14): it is the documented exception to `requireMember`, because a QR code is opened by anonymous customers. It takes only the code and returns only what the QR code already contains. Demo links render an explanation page. `/widget.js` builds the click-to-chat button without calling Convex.
- **WhatsApp adapter.**
  - Channel credentials are stored as encrypted JSON `{ accessToken }` in `channelSecrets` and decrypted only inside the `deliver` action.
  - `/whatsapp/webhook` (Convex HTTP): GET handshake and POST events, limited to 256 KB. `messaging/webhooks.processMetaWebhook` verifies the signature and applies the events idempotently (CC-A-14).
  - Inbound events carry the provider account (Meta `phone_number_id`), the sender's profile name (the first name of a new contact) and Click-to-WhatsApp ad referrals (source `ads`, `sourceDetail` = ad id).
  - Submitting templates to Meta needs an action and stays with A4.2; `templates.mutations.submit` remains demo-only.

**Channel management (CC-A-15).**
- `channels.queries.list` and `overview` are readable by any member; credentials are never returned.
- `channels.mutations.connectDemo` ("Continue with demo channel", which also reconnects a disconnected demo channel), `setDefault`, `disconnect` (emits `channel.status_changed`, audits, notifies `channels.manage` members) and `sendTest` are `[channels.manage]`. A WhatsApp test uses the first approved template.
- `segments.queries.ruleOptions` (tags, members, branches, custom fields, sent campaigns) feeds A's pickers until Contacts (B1.1) publishes its own.

**Acceptance.** Scanning a QR (opening `/l/<code>`) and sending the prefilled message creates a tagged, assigned lead with the right source; unknown codes return 404 without leaking business data; disconnecting a channel raises the disconnected banner and blocks sends with `channel_disconnected`.

### 7.10 Integrations and API — Owner A

**Cards** `/dashboard/integrations` (status, benefit, setup CTA, required plan badge when gated by `integrations`): Instagram (tracked link for bio/stories), Google Business Profile (tracked chat link), Website form, Meta ads (Click-to-WhatsApp attribution — referral data from the WhatsApp webhook sets source `ads`), CSV import (deep link), Zapier or webhook. "Coming soon" cards (disabled, "Notify me" records interest in `integrations.config`): Booking tools, POS systems, Shopify, Calendars, HubSpot, Stripe.

**Website form** `/dashboard/integrations/website_form`: generates `publicKey`; shows an HTML snippet and a hosted endpoint `POST https://<convex-site>/hooks/lead/<publicKey>` accepting `{ name, phone, email?, message?, consent: boolean, source? }`. Rules: rate limit 30/min per key, 16 KB body, honeypot field, phone validation, consent stored as `granted` only when `consent === true` (else `unknown`), creates/updates the contact (source `website`), opens a conversation with a system line containing the message, fires triggers.

**Zapier / webhooks.** Inbound: the same lead endpoint. Outbound: `webhookEndpoints` subscribe to event types (`contact.created`, `enquiry.created`, `message.inbound`, `conversion.recorded`, `campaign.completed`, `contact.opted_out`); deliveries are signed (`X-Culio-Signature: sha256=<hmac of raw body>` + timestamp), retried 5 times with backoff, auto-paused after 20 consecutive failures; delivery log in the UI.

**API** `/dashboard/settings/api` (feature `api_webhooks`): create/revoke API keys (shown once, stored hashed, prefix `ck_live_`), scopes `contacts:write`, `messages:write`, `events:read`. Convex HTTP `/api/v1/contacts` (POST upsert), `/api/v1/messages` (POST → `enqueueMessage`, source `api`, full sendability rules), `/api/v1/automations/:id/enrol`. Bearer auth, 60 requests/min per key, JSON errors with the §5.9 codes.

**Acceptance.** A form submission creates a lead visible in the Inbox within 2 s; replayed or oversized requests are rejected; outbound webhook signatures verify with the documented recipe; revoked keys fail immediately.

**Implementation notes (CC-A-17).**
- **Gating.** The website form needs `integrations`. API keys and webhooks need `api_webhooks`. Instagram and Google Business cards follow `qr_capture`. Setup is `[integrations.manage]`; "Notify me" is open to any member. A key stops working while the plan lacks `api_webhooks`, and deliveries stop too.
- **Rate limits and replays.** The additive table `requestGuards` holds fixed one-minute windows: 30 per form, 60 per API key. A rate-limited request gets `429` with `Retry-After`. A website-form body identical to one in the last 10 minutes is a replay and gets `409`. The guard runs in its own mutation, so counters commit even when the request then fails. The hourly `integrations cleanup` cron deletes expired guard rows, and deliveries older than 30 days.
- **Website form.**
  - `POST /hooks/lead/wf_<key>` accepts JSON or URL-encoded fields, with CORS `*`.
  - The honeypot field is `company_website`: when it is filled, the request returns `200` and is dropped.
  - The contact's source is `website`; `source` from the body becomes `sourceDetail`. A tick grants consent, but never overrides an opt-out.
  - A `system` line goes into the conversation, and the conversation is marked as needing a reply (unread, SLA).
  - Emits `enquiry.created` and notifies `inbox.manage` members.
- **Webhooks.**
  - HTTPS only; loopback, private and single-label hosts are refused; redirects are not followed; 10 s timeout.
  - Retries after 1 min, 5 min, 30 min, 2 h and 12 h (6 attempts in all). Each failed attempt increments `failureCount`; at 20 the endpoint is `paused` (audited); the first success resets it.
  - Signature: `X-Culio-Signature: sha256=<hex HMAC-SHA256 of "<X-Culio-Timestamp>.<raw body>">`. The timestamp is signed so receivers can reject replays. Other headers: `X-Culio-Event` and `X-Culio-Delivery`.
  - The secret (`whsec_…`) is shown once, encrypted with `MESSAGING_ENCRYPTION_KEY`, and can be rotated. Payload: `{ id, type, createdAt, data: { summary, contact?, conversationId?, campaign?, message?, channel?, source?, value?, conversionType? } }`.
- **API.**
  - Keys are `ck_live_` + 43 characters. Only the SHA-256 is stored. They are generated in actions, so the randomness is never replayed.
  - `POST /contacts` returns `201` when created and `200` when updated. Tags are matched by name, and unknown names are returned rather than created.
  - `POST /messages` returns `202` and requires `to` or `contactId`. `purpose` defaults to `marketing`. A blocked send returns `422 SEND_BLOCKED` with `reason`.
  - `POST /automations/:id/enrol` uses `messages:write` and accepts at most 200 `contactIds` or `phones`.
  - `GET /events?since=&limit=≤100&type=` (`events:read`) returns the webhook event types in the webhook payload shape.
  - HTTP statuses: `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `VALIDATION` and `SEND_BLOCKED` 422, `CONFLICT` and `CHANNEL_NOT_READY` 409, `PLAN_LIMIT` and `INSUFFICIENT_CREDITS` 402, `RATE_LIMITED` 429. The JSON body is `{ error: { code, message, field?, reason?, retryAfter? } }`.

### 7.11 Settings — Owner B (API section: A)

Left sub-navigation (tabs on mobile). `[settings.manage]` unless stated; every change is written to `auditLog`.

| Section | Content |
| --- | --- |
| Business profile | Business name, Industry, Country and city, Time zone, Currency, Website, Social links, Logo (Convex storage, ≤ 2 MB), Brand color. |
| Branches | List + editor: Branch name, Address, Phone number, Opening hours, Assigned team members, Default WhatsApp or SMS sender. More than one branch requires `multi_branch` / `branches` limit. |
| Team and roles `[team.manage]` | Members table (name, email, role, branches, status), Invite team member dialog (email, role, branches) → `invites` + Resend email with `/invite/<token>` (7-day expiry, single use, token stored hashed); resend/revoke invite; change role; remove member (their conversations become unassigned; confirm dialog with count); transfer ownership (owner only). Seats limit → Upgrade modal. Read-only permissions matrix (§5.2). |
| Messaging preferences | Default send window, Quiet hours, Time zone handling (business / contact), Default opt-out text, Language preference, Auto-assignment rules, Follow-up SLA, Require campaign approval, Pause automations when an agent replies. |
| Consent and opt-out | Opt-out keywords (default STOP, UNSUBSCRIBE, NO, CANCEL), Consent sources, Marketing vs service message rules (`marketingRequiresExplicitConsent`), Suppression list (search, add number, remove with reason, import/export), Double opt-in toggle, Import consent requirements, Audit log (consent events + suppression changes, filterable, exportable). |
| Custom fields (`custom_fields`) | Create/edit/archive fields (text, number, date, select, boolean); keys are immutable; fields appear in contact profile, import mapping, segment rules and template variables. |
| Notifications | Per-user matrix of events × channels (In-app, Email, WhatsApp internal alerts; Browser push shown as "Later"). Events: New hot lead, Assigned conversation, Campaign completed, Template rejected, Billing issue, Low SMS credits, Automation failure. |
| Security | Signed-in account, sign out everywhere else (Better Auth session revoke), recent audit log for the workspace. |
| Data import and export | Import history (status, counts, download errors), Export contacts, Export conversations (CSV, background job + notification), Delete sample data, Request workspace deletion (owner only, typed confirmation; soft-locks the workspace and emails support). |
| API and webhooks (A) | See §7.10. |

Backend: `workspace.queries.settings / members / invites / branches / customFields / auditLog / suppressions`; mutations `updateBusiness`, `updateMessagingSettings`, `updateConsentSettings`, `branches.*`, `members.invite / resendInvite / revokeInvite / acceptInvite / changeRole / remove / transferOwnership`, `customFields.*`, `suppressions.add / remove`, `notifications.mutations.setPrefs`.

**Acceptance.** Role changes take effect on the next request (no stale access); an invite can be accepted once, only by a signed-in verified user whose email matches the invite; removing the last owner is impossible; an Agent opening `/dashboard/settings/*` gets a "No access" state and the server rejects the queries.

### 7.12 Billing, pricing and upgrade — Owner B

**Billing overview** `/dashboard/billing` `[billing.view]`: Current plan + status, Renewal date / access expiry (reuse the labels from the current dashboard: "Current period ends", "Access expires", "Access ends"), Included usage, Used messages, WhatsApp usage, SMS credit usage and balance, Team seats (used/limit), Active automations (used/limit), Contacts (used/limit), Payment method and Invoice history (button to the existing Bachs portal via `manageBilling`; prepaid GHS payments listed from `billingPayments`), "Add SMS credits", "Change plan". `[billing.manage]` (owner) for any action that starts a checkout or opens the portal.

**SMS credits.** `smsCreditLedger` is insert-only; `businessUsage.smsCreditBalance` changes only on purchase/grant, single sends, campaign reservation and settlement. "Add SMS credits" dialog: pack selector (packs and prices from `convex/lib/plans.ts`, placeholders until D5), creates a one-time Bachs checkout following the existing prepaid pattern (reservation row, signed `collection.succeeded` webhook grants credits exactly once). Until D5 is decided the dialog shows the packs with "Contact us to add credits"; on non-production deployments a "Grant test credits" control calls `plans.mutations.devGrantCredits`.

**Pricing page** `/dashboard/billing/plans`: plan comparison table (Free Trial, Starter, Growth, Pro, Business) with the feature rows from the product spec, Current plan badge, Recommended plan badge (Growth), Monthly/Annual toggle, Usage calculator (contacts, monthly SMS, seats → suggested plan + estimated SMS cost), Add-on pricing (extra SMS credits, seats, contacts, branches), FAQ accordion, Contact sales CTA for Business (existing Cal booking). Prices come from the server (`plans.queries.catalog`, which reuses `regionalPricing` for the Growth price); tiers without a configured price show "Talk to us" instead of a price.

**Checkout.** Growth uses the existing flow unchanged (`startCheckout` → Bachs; `/billing/return`). Task B3.4 adds config-driven tiers: `billing.plan` gains optional literals `starter` and `pro`; products and prices are read from server env/catalog; the webhook's catalog validation (`subscriptionSnapshot`) is extended to the configured products only. Unconfigured tiers are not purchasable. No client-supplied price, currency or plan id is ever trusted (same rule as today).

**Upgrade modal** (`UpgradeModal`, opened by `useUpgradeGate` or automatically by `runAction` on `PLAN_LIMIT`): title "Upgrade to unlock {feature}", short benefit statement, feature preview illustration, current plan limitation ("Starter includes 1 automation"), recommended plan, price and billing period, CTA **Upgrade now** (→ checkout or plans page), secondary **Compare plans**. Triggers to verify: creating a second automation on Starter, importing contacts above the plan limit, adding another team member, opening advanced analytics, creating a second branch.

**Usage warnings.** Keys: `contacts`, `smsCredits`, `seats`, `activeAutomations`. `plans.internal.usageSweep` (cron, hourly) and inline checks set `businessUsage.warnings[key]` to 70 / 90 / 100 and notify once per threshold: 70% soft banner (dismissible), 90% stronger banner, 100% action blocked or top-up prompt. Copy: "You have used 90% of your SMS credits." · "You are close to your contact limit." · "Your WhatsApp template is pending approval." (info banner on Campaigns). Payment failed banner: "We could not process your payment. Update your billing details to keep campaigns running." (CTA: Update billing).

**Acceptance.** Entitlements derive only from server billing state; a lapsed subscription downgrades to `trial_expired` behaviour without data loss; the existing billing tests still pass unchanged; `PLAN_LIMIT` from any module opens the same modal with the right copy.

### 7.13 Notifications — Owner B

`notify()` inserts in-app rows for the resolved recipients (respecting `notificationPrefs`, defaults: in-app on for all; email on for Billing issue, Template rejected, Automation failure, Low SMS credits) and schedules emails through Resend (batched per user per 5 minutes). "WhatsApp internal alerts" send a service message to the member's phone through the business's own WhatsApp channel when connected (off by default). Bell: unread count, list grouped by day, mark all read, deep links. Types: `hot_lead`, `conversation_assigned`, `sla_breached`, `follow_up_due`, `campaign_completed`, `campaign_failed`, `campaign_needs_approval`, `template_rejected`, `template_approved`, `billing_issue`, `low_sms_credits`, `usage_limit`, `automation_failure`, `channel_disconnected`, `import_completed`, `export_ready`, `member_joined`.

### 7.14 Dialog inventory

Rules for all dialogs: state the consequence clearly; show the affected count for bulk actions; plain language; destructive actions visually distinct (destructive button, never the default focus); for message sending always show audience count, cost estimate and consent status. Mobile: full-screen.

| Dialog | Owner | Notes |
| --- | --- | --- |
| Create campaign (goal quick-pick) | A | From the Create menu; then the builder. |
| Launch campaign confirmation · Schedule campaign · Send test message | A | §7.5. |
| Create segment (quick, from audience step) | A | |
| Connect WhatsApp · Generate QR code | A | |
| Create automation from template · Activate automation confirmation | A | |
| Import contacts · Resolve duplicate contacts · Add tag | B | Import also exists as a page. |
| Assign conversation · Close conversation · Mark as converted · Create follow-up task · Save reply template | B | |
| Invite team member | B | |
| Add SMS credits · Upgrade plan | B | |
| Delete or archive confirmation (`ConfirmDialog`) | kit (B), used by both | |

### 7.15 Empty, error and edge states

- Every list has loading skeletons, an empty state with the copy from §7 and at least one CTA, a filtered-empty state ("No results. Clear filters"), and an error state with Retry.
- **Failed message delivery**: failed count, reason categories, Retry where possible, Export affected contacts (campaign detail, automation runs, inbox bubble).
- **Disconnected channel** banner: "WhatsApp is disconnected. Campaigns and inbox replies may be paused." CTAs: Reconnect, View setup. Scheduled campaigns on that channel are held and flagged.
- **Compliance warning** (audience step, review, segment builder): "This audience includes contacts without marketing consent. Culio will exclude them from this campaign."
- **Payment failed** banner (§7.12).
- Offline/reconnecting: a slim "Reconnecting…" indicator from the Convex connection state; composer keeps the draft.
- Permission denied: in-place "You don't have access to this" with the role needed; never a blank page.
- Not found (deleted entity or wrong business): friendly 404 inside the shell with a link back to the list.
- Long-running jobs (import, export, recount, fan-out) always show progress and survive navigation.

### 7.16 Responsive behaviour

| Breakpoint | Layout |
| --- | --- |
| Desktop ≥ 1024 px | Persistent sidebar, multi-column inbox, large charts, centered modals. Best for campaign creation, inbox triage, analytics, automation builder. |
| Tablet 768–1023 px | Collapsible sidebar, two-column inbox, bottom sheets for details. |
| Mobile < 768 px | Bottom navigation, stacked cards, full-screen modals, simplified charts (single series, horizontal scroll for tables → card lists). Priority flows: inbox replies, quick monitoring (Home), approving campaigns, checking alerts. Campaign builder works as stacked steps; automation builder is read-only. |

---

## 8. Two-agent execution plan

### 8.1 Split rationale

The work is split **vertically by domain**, not frontend/backend, so each agent ships full-stack slices and is rarely blocked:

- **Agent A — Engine and Outbound**: schema and kernel, messaging engine and providers, channels and capture links, templates, segments, campaigns, automations, integrations/API.
- **Agent B — Workspace and Conversations**: app shell and UI kit, workspace/team/settings, contacts and import, inbox, home, analytics, notifications, plans/billing, demo seed.

Coupling is limited to the contracts in §5 (kernel helpers, `enqueueMessage`, entitlements, notify, UI kit, deep links). Effort is balanced at roughly half each.

### 8.2 Dependency map

| Consumer needs | Provider | Available from |
| --- | --- | --- |
| B: schema, `requireMember`, `recordEvent`, contact/conversation helpers, test helper | A (A0.1–A0.3) | early Phase 0 |
| A: UI kit, shell, `useWorkspace` | B (B0.2–B0.3) | Phase 0 |
| A: `getSettings`, entitlements, `notify` | B (B0.4–B0.5) | end of Phase 0 |
| B: `enqueueMessage`, demo channels, `MessageBubble`, `TemplatePicker` | A (A1.1–A1.6) | Phase 1 |
| A: `ContactPicker`, `TagPicker`, `MemberPicker`, `assignConversation`, `createTask`, `recordConversion` | B (B0.2, B1.5, B2.1) | Phase 1–2 |
| B: segments/campaign data for Contacts filters, Home, Analytics | A (A2.x) | Phase 2 |
| B: automation and capture stats for Analytics | A (A3.x) | Phase 3 |

When a dependency is not yet landed, code against the signature in §5 and merge after it arrives; never re-implement the other agent's contract locally.

### 8.3 Phases and gates

Both agents work in parallel inside a phase and stop at each gate for the sync ritual (§8.5). A gate passes only when the phase's pull requests are merged into `master`, all checks are green there, and the demo script works end to end.

| Gate | Demo script |
| --- | --- |
| **G0 Foundation** | Sign in as a verified user with an onboarding row → `/dashboard` bootstraps the workspace → new shell with 12 nav items → Home shows the empty state and setup checklist → every nav item opens a page (real or placeholder) → `?welcome=` dialog still works → a second user cannot read the first user's business (test). |
| **G1 Contacts + messaging on demo** | Add a contact manually; import a 200-row CSV containing duplicates and invalid numbers and see correct review counts; open Inbox, start a conversation, send a WhatsApp demo message and watch it go sent → delivered → read; simulate an inbound message and see it appear live with an unread badge; create a template, submit it, see it approved; Channels shows both demo channels connected. |
| **G2 Outbound + workflow** | Create the segment "Inactive 60 days" and see the preview; build a Winback campaign from a template, send a test, launch; recipients fan out and statuses update; simulated replies arrive in the Inbox labelled with the campaign; a `STOP` reply opts the contact out and it is excluded from the next estimate; assign a conversation, mark it converted with a value; Home cards and the campaign funnel update; invite a second user as Agent — they can work the Inbox but not Billing/Settings; the attention queue lists unassigned conversations. |
| **G3 Automation + insight + plans** | Generate a QR code, open `/l/<code>`, simulate the prefilled inbound → contact is tagged and sourced, the lead-capture automation asks its question, branches, assigns, waits and follows up; Analytics shows the lead under QR code; with `CULIO_DEV_PLAN=starter`, activating a second automation opens the Upgrade modal; SMS credits at 90% show the banner; the pricing page renders with the current and recommended badges; a website form submission creates a lead. |
| **G4 Launch readiness** | Recorded WhatsApp and SMS webhook fixtures pass; with real credentials (if provided) a live test message round-trips; all priority mobile flows work at 375 px; every item in §12 "Success criteria" is demonstrated; cross-reviews are closed. |

### 8.4 Task tracks

Each task: implement, test, update your sync file, commit on your branch; the phase (or a reviewable slice of it) lands as a pull request into `master` (§8.5). Sizes: S ≈ a few hours, M ≈ a day, L ≈ several days of agent work.

#### Agent A

| ID | Task | Size | Depends on | Done when |
| --- | --- | :-: | --- | --- |
| **A0.0** | Install the §2.3 dependencies in one commit; create `docs/dashboard/sync-a.md`; add `tests/helpers/workspace.ts` (create user, business, member with role, demo channels). | S | — | Both agents can branch from `master` once the Phase 0 pull request is merged. |
| **A0.1** | Schema: all files in §4, composed in `convex/schema.ts`; regenerate `_generated`; existing tests still pass. | M | A0.0 | `tsc` clean; B notified in `sync-a.md`. **Do this first — it unblocks B.** |
| **A0.2** | Shared libs: `errors`, `phone`, `time` (day keys, send windows), `ids` (codes, tokens), `sms` (segments), `crypto` (AES-GCM, HMAC, hashing), `rates` (cost table). Unit tests (`.test.mjs`). | S | A0.1 | Unit tests green. |
| **A0.3** | Kernel: `core/tenancy`, `permissions`, `events` (rollups, shards, `readStats`), `usage`, `contacts`, `conversations`. Integration tests incl. tenant isolation and phone uniqueness. | L | A0.2 | §5.1, 5.2, 5.4, 5.5 implemented and tested. |
| **A0.4** | Composition points: `convex/crons.ts` calling `registerEngineCrons` (`convex/messaging/scheduled.ts`) and `registerWorkspaceCrons` (create B's empty `convex/workspace/scheduled.ts`), `convex/http.ts` route scaffold; placeholder pages for every A-owned route. | S | A0.1 | G0 nav has no dead links. |
| **A1.1** | Messaging engine: `enqueueMessage`, `checkSendability`, variables, `deliver`/`report`, status application, retry, credit debit, events. One test per sendability rule. | L | A0.3, B0.4 | §5.6 implemented; blocked sends never reach an adapter. |
| **A1.2** | Inbound pipeline: dedupe, contact/conversation upsert, opt-out keywords + confirmation, attribution hooks, auto-assign call, events. | M | A1.1 | Inbound tests incl. `STOP`. |
| **A1.3** | Demo provider + simulator + `simulateInbound` + `ensureDemoChannels`. | M | A1.1 | G1 messaging steps work with no credentials. |
| **A1.4** | Messaging UI: `MessageBubble`, `PhonePreview`, `DeliveryState`, `ChannelPicker`. | S | B0.2 | Exported and documented in `sync-a.md`. |
| **A1.5** | Channels overview + WhatsApp and SMS setup wizards (demo path complete, real path states behind Phase 4). | M | A1.3, B0.3 | §7.9 overview/setup acceptance. |
| **A1.6** | Templates: system catalog, library, editor, approval flow, `TemplatePicker`, `seedDemo`. | L | A1.3, A1.4 | §7.7 acceptance. |
| **A2.1** | Segment engine: rule validation/evaluation, preview, recount chain and cron, static membership, system segments. Unit tests per operator. | L | A0.3 | §7.4 backend acceptance. |
| **A2.2** | Segment list + builder UI + `SegmentPicker`. | M | A2.1, B0.2 | §7.4 UI acceptance. |
| **A2.3** | Campaign backend: drafts, estimate, test send, approval, launch, materialize, dispatch, fallback, completion, cancel, scheduled launch, stats, `seedDemo`. | L | A1.1, A2.1 | §7.5 backend acceptance incl. 5,000-recipient test. |
| **A2.4** | Campaign builder UI (6 steps), launch/schedule/test dialogs, AI compose route. | L | A2.3, A1.6, B pickers | Campaign can be built and launched from the UI. |
| **A2.5** | Campaign list + detail (funnel, replies, conversions, failures, cost, timeline, recommended actions). | M | A2.3 | G2 campaign steps. |
| **A3.1** | Automation runtime: triggers, executor, waits, reply routing, stop rules, daily scan, entity stats. Unit tests per block. | L | A1.2, B1.5 | §7.6 runtime acceptance. |
| **A3.2** | Automation list, system templates gallery, create-from-template. | M | A3.1 | |
| **A3.3** | Flow builder (`@xyflow/react`), block config panels, validation, draft/publish. | L | A3.2 | Example flow can be built. |
| **A3.4** | Automation testing tools and activation confirmation. | M | A3.3 | §7.6 testing acceptance. |
| **A3.5** | Capture links: QR generator, `/l/[code]`, attribution, link stats, widget. | M | A1.2 | §7.9 capture acceptance. |
| **A3.6** | Integrations: cards, website form endpoint + snippet, outbound webhooks, API keys + `/api/v1`, Settings → API panel. | L | A1.2, B2.4 | §7.10 acceptance. |
| **A4.1** | Meta WhatsApp Cloud adapter: send (text, media, template), webhook verify + parse (messages, statuses, template status, referral), template submission. Fixture-based tests. | L | A1.x | Fixtures pass; adapter selected by `channel.provider`. |
| **A4.2** | WhatsApp embedded signup, channel health, disconnect/reconnect, real setup wizard path. | L | A4.1, D4 | Works with test credentials when supplied. |
| **A4.3** | SMS provider adapter (per D2), delivery receipts, sender states, `/o/[token]` opt-out page. | M | D2 | Fixtures pass. |
| **A4.4** | Hardening: public endpoint rate limits, webhook replay protection, throughput tuning, security review of A modules. | M | — | Checklist in §9.4 complete for A modules. |
| **A4.5** | Cross-review B's modules against §7 acceptance; fix issues B reports. | M | G3 | Review notes closed in sync files. |

#### Agent B

| ID | Task | Size | Depends on | Done when |
| --- | --- | :-: | --- | --- |
| **B0.1** | Worktree/branch from `master`; `docs/dashboard/sync-b.md`; add missing shadcn components. | S | A0.0 | — |
| **B0.2** | UI kit (§5.10) — pure UI, storyboard page at `/dashboard/kit-preview` (returns `notFound()` outside development). Entity pickers ship with mocked data first, wired in B1. | L | — | Components exported and documented in `sync-b.md`. |
| **B0.3** | Shell: `dashboard/layout.tsx`, sidebar, top bar, mobile bottom nav, Create menu, banner region, `nav.ts`, `deep-links.ts`, `WorkspaceProvider`, placeholder pages for every B-owned route. | M | B0.2 | §7.0 acceptance (static). |
| **B0.4** | Workspace backend: `bootstrap`, `current`, `setActiveBusiness`, default settings, `workspace/lib`, plan catalog + `plans/lib` (§5.3) incl. `CULIO_DEV_PLAN`. Tests. | M | A0.3 | A can import `getSettings` and entitlements. |
| **B0.5** | `notifications/lib.notify` + basic bell; `inbox/lib` and `tasks/lib` with final signatures. | S | A0.3 | A compiles against §5.8. |
| **B0.6** | Onboarding handoff: optional fields on `onboarding`; persist industry, subcategory, website, socials from the existing submit handlers (no visual change). | S | A0.1 | Bootstrap copies them. |
| **B0.7** | Wire `/dashboard`: Home empty state + setup checklist, preserve `PlanWelcome`, retire `components/onboarding/dashboard-page.tsx` if unused. | S | B0.3, B0.4 | G0 script. |
| **B1.1** | Contacts backend: list/filter/search, get aggregate, create/update, consent, tags, notes, bulk + bulk job, export. Tests. | L | A0.3 | §7.3 backend acceptance. |
| **B1.2** | Contacts list UI, add-contact dialog, bulk bar, tag dialog; wire `ContactPicker`, `TagPicker`. | M | B1.1 | |
| **B1.3** | Contact profile page. | M | B1.1 | |
| **B1.4** | Import pipeline (parse, analyze, commit) + wizard UI. | L | B1.1 | §7.3 import acceptance. |
| **B1.5** | Inbox backend: list/filters/counts, messages, `sendMessage`, notes, `markRead`, `startConversation`; real `inbox/lib`, `tasks/lib`. | L | A1.1 | |
| **B1.6** | Inbox UI: three panes, list, thread, composer (channel switch, template when window closed, attachments), basic context panel, empty state, "Simulate customer message". | L | B1.5, A1.4 | G1 inbox steps. |
| **B1.7** | Demo seed orchestration: sample contacts + conversations, "Explore with sample data", "Delete sample data"; calls A's `seedDemo` helpers when present. | S | B1.1, A1.3 | |
| **B2.1** | Inbox workflow: assign, status, close, convert, follow-up tasks, lead temperature, spam, saved replies, SLA sweep, auto-assign, `MemberPicker` wiring. | L | B1.6 | §7.2 acceptance. |
| **B2.2** | Home: summary, attention queue, charts, insights, activity feed, quick actions. | L | A2.3 (data), B1.x | §7.1 acceptance. |
| **B2.3** | Notifications: all types wired, prefs, email batching, bell + list. | M | B0.5 | §7.13. |
| **B2.4** | Settings I: business profile, branches, team and roles + invites + `/invite/[token]`, messaging preferences, consent and opt-out (keywords, suppression list, audit log). | L | B0.4 | §7.11 acceptance for these sections. |
| **B3.1** | Analytics queries + Overview + Campaign performance. | L | A2.3 | |
| **B3.2** | Analytics: inbox, lead sources, automations, segments, revenue, costs; CSV export; feature gating. | L | A3.1, A3.5 | §7.8 acceptance. |
| **B3.3** | Billing overview, usage meters, SMS credits ledger + dialog + dev grant, usage sweep + banners. | L | A1.1 | §7.12 overview acceptance. |
| **B3.4** | Pricing page, Upgrade modal wired to every `PLAN_LIMIT`, config-driven tier checkout (minimal, test-covered edits to `billing.ts`/`bachs.ts`). | L | B3.3, D3 | Existing billing tests unchanged and green. |
| **B3.5** | Settings II: custom fields, notification prefs UI, security, data import/export. | M | B2.4 | |
| **B4.1** | Responsive pass on all B modules + shell (mobile inbox flow, sheets, full-screen modals, simplified charts). | L | — | §7.16 at 375 / 768 / 1280 px. |
| **B4.2** | Global search + keyboard shortcuts. | M | — | |
| **B4.3** | Inbox smart helper (AI route, quota, UI). | M | B2.1 | |
| **B4.4** | Empty/error/edge-state sweep, accessibility audit, skeletons, list virtualisation. | M | — | §7.15 everywhere in B modules. |
| **B4.5** | End-to-end happy-path tests; cross-review A's modules against §7 acceptance. | M | G3 | Review notes closed. |

Agent A also runs a responsive/empty-state/a11y sweep on its own pages inside A4.4.

### 8.5 Sync protocol

**Branches.** There is no integration branch. Each agent works in its own git worktree on a branch cut from the latest `master` for each phase (or reviewable slice of a phase), commits with the prefix `[A0.3]` / `[B1.4]`, pushes, and opens a pull request into `master` once the §9.1 checks pass. The user reviews and merges; agents never merge. Before starting each branch: update from `master` and read the other agent's sync file. Work that needs the other agent's unmerged pull request waits for that merge (code against the §5 signature meanwhile). Merging deploys to production (§0 rule 6), so each pull request must be production-safe on its own and its description says what it deploys. `master` must never be left red; whoever breaks it fixes it before doing anything else.

**Sync files.** `docs/dashboard/sync-a.md` is written only by A; `sync-b.md` only by B (no merge conflicts). Fixed sections:

1. **Status** — current task, next task, blocked-on.
2. **Landed** — newest first: task id, what is now available to the other agent (exports, props, function paths, env vars), deviations from this spec.
3. **Requests** — `REQ-A-n` / `REQ-B-n`: what you need from the other agent, why, blocking or not. The receiving agent answers in its own file under **Responses** (accepted + task, or declined + alternative).
4. **Contract changes** — proposed diff to §4/§5/§6, reason, status (`proposed` / `accepted` / `applied`).
5. **Known issues** — bugs noticed in the other agent's area (they fix; you do not).

**Contract changes.** Only the owner edits a contract. Propose in your sync file → the owner applies it in an isolated commit prefixed `contract:` and updates this document in the same commit. If the owner cannot respond and you are blocked, you may make a strictly **additive** change (new optional field, new index, new exported helper that wraps existing ones) in a single isolated commit, log it under Contract changes as `applied (unilateral)`, and the owner reviews it at the next gate.

**Gate ritual.** At each gate both agents: merge; run every check in §9.1; run the gate demo script in a browser; resolve all open Requests or re-plan them; record the gate result in both sync files; only then start the next phase.

**Stop and ask the human** when: an open decision in §11 blocks you; a task would require touching a "do not touch" area; credentials or third-party accounts are needed; a destructive data operation or anything involving production is implied.

### 8.6 Conflict hotspots

| File | Rule |
| --- | --- |
| `package.json`, `package-lock.json` | Changed only in A0.0. Later additions: request, then a single dedicated commit by the requester after acceptance. |
| `convex/schema.ts` | Composed once in A0.1. New tables go in the owner's `convex/schema/<domain>.ts`. |
| `convex/_generated/**` | Never hand-merge. On conflict take either side, then regenerate and commit the result: `node scripts/convex-codegen-offline.mjs` rebuilds `api.d.ts` for app modules without contacting a deployment; use `npx convex codegen` against your own development deployment when a component changes. |
| `convex/http.ts`, `convex/crons.ts` | A only. B registers crons in `convex/workspace/scheduled.ts`; A in `convex/messaging/scheduled.ts`. |
| `src/app/dashboard/layout.tsx`, `src/lib/dashboard/nav.ts` | B only. A's routes are already listed in the nav from B0.3. |
| `src/components/ui/**`, `src/app/globals.css` | B only; A requests additions. |
| `convex/billing.ts`, `convex/bachs.ts`, `convex/lib/billing.ts` | B only, minimal additive edits, existing tests must stay green. |
| `src/mastra/index.ts` | Nobody. New Mastra agents are instantiated in their own files and used directly (as `blog-excerpt` is today). |
| This document | Edited only in `contract:` commits by the contract owner. |

### 8.7 Environment for parallel work (human prerequisite)

- **Two Convex development deployments.** Two agents pushing different branches to one dev deployment overwrite each other's functions. Agent B keeps the existing development deployment (it is the one the billing dev controls recognise); Agent A uses a second development deployment (or a local Convex backend — check the current Convex CLI docs for the option). Both need `SITE_URL`, `BETTER_AUTH_SECRET`, `MESSAGING_ENCRYPTION_KEY`; A sets `CULIO_DEV_PLAN=growth`.
- **Two worktrees**, each with its own `.env.local` and its own dev port (for example 3000 and 3001; `SITE_URL` must match).
- Most verification is through `convex-test`, which needs no deployment at all.
- Production (Vercel and the production Convex deployment) changes only when the user merges a pull request into `master`. Agents never deploy; anything not ready for customers stays unreachable (no nav entry, no cron, no public endpoint) until its phase completes.

---

## 9. Testing and verification

### 9.1 Commands (all must pass before every merge)

```bash
npm run lint
```

```bash
npx tsc --noEmit
```

```bash
npx vitest run
```

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

### 9.2 What to test

| Layer | Tool | Required coverage |
| --- | --- | --- |
| Pure libs (`phone`, `sms`, `time`, segment rules, `renderMessage`, plan catalog, graph validation) | `node --test` (`tests/<name>.test.mjs`) | Every branch and operator; edge cases (GSM-7 vs UCS-2, month ends, DST, invalid phones). |
| Convex functions | `vitest` + `convex-test` (`tests/<domain>-integration.test.ts`), using `tests/helpers/workspace.ts` | For **every** public function module: a non-member gets `NOT_FOUND`, a member without the permission gets `FORBIDDEN`, the happy path, plan-limit path. Plus the domain-specific cases named in §7 acceptance. |
| Messaging rules | `convex-test` with the demo adapter and a spy adapter | One test per `checkSendability` rule; status ordering; no double send under concurrent `deliver`; opt-out keyword; window expiry (fake timers). |
| Scheduled chains | `convex-test` scheduler helpers | Import, recount, fan-out (5,000 recipients), automation waits, fallback. |
| Webhooks | Recorded fixtures in `tests/fixtures/` | Signature valid/invalid, replay, oversized body, unknown event types ignored. |
| UI | Browser run of the gate demo scripts; optional Playwright in B4.5 (requires a dependency request) | Priority flows at 1280, 768 and 375 px; keyboard-only pass of inbox and campaign builder. |

Test conventions follow the existing files: isolated `convex-test` databases, `vi.stubEnv` for configuration, fake timers for time-based logic, never production data.

### 9.3 Performance budgets

- No query reads more than ~1,000 documents; lists paginate; Home loads with ≤ 12 queries.
- Inbox thread renders 40 messages initially and virtualises beyond 200.
- Campaign fan-out sustains the configured send rate without mutation retries exceeding 5% (sharded counters).
- Client bundles: the flow builder and charts are loaded with `next/dynamic` only on their routes.

### 9.4 Security checklist (per module, verified at G4)

- [ ] Every public function validates args and calls `requireMember`/`requirePermission` first.
- [ ] No query returns `channelSecrets`, key hashes, invite tokens or other businesses' data.
- [ ] Webhooks verify signatures on the raw body, enforce size limits and are idempotent.
- [ ] Public routes (`/l`, `/o`, `/hooks/lead`, `/api/v1`, `/widget.js`) are rate-limited and expose no PII.
- [ ] User content is rendered as text (no `dangerouslySetInnerHTML`); CSV export escapes formula characters (`=`, `+`, `-`, `@`).
- [ ] Uploaded files are type- and size-checked; storage URLs are short-lived.
- [ ] AI prompts treat customer text as data; AI output is never executed or auto-sent.
- [ ] Consent and opt-out decisions are logged; opt-outs are honoured within the same transaction as the inbound message.
- [ ] Audit log entries exist for exports, deletions, role changes, consent changes, channel changes and launches.

---

## 10. Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| *(existing)* `SITE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `RESEND_FROM`, `BACHS_*`, `GOOGLE_*`, `CULIO_ADMIN_EMAILS` | Convex | Unchanged. |
| *(existing)* `OPENROUTER_API_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `NEXT_PUBLIC_SITE_URL` | Next.js | Unchanged; AI routes reuse the key. |
| `MESSAGING_ENCRYPTION_KEY` | Convex | 32-byte base64 key for `channelSecrets` and webhook secrets. Different per deployment. |
| `CULIO_DEV_PLAN` | Convex (non-production only) | Force a plan for testing entitlements. Ignored on the production deployment. |
| `META_APP_ID`, `META_APP_SECRET`, `META_CONFIG_ID`, `META_WEBHOOK_VERIFY_TOKEN`, `META_GRAPH_VERSION` | Convex (`NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_CONFIG_ID` for the signup popup) | WhatsApp Cloud API and embedded signup (Phase 4). Absent → real WhatsApp connect is disabled with an explanation. |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_API_SECRET`, `SMS_WEBHOOK_SECRET`, `SMS_DEFAULT_SENDER` | Convex | SMS adapter (Phase 4, per D2). |
| `SEND_RATE_WHATSAPP`, `SEND_RATE_SMS` | Convex | Optional overrides of the per-second send rates. |
| `BACHS_STARTER_*`, `BACHS_PRO_*`, `BACHS_SMS_PACK_*` | Convex | Optional tier and credit-pack products (B3.3–B3.4); absent → not purchasable. |

Never prefix server secrets with `NEXT_PUBLIC_`. Document every new variable in `DEPLOYMENT.md` when it is introduced.

---

## 11. Open decisions and assumptions

Agents proceed with the stated default and flag the item in their sync file; none of these blocks Phases 0–3.

| # | Decision needed | Default used by this spec |
| --- | --- | --- |
| D1 | Does onboarding persist goal, channel choice, contacts and first template (product spec steps 3–7)? | No. The dashboard setup checklist covers them; B0.6 persists industry/website/socials only. |
| D2 | SMS provider (a Ghana-focused aggregator vs a global provider), sender ID registration process, two-way support. | Adapter interface + demo; real adapter in A4.3 once chosen. Named senders are treated as one-way; opt-out by link. |
| D3 | Plan limits, tier prices, which tiers are sold at launch, trial length, behaviour after trial expiry. | Placeholders in §5.3; existing Culio plan sold as Growth; 14-day trial; read-only sending after expiry. |
| D4 | Meta app (App ID/secret, embedded-signup configuration, business verification, app review). Lead time is external. | Demo channel until credentials exist; A4.1 is fixture-tested. |
| D5 | SMS credit packs and prices; whether WhatsApp message fees are passed through or included. | Ledger and UI built; purchase disabled ("Contact us") until priced; WhatsApp cost shown as an estimate from `rates.ts` (verify current Meta pricing before launch). |
| D6 | Should Admins manage billing? | Owner-only `billing.manage`; Admin has `billing.view`. |
| D7 | Legal copy: consent wording, default opt-out text per country, data retention and deletion policy. | Neutral defaults ("Reply STOP to opt out"); soft delete; workspace deletion by support request. |
| D8 | Should Agents be restricted to their branch's conversations? | No restriction in v1. |
| D9 | The pre-pivot "Your agent / Knowledge / Workflows" dashboard and agent preview. | Removed from the dashboard; onboarding's agent step is left untouched until product decides. |
| D10 | Languages. | English UI; templates carry a language code. |

---

## 12. Success criteria (traceability)

| A new user can… | Delivered by |
| --- | --- |
| Understand Culio within 30 seconds after signup | Home empty state, setup checklist, sample data (B0.7, B1.7, B2.2) |
| Connect or simulate WhatsApp and SMS setup | Demo channels + setup wizards (A1.3, A1.5), real adapters (A4.x) |
| Import or capture contacts | Import wizard (B1.4), QR and capture links (A3.5), website form (A3.6) |
| Launch a first campaign from a template | Templates (A1.6), segments (A2.x), campaigns (A2.3–A2.5) |
| See replies and enquiries in one inbox | Inbound pipeline (A1.2), Inbox (B1.5–B2.1) |
| Track campaign performance | Campaign detail (A2.5), Home (B2.2), Analytics (B3.x) |
| Configure a basic automation | Automations (A3.1–A3.4) |
| Understand plan limits and upgrade options | Entitlements (B0.4), billing, pricing, upgrade modal, usage banners (B3.3–B3.4) |

---

## Appendix A — Seed content

**Sample contacts** (demo seed, `isSample: true`, 40 rows): realistic local names and numbers in the business's country numbering plan using reserved/fictional ranges where available; mixed lifecycle stages, consent statuses (≈ 70% granted, 15% service only, 10% unknown, 5% do not message), tags (`VIP`, `New lead`, `Not visited in 60 days`, industry service tags), `lastVisitAt` spread over 0–180 days, 5 with birthdays this month. Eight sample conversations in different states (unassigned hot lead, waiting on customer, follow-up due, converted, closed).

**Sample activity** for a believable first Home: two completed demo campaigns ("Rainy Day Promo", "Win back inactive customers") with stats, 14 days of `statsDaily` history, feed items in the style of: "Ama replied to Rainy Day Promo." · "New lead from QR code: 'Wedding hair enquiry.'" · "SMS campaign delivered to 832 contacts." · "Kofi booked a viewing after WhatsApp follow-up." · "Esi closed 'AC servicing quote.'" Sample data is clearly labelled and removable in one action; removing it also removes its stats.

**System automations** (`convex/automations/system.ts`): Lead capture (QR/WhatsApp enquiry → ask service → assign → follow-up), Enquiry follow-up (no reply after 1 day → nudge → task), Dormant customer winback (inactive 60 days → offer → reminder after 3 days), Appointment reminder (date field −1 day and −2 hours → confirm yes/no → notify on no), Review request (conversion recorded → wait 1 day → ask rating → low rating notifies team, high rating sends review link), Referral prompt (7 days after conversion), Birthday offer (birthday, 09:00), Payment reminder (due date field), Post-service follow-up (conversation closed → wait 2 days → check-in).

**Industry mapping** for recommendations: reuse the category names in `src/components/onboarding/business-onboarding.tsx` / `industry-design.ts` (Beauty, grooming, and wellness; Restaurant, cafe, or bar; Home services; Education or training; Retail; Fitness; Healthcare-adjacent services; Events and creative services; Professional services; HVAC; Roofing; Real Estate; Other) plus Hospitality and travel and Automotive from the product spec. Healthcare-adjacent templates must avoid clinical claims and route sensitive questions to staff.

## Appendix B — Kickoff prompts

**Agent A**

> You are Agent A (Engine and Outbound) building the Culio dashboard with a second agent working in parallel. Read `docs/dashboard-technical-spec.md` §0–§6 completely, then §7.4–7.7, §7.9–7.10 and §8. You own exactly the files listed for A in §3. Start with A0.0 and A0.1 immediately — Agent B is blocked until the schema lands — then continue down your track in order. After every task: run the four checks in §9.1 and update `docs/dashboard/sync-a.md`; at the end of each phase push your branch and open a pull request into `master` for the user to merge. Before every branch: update from `master` and read `docs/dashboard/sync-b.md`. Never edit B's files, never merge to `master` or deploy, and stop to ask the human for anything listed under "Stop and ask" in §8.5.

**Agent B**

> You are Agent B (Workspace and Conversations) building the Culio dashboard with a second agent working in parallel. Read `docs/dashboard-technical-spec.md` §0–§6 completely, then §7.0–7.3, §7.8, §7.11–7.16 and §8. You own exactly the files listed for B in §3. Start with B0.1–B0.3 (UI kit and shell need no backend); when `docs/dashboard/sync-a.md` reports A0.3 landed, do B0.4–B0.7. Code against the §5 signatures when a dependency from A is not merged yet — never re-implement it. After every task: run the four checks in §9.1 and update `docs/dashboard/sync-b.md`; at the end of each phase push your branch and open a pull request into `master` for the user to merge. Before every branch: update from `master` and read `docs/dashboard/sync-a.md`. Never edit A's files, never merge to `master` or deploy, and stop to ask the human for anything listed under "Stop and ask" in §8.5.
