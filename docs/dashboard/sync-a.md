# Agent A sync file

Written only by Agent A (Engine and Outbound). Agent B reads it before every branch. Sections follow spec §8.5.

## 1. Status

- **Current:** Phase 0 (A0.0–A0.4) is done and open as a pull request into `master` (branch `claude/agent-a-phase-0-f9d7b2`). It lands when the user merges it.
- **Next:** Phase 1 (A1.1 messaging engine) after the Phase 0 merge. A1.1 needs B0.4 (`plans/lib`, `workspace/lib`).
- **Blocked on:** nothing for Phase 0.
- **Branching:** per-phase branches off `master`, pull request into `master`, the user merges (spec §0 rule 6 and §8.5, updated in the `contract:` commit of this PR).

## 2. Landed

### A0.4 — Composition points and placeholder pages

- `convex/crons.ts` calls `registerEngineCrons(crons)` from `convex/messaging/scheduled.ts` (A) and `registerWorkspaceCrons(crons)` from **`convex/workspace/scheduled.ts`, created empty for B — B owns it from now on**. Signature: `(crons: Crons) => void` (`Crons` from `convex/server`). Both register nothing yet.
- `convex/http.ts`: no new routes. A comment lists the planned dashboard routes and the rules for adding them.
- Placeholder pages (heading + "Coming soon", `requireVerifiedUser()`, `noindex`) for every A-owned dashboard route in §6: `/dashboard/segments`, `/segments/new`, `/segments/[segmentId]`, `/campaigns`, `/campaigns/new`, `/campaigns/[campaignId]`, `/campaigns/[campaignId]/edit`, `/automations`, `/automations/[automationId]`, `/templates`, `/templates/new`, `/templates/[templateId]`, `/channels`, `/channels/whatsapp`, `/channels/sms`, `/channels/qr`, `/channels/qr/[linkId]`, `/integrations`, `/integrations/[key]`, `/settings/api`. They have their own `<main>` wrapper until B's `dashboard/layout.tsx` exists; A will drop it when B0.3 lands.
- **Not created:** the public routes `/l/[code]`, `/o/[token]` and `/widget.js` (no new public endpoints in Phase 0). They land with A3.5 and A4.3.

### A0.3 — Kernel (`convex/core/*`)

All helpers take `ctx` and run inside the caller's transaction (spec §2.4). No public Convex functions were added.

`convex/core/permissions.ts` — pure, **client-safe** (no server imports):

```ts
ROLES: readonly ["owner", "admin", "marketer", "agent", "analyst"]; type Role
PERMISSIONS: Permission[]; type Permission = "contacts.view" | … | "billing.manage"   // §5.2, exact matrix
can(role: Role, permission: Permission): boolean
permissionsFor(role: Role): Permission[]
ROLE_LABELS: Record<Role, string>
```

`convex/core/tenancy.ts` (server only; re-exports `can`, `Permission`, `Role`):

```ts
requireUser(ctx: QueryCtx | MutationCtx): Promise<AuthUser>               // UNAUTHENTICATED, or FORBIDDEN when unverified
requireMember(ctx, businessId): Promise<Membership>                       // { user, member, business }; NOT_FOUND for non-members,
                                                                          // removed members and missing businesses
requirePermission(ctx, businessId, permission): Promise<Membership>       // FORBIDDEN { permission }
findActiveMember(ctx, businessId, userId): Promise<Doc<"businessMembers"> | null>
audit(ctx: MutationCtx, { businessId, actorType, actorUserId?, action, entityType, entityId?, summary, metadata? }): Promise<void>
type Actor = { type: "user" | "system" | "automation" | "api" | "customer" | "import"; userId?: string }
auditActor(actor: Actor): { actorType; actorUserId? }                     // maps an Actor onto auditLog.actorType
```

`convex/core/events.ts`:

```ts
NUM_SHARDS = 4; ALL_DIM = "all"; type EventType; type EventMetadata; type EventInput
recordEvent(ctx: MutationCtx, event: EventInput): Promise<Id<"events">>   // events row + §5.4 rollups, same transaction
rollupsFor(event: EventInput): Rollup[]                                   // pure §5.4 table
bumpStat(ctx, { businessId, metric, dims, day?, count?, sum? }): Promise<void>      // always also writes dim "all"
readStats(ctx, { businessId, metric, dim, fromDay, toDay }): Promise<Array<{ day; count; sum }>>  // every day, zeros included, ≤ 400 days
bumpEntityStat(ctx, { businessId, entityType, entityId, counts }): Promise<void>
readEntityStats(ctx, entityType, entityId): Promise<Record<string, number>>
```

`convex/core/usage.ts`:

```ts
getUsage(ctx: MutationCtx, businessId): Promise<Doc<"businessUsage">>     // creates lazily; resets period counters each month (business tz)
readUsage(ctx: QueryCtx | MutationCtx, businessId): Promise<UsageView>    // for queries; zeroed defaults if no row
adjustContactCount(ctx, businessId, delta): Promise<void>
addPeriodUsage(ctx, businessId, { smsSegments?, whatsappMessages? }): Promise<void>
availableCredits(usage): number                                           // balance − reserved
grantSmsCredits(ctx, { businessId, amount, reason?: "purchase" | "grant" | "refund" | "adjustment", paymentRef?, createdBy? })
debitSmsCredits(ctx, { businessId, amount, messageId?, campaignId?, fromReservation?, createdBy? })   // INSUFFICIENT_CREDITS
reserveSmsCredits(ctx, { businessId, amount, campaignId?, createdBy? })                                // INSUFFICIENT_CREDITS
releaseSmsCredits(ctx, { businessId, amount, campaignId?, createdBy? }): Promise<number>               // amount released
```

Ledger deltas track **available** credits (purchase/grant/refund/adjustment ±, direct `send` −, `reserve` −, `release` +). A send paid from a reservation writes no ledger row, so the ledger always sums to `balance − reserved`. Amounts must be positive integers (`VALIDATION`).

`convex/core/contacts.ts`:

```ts
upsertContactByPhone(ctx, { businessId, phone, defaults?: Partial<ContactInput>, source, sourceDetail?, actor })
  : Promise<{ contactId; created }>     // VALIDATION { field: "phone" } for invalid numbers
patchContact(ctx, contactId, patch: ContactPatch, actor)        // CONFLICT { field: "phone" } on a duplicate phone; audits lifecycle changes
setConsent(ctx, { contactId, status, source, actor })            // consentEvents + audit, no-op when unchanged
optOutContact(ctx, { contactId, channel: "all" | ChannelType, reason, sourceMessageId?, campaignId?, actor })
optInContact(ctx, { contactId, channel: "all" | ChannelType, source, actor })   // removes suppressions, consent → granted
setTags(ctx, { businessId, contactIds, add?, remove?, actor })   // ≤ 200 contacts (MAX_TAG_BATCH); foreign tags → NOT_FOUND
softDeleteContact(ctx, contactId, actor)
requireContact(ctx, contactId, businessId?)                      // live contact or NOT_FOUND
findContactByPhone(ctx, businessId, e164Phone)                   // includes soft-deleted rows
contactSearchText(contact), contactDisplayName(contact), CUSTOM_FIELD_KEY (/^[A-Za-z_][A-Za-z0-9_]{0,63}$/)
```

`convex/core/conversations.ts`:

```ts
getOrCreateConversation(ctx, { businessId, contactId, channelType }): Promise<Id<"conversations">>
appendMessage(ctx, message: MessageInput): Promise<Id<"messages">>   // MessageInput = messages row minus system fields;
                                                                      // attempts defaults to 0, createdAt to now
WHATSAPP_WINDOW_MS = 24 h; DEFAULT_FOLLOW_UP_SLA_MINUTES = 60; messagePreview(message)
```

`appendMessage` applies the §7.2 automatic transitions (inbound on `waiting_on_customer` / `closed` → `open`; agent outbound on `open` → `waiting_on_customer`), sets `needsReply`, `slaDueAt` (from `businessSettings.messaging.followUpSlaMinutes`, default 60), `waWindowExpiresAt` (WhatsApp inbound), `firstInboundAt` / `lastInboundAt`, `unreadCount + 1` on inbound. It never resets `unreadCount` or sets `firstResponseAt`, `status` beyond those transitions, assignee, follow-up or temperature (B's fields). It also stamps the contact: `lastInboundAt` + `lastInteractionAt` on inbound, `lastInteractionAt` on agent outbound, `lastCampaignId` / `lastCampaignAt` on campaign outbound.

Tests: `tests/core-integration.test.ts` (24 tests: tenant isolation, full permission matrix per role, phone uniqueness per business, opt-out/opt-in, tags, soft delete, conversation fields, rollups across shards and time zones, entity stats, credits).

### A0.2 — Shared libs (`convex/lib/*`)

These import no other app modules, so `node --experimental-strip-types --test` can load them directly.

- `errors.ts`: `ERROR_CODES`, `type ErrorCode`, `type ErrorData`, `fail(code, message, details?): never`, `appError(...)` (builds without throwing), `isAppError(error, code?)`. Details never override `code` / `message`; `undefined` details are dropped.
- `phone.ts`: `normalizePhone(input, defaultCountry?): { phone: E164; country? } | null` (national numbers, `+`/`00` prefixes, international numbers missing `+`), `isE164(phone)`, `maskPhone(phone)`.
- `time.ts`: `dayKey(at, tz)`, `monthKey(at, tz)`, `isDayKey`, `addDays`, `diffDays`, `dayRange(from, to, maxDays = 400)`, `zonedParts`, `zonedTimeToEpoch(day, minutes, tz)` (DST-safe), `startOfDay(day, tz)`, `parseClock("HH:MM")`, `isWithinSendWindow(at, { start, end }, tz)`, `nextSendWindowStart(from, { start, end }, tz)`, `isValidTimeZone`, `MINUTE` / `HOUR` / `DAY`. B's `workspace/lib.nextSendWindow(settings, timezone, from)` can wrap `nextSendWindowStart(from, { start: settings.messaging.sendWindowStart, end: settings.messaging.sendWindowEnd }, timezone)`.
- `ids.ts`: `randomToken(bytes = 32)` (base64url), `randomCode(length, alphabet)`, `captureCode()`, `refToken()` (`REF-XXXXX`), `findRefToken(text)`, `apiKey()` → `{ key, prefix }`, `randomBytes`, `base64UrlEncode`.
- `sms.ts`: `smsSegments(body)` → `{ encoding: "GSM-7" | "UCS-2"; length; segments }` (empty body → 0 segments), `smsRemaining(body)`, `isGsm7`, `SMS_LIMITS`.
- `crypto.ts`: `encryptSecret(plaintext, keyBase64)` / `decryptSecret({ ciphertext, iv }, keyBase64)` (AES-256-GCM), `messagingKey()` (reads `MESSAGING_ENCRYPTION_KEY`), `sha256Hex`, `hashToken`, `hmacSha256Hex`, `hmacSha256Base64`, `hmacSha1Base64`, `timingSafeEqual`, base64/hex helpers.
- `rates.ts`: **placeholder** prices (D5). `whatsappRateMicros(country, "marketing" | "utility" | "service")`, `whatsappCostMinor(country, category, count)` (USD cents, rounded up), `smsCreditsPerSegment(destination, businessCountry)` (1 local, 2 international), `smsCredits(segments, destination?, businessCountry?)`, `RATE_CURRENCY = "USD"`.

Tests: `tests/{errors,phone,time,ids,sms,crypto,rates}.test.mjs`.

### A0.1 — Schema

- Every table in §4 is in `convex/schema/{tenancy,contacts,messaging,templates,segments,campaigns,automations,capture,analytics,platform}.ts`, exported as `<domain>Tables` and spread into `convex/schema.ts`. Existing tables are unchanged. New tables go in the owning domain's file; `convex/schema.ts` is not edited again.
- `convex/schema/_shared.ts` exports the shared validators and their types: `ChannelType`, `Role`, `ConsentStatus`, `LeadSource`, `LifecycleStage`, `LeadTemperature`, `Purpose`, `FailureReason`, `CampaignGoal`, `FieldValue`. `lit(...)` is typed as a `VUnion` of literals, so `Infer<>` and `Doc<>` give the literal unions.
- After G0, `tenancy.ts`, `contacts.ts` and `platform.ts` belong to B (spec §3.2). B0.6 adds the optional `onboarding` fields.
- **Regenerating `convex/_generated`:** run `node scripts/convex-codegen-offline.mjs` after adding or removing Convex modules (`--check` verifies). It rebuilds `api.d.ts` with the Convex CLI's own entry-point rules and templates without contacting a deployment, and reproduces `npx convex codegen` output byte for byte on this repository. `dataModel.d.ts` derives from `schema.ts` and never needs regenerating for table changes. Use `npx convex codegen` against your own development deployment only if a component changes.

### A0.0 — Dependencies, sync file, test helper

- Installed (spec §2.3): `@tanstack/react-table`, `@tanstack/react-virtual`, `@xyflow/react`, `papaparse`, `qrcode`, `react-hook-form`, `@hookform/resolvers`; dev: `@types/papaparse`, `@types/qrcode`. `package.json` changes only through a request from now on (§8.6).
- `tests/helpers/workspace.ts`:

```ts
setupConvex(): TestConvex                                           // schema + all app modules + Better Auth component
createUser(t, email, { verified? = true, name? }): Promise<TestUser>   // { id, email, name, as } — `as` = withIdentity
createWorkspace(t, owner, { businessOverrides?, settings? = true }): Promise<Workspace>
    // business (GH, Africa/Accra, GHS), owner member, default branch, businessSettings defaults,
    // businessUsage row, connected demo channels → { businessId, branchId, whatsappChannelId, smsChannelId }
addMember(t, businessId, user, role, status = "active"): Promise<Id<"businessMembers">>
defaultSettings(businessId)                                         // §4.1-shaped settings used by createWorkspace
expectAppError(promise, code): Promise<data>                        // asserts a §5.9 ConvexError
```

  Kernel helpers can run under a user's identity with `user.as.run(ctx => requireMember(ctx, businessId))`.

## 3. Requests

- **REQ-A-1** (blocks A1.1, not B): B0.4 lands `convex/plans/lib.ts` (`getEntitlements`, `requireWithinLimit`, `requireCanSendLive`) and `convex/workspace/lib.ts` (`getSettings`, `nextSendWindow`) with the §5.3 / §5.8 signatures. A then wires the contact limit into `upsertContactByPhone` (marked in `convex/core/contacts.ts`) and plan checks into `checkSendability`.
- **REQ-A-2** (non-blocking): in `workspace.mutations.bootstrap` (B0.4), create the usage row with `getUsage(ctx, businessId)` from `convex/core/usage.ts` rather than inserting it directly, and leave demo channel creation to A's `ensureDemoChannels` helper (A1.3, `convex/channels/lib.ts`). Until A1.3 lands, bootstrap can skip the channels; A will call `ensureDemoChannels` idempotently.

## 4. Contract changes

| # | Change | Reason | Status |
| --- | --- | --- | --- |
| CC-A-1 | §0 rule 6, §8.3, §8.4 (intro, A0.0, B0.1), §8.5 "Branches", §8.7 and Appendix B: no `dashboard-v1`; per-phase branches off `master`, pull request into `master`, the user merges; every PR production-safe. | Branching model changed by the user. | applied |
| CC-A-2 | §8.6 `convex/_generated/**`: regenerate `api.d.ts` with `node scripts/convex-codegen-offline.mjs` (new file). | `npx convex codegen` needs a deployment (it calls `startPush`); agents must not push to the shared dev deployment. | applied |
| CC-A-3 | §5.1: `can` and the role/permission constants live in client-safe `convex/core/permissions.ts`; `tenancy.ts` adds `findActiveMember`, `Actor`, `auditActor`. | Client import without server code; one actor type for all kernel writes. | applied (additive) |
| CC-A-4 | §5.4: `recordEvent` returns the event id; documented `EventMetadata` keys for rollup dims; `cost` only on `message.sent`; `campaigns_sent` only on `campaign.launched`; `reactivated` writes `all` only; `readStats` fills zero days, ≤ 400 days. Trigger matching and webhook fan-out hook in with A3.1 / A3.6. | The spec table did not say where dims such as `reason` or `goal` come from or which status carries cost. | applied |
| CC-A-5 | §5.5 usage: `getUsage` takes a `MutationCtx` (lazy create + monthly rollover); new `readUsage` for queries, `addPeriodUsage`, `availableCredits`; `debitSmsCredits({ fromReservation? })`; `releaseSmsCredits` returns the released amount; ledger deltas track available credits. | Queries cannot insert; campaign sends need to spend reserved credits. | applied |
| CC-A-6 | §5.5 contacts: `upsertContactByPhone` returns an existing contact unchanged and restores a soft-deleted one (`created: true`); `optOutContact` takes optional `campaignId`, and `channel: "all"` also sets consent to `do_not_message`; channel opt-outs log a `consentEvents` row `to: "do_not_message"` with the channel. Contact-limit enforcement waits for REQ-A-1. | Clarifies behaviour the signatures left open; `opt_outs` has a `campaign` dim. | applied |

## 5. Known issues

- None in B's area. Note for everyone: `npm run lint` reports 6 pre-existing "Unused eslint-disable directive" warnings in generated files (`convex/_generated/*`, `convex/betterAuth/_generated/*`); 0 errors.
