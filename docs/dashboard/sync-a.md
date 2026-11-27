# Agent A sync file

Written only by Agent A (Engine and Outbound). Agent B reads it before every branch. Sections follow spec §8.5.

## 1. Status

- **Current:** the A4.5 pull request (`claude/agent-a-a4-5`) is open. It covers Agent B's B4.5 cross-review findings and REQ-B-8. A4.4 (#18) is merged.
- **Next:** A4.2 (WhatsApp embedded signup) needs D4, and A4.3 (SMS adapter, `/o/[token]`) needs D2. REQ-B-9 (double opt-in) waits for the user to define what the toggle does (the spec only lists it).
- **Held back:** SMS webhook and `/o/[token]` (decision D2), and Meta embedded signup and template submission (decision D4).
- **Blocked on:** nothing from B. Inbox assignment and conversion steps now run through B's `inbox/lib`.
- **Branching:** per-task branches off `master`, pull request into `master`, the user merges.

## 2. Landed

### Cross-review follow-ups (pull request `claude/agent-a-a4-5`, A4.5)

- **Segment preview (B4.5 §7.4 finding):** scans the 1,000 newest *live* contacts through `contacts.by_business_active_created`. Before, newer soft-deleted rows used up the scan and the preview could show 0 while the recount found matches.
- **Lead capture (B4.5 §7.6 finding):** the built-in flow's question now times out after 20 hours, not 24, so its free-text WhatsApp nudge is still inside the reply window. Copies created earlier keep 24 hours. The checklist now warns about any WhatsApp question with a timeout branch that waits 24 hours or more.
- **Branch senders (REQ-B-8, CC-A-19):** sends use the contact's branch WhatsApp or SMS channel when the branch is active and that channel is connected, otherwise the workspace default. This applies to every engine send (Inbox, campaigns, automations, API).
- **REQ-B-9 (double opt-in):** not wired yet. The spec doesn't say what the toggle does, so it waits for a decision from the user.

### Hardening (A4.4, merged, #18)

- **`/l/<code>`:** always redirects, but counts at most 60 opens a minute per link (`capture/lib.SCANS_RECORDED_PER_MINUTE`, using the `requestGuards` limiter).
- **`/widget.js`:** cached by the CDN (`s-maxage=3600`, `stale-while-revalidate`), so repeated loads don't reach the server.
- **WhatsApp webhook:** inbound events older than 7 days are ignored as replays (`messaging/webhooks.MAX_EVENT_AGE_MS`). The hourly `integrations cleanup` deletes `webhookEvents` ids after 30 days (additive index `webhookEvents.by_received`).
- **No hot writes on live sends (CC-A-18):**
  - Period usage moves to sharded `statsDaily` rollups.
  - Running campaigns count `credits_used` and settle once at the end with `core/usage.settleReservation`.
  - `readUsage(ctx, id, { period: false })` skips the rollups. B's `workspace.queries.current` keeps the default, so it shows the full month.
- **Media:** `enqueueMessage` checks the stored file's real type and size against WhatsApp limits (`messaging/lib.MEDIA_LIMITS`), whatever type the caller claims. B's Inbox composer gets `VALIDATION` / `field: "media"` for disallowed files.
- **Audit log:** new entries for connecting the demo channels, changing the default channel, archiving templates, segments and capture links, and deleting draft campaigns.
- **§9.4 review of A modules:**
  - Every public function checks membership or permission first, except the documented public `capture.redirects.scan`. The secret-creating actions check through internal mutations before returning a secret.
  - No query returns secrets or key hashes.
  - No `dangerouslySetInnerHTML`, AI calls or CSV exports in A code.
  - A's form controls are labelled.
- **Tests:** `tests/hardening-integration.test.ts` (4); the core credit test was updated for settlement.

### Integrations and API (merged, #15 and #16)

- **HTTP (`convex/http.ts`):**
  - `POST /hooks/lead/wf_<key>`: the website form and Zapier inbound endpoint (CORS).
  - `/api/v1/contacts`, `/api/v1/messages`, `/api/v1/automations/:id/enrol` and `GET /api/v1/events`, with Bearer `ck_live_…` keys.
- **Queries:**
  - `api.integrations.queries.cards` (any member).
  - `websiteForm`, `apiSettings` and `deliveries({ endpointId })` (`[integrations.manage]`).
- **Mutations:**
  - `[integrations.manage]`: `connectWebsiteForm({ rotate? })`, `disconnectWebsiteForm`, `revokeApiKey`, `updateWebhookEndpoint`, `setWebhookStatus({ paused })`, `deleteWebhookEndpoint`, `sendTestEvent`.
  - Any member: `notifyMe({ key, interested })`.
- **Actions (secrets shown once):** `api.integrations.actions.createApiKey`, `createWebhookEndpoint`, `rotateWebhookSecret`.
- **Kernel:** `recordEvent` queues signed webhook deliveries for `contact.created`, `enquiry.created`, `message.inbound`, `conversion.recorded`, `campaign.completed` and `contact.opted_out`. B's `inbox/lib.recordConversion` gets this for free.
- **Schema (additive):**
  - The `requestGuards` table (rate limits and replay markers).
  - The `webhookDeliveries.by_status_created` index.
- **Cron:** hourly `integrations cleanup` (`convex/messaging/scheduled.ts`).
- **Screens:** `/dashboard/integrations`, `/dashboard/integrations/[key]` and `/dashboard/settings/api`. The API page renders only its own content; B's settings sub-navigation can link to it.
- **Tests:** `tests/integrations-integration.test.ts` (12).

### Automation screens (pull request #12, merged)

- **Routes:** `/dashboard/automations` (list, status switch, template gallery, "Start from scratch"; `?new=1&template=<systemKey>` creates from a template and opens it) and `/dashboard/automations/[automationId]` (builder).
- **Builder (`src/components/dashboard/automations/`):** an `@xyflow/react` canvas loaded with `next/dynamic` (no SSR), a block palette, a settings form for each block, autosave of the draft 800 ms after the last edit, a checklist (structural issues checked in the browser plus the server's reference checks), per-block "reached" counts, Activate / Publish changes with a confirmation that lists warnings, Pause, Duplicate and Archive.
- **Tabs:** Test (a dry run with replies to each question, and "Send test to my phone"), Runs (paginated; members with `inbox.manage` can stop a run) and Settings (name, re-entry, quiet hours).
- **Mobile:** below `md` the flow is a read-only list of steps.
- **For B:** `describeBlock(node)` in `automations/blocks.tsx` gives a one-line summary of a block, which the Inbox context panel can reuse.

### Automations backend (pull request #11, merged)

- **Queries (any member):** `api.automations.queries.list({ businessId, includeArchived?, paginationOpts })`, `get({ automationId })` → `{ automation, validation: { errors, warnings }, stats (incl. nodes: per-block counts), activeRuns, hasUnpublishedChanges }`, `runs`, `runDetail({ runId })`, `templates`, `simulate({ automationId, contactId?, answers? })`.
- **Mutations `[automations.manage]`:** `createFromTemplate({ systemKey })`, `create`, `updateGraph({ graph })`, `updateDetails`, `activate`, `pause`, `archive`, `duplicate`, `enrol({ contactIds ≤ 200 })`, `testRun({ phone })`. `stopRun({ runId })` is `[inbox.manage]`, for the Inbox context panel's "Stop".
- **Lib:** `automations/lib.startRun`, `matchTriggers` (from `recordEvent`), `matchTagAdded` (from `setTags`), `routeReply` (from the inbound pipeline), `stopRunsForContact`, `pauseRunsOnAgentReply(ctx, conversationId)`.
- **Pure graph helpers:** `automations/graph.ts` (`validateGraph`, `TRIGGER_LABELS`, `BLOCK_LABELS`).
- **Schema (additive):** the `automationVersions` table and the `automations.by_status_trigger` index.
- **Cron:** the hourly `automation daily scan` (`convex/messaging/scheduled.ts`).
- **Tests:** `tests/automations-integration.test.ts` (15).

### Screens (pull request #9, merged)

- **Routes, built on B's kit:**
  - `/dashboard/channels`, `/channels/whatsapp`, `/channels/sms`, `/channels/qr`, `/channels/qr/[linkId]`
  - `/dashboard/templates`, `/templates/new?channel=&category=`, `/templates/[templateId]`
  - `/dashboard/segments`, `/segments/new`, `/segments/[segmentId]`
  - `/dashboard/campaigns?tab=`, `/campaigns/new?goal=&segmentId=&templateId=&contactIds=`, `/campaigns/[campaignId]`, `/campaigns/[campaignId]/edit`
- **Exports (§5.10):**
  - `SegmentPicker` (`components/dashboard/segments`) and `TemplatePicker({ channel, value, onChange, approvedOnly? })` (`components/dashboard/templates`).
  - `ChannelPicker` (`components/dashboard/channels`, re-exported from `messaging`).
  - `MessageBubble`, `PhonePreview`, `DeliveryState` (`components/dashboard/messaging`).
- **Backend added for the screens:**
  - `channels.queries.list/overview`
  - `channels.mutations.connectDemo/setDefault/disconnect/sendTest`
  - `segments.queries.ruleOptions`
  - `campaigns.queries.get` now includes template body fields
- **Client-safe modules:** `convex/templates/rules.ts`, `convex/segments/rules.ts`, `convex/lib/render.ts` (`CUSTOM_FIELD_KEY`), `convex/core/permissions.ts`.
- **For B:** the campaign audience step links to `/dashboard/contacts` for "Choose contacts instead". Contacts bulk "Send campaign" should deep-link `/dashboard/campaigns/new?contactIds=…` (≤ 50) or call `campaigns.mutations.createDraftForContacts` (≤ 1,000).

### Public routes (merged, #8)

- `GET /l/<code>` (Next): 302 to `wa.me` / `sms:`, a demo explanation page, or 404. It calls the anonymous `api.capture.redirects.scan({ code })`.
- `GET /widget.js?code=<code>&label=<text>` (Next): the click-to-chat button script.
- `GET|POST <convex-site>/whatsapp/webhook`: the Meta handshake and signed events.
- Env vars and URLs are documented in `DEPLOYMENT.md`. Tests: `tests/public-routes-integration.test.ts` (6).

### Capture links, WhatsApp adapter, notifications (merged, #7)

- **Notifications (REQ-A-4 done):** `core/hooks.notifyTeam` calls `notifications/lib.notify` with B's types: `enquiry.new`, `template.rejected`, `template_approved`, `campaign_completed`, `campaign_failed`, and `campaign_needs_approval` (to `campaigns.approve` members on submit).
- **Capture links (`convex/capture`):**
  - Mutations `[channels.manage]`: `create({ businessId, kind, channelId, name, openingMessage, useCase?, tagIds?, assigneeUserId?, branchId? })` → `{ linkId, code, refToken }`, `update`, `archive`.
  - Queries for any member: `list`, `get`, `presets`. Rows carry `url` (from `SITE_URL`), `prefilledText`, `redirectTarget` (null on demo), `demo`, `channelName` and `stats { scans, messages, leads, conversions }`.
  - Internal: `capture.internal.scan({ code })`, which is what `/l/[code]` will call.
  - The QR image is rendered client-side with `qrcode` from `url`.
- **WhatsApp (`convex/messaging/providers/metaCloud.ts`, `convex/messaging/webhooks.ts`):**
  - The `meta_cloud` adapter does sends, error mapping, template payloads, signature verification, the subscription handshake and webhook parsing.
  - `internal.messaging.webhooks.processMetaWebhook({ headers, rawBody })` → `{ status }`; `applyProviderEvents({ provider, events })`.
  - Channel credentials live in `channelSecrets` as AES-GCM-encrypted JSON `{ accessToken }`.
  - Env: `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_GRAPH_VERSION` (default `v21.0`), `MESSAGING_ENCRYPTION_KEY`.
- **Inbound pipeline additions:** `receiveInbound({ …, profileName?, referral? })`. The profile name becomes a new contact's first name; a referral sources the contact as `ads`.
- **Tests:** `tests/capture-integration.test.ts` (3), `tests/whatsapp-integration.test.ts` (10), and fixtures in `tests/fixtures/meta` (hand-written to Meta's documented shapes; see the README there).

### A2.3 campaign backend (merged, #6)

- **Queries `[contacts.view]`:** `api.campaigns.queries.list({ businessId, status?, paginationOpts })` (rows carry `stats`), `get` → `{ campaign, stats, segment, template }`, `estimate({ businessId, campaignId })` → `{ audience, whatsappReachable, smsReachable, excluded: { noConsent, optedOut, invalid, noChannel }, whatsappCostMinor, smsCredits, currency, computedAt, exact }`, `recipients({ …, status?, paginationOpts })`, `replies` (with `conversationId`), `conversions`, `timeline`, `listForPicker`.
- **Mutations:**
  - `[campaigns.manage]`: `create({ businessId, goal, name?, segmentId?, templateId? })`, `createDraftForContacts({ businessId, contactIds ≤ 1,000, goal? })`, `update` (builder autosave; message/channel edits clear the test send), `sendTest({ businessId, campaignId, phone })`, `submitForApproval`, `duplicate`, `remove` (drafts).
  - `[campaigns.send]`: `launch({ businessId, campaignId, scheduledAt? })` and `cancel`.
  - `[campaigns.approve]`: `approve` and `reject({ reason })`.
- **Lib (`convex/campaigns/lib.ts`):** `campaignStats(ctx, campaignId)` (funnel from sharded entity stats; use it for Home/Analytics campaign numbers), `computeEstimate`, `goalPurpose`, `STRATEGY_CHANNELS`, `seedDemo(ctx, businessId)` (two completed sample campaigns, `createdBy: "system"`; call from B1.7).
- **Fan-out (`convex/campaigns/internal.ts`), all internal, no crons:**
  - `materialize` (200 per step) → `dispatch` (50 per step, spaced at 50/s demo, 20/s WhatsApp, 10/s SMS; `SEND_RATE_*` env).
  - `fallbackSweep` at each batch's fallback deadline.
  - `completeCheck`, which releases unused credits and emits `campaign.completed`.
  - `launchScheduled` at `scheduledAt`, which re-validates and fails the campaign with `failureDetail` if it can't send.
  - `cancelPending`.
- **Entity stat keys** (campaign): `queued`, `skipped`, `sent`, `delivered`, `read`, `failed`, `fallbacks`, `replies`, `opt_outs`, `conversions`, `credits_used`. **For B:** when `recordConversion` attributes a conversion to a campaign, bump `conversions` with `bumpEntityStat(ctx, { businessId, entityType: "campaign", entityId, counts: { conversions: 1 } })` and set `campaignRecipients.convertedAt` (`by_campaign_contact`).
- **Engine changes in this PR:**
  - `checkSendability` accepts prefetched `settings` and `channels`.
  - `enqueueMessage` takes `variableDefaults`.
  - Template `lastUsedAt` and channel `lastActivityAt` writes are throttled.
  - New `campaignRecipients` indexes: `by_fallback_message`, `by_campaign_fallback`.
- **Tests:** `tests/helpers/workspace.ts` now enforces Convex's per-transaction limits (`transactionLimits: true`) and gives sessions 30 days; B's tests get the same limits.
- **Test files:** `tests/campaigns-integration.test.ts` (11) and `tests/campaigns-scale-integration.test.ts` (a 5,000-recipient demo campaign under the limits, about 50 s).

### Phase 1 pull request (A1.1–A1.4, A1.6 backend, A2.1)

**Hooks waiting on B — `convex/core/hooks.ts`.** Each is a no-op or fails closed and carries the one-line replacement in its TODO:

| Hook | Behaviour now | Replace with (B task) |
| --- | --- | --- |
| `canSendLive(ctx, business)` | **fails closed**: returns `false`, so every non-demo send is `plan_limit` | `requireCanSendLive` (B0.4) |
| `requireContactCapacity(ctx, business, nextCount)` | no-op (called by `upsertContactByPhone`) | `requireWithinLimit(…, "contacts", nextCount)` (B0.4) |
| `requireSegmentRuleAllowance(ctx, business, ruleCount)` | **fails closed**: more than 2 rules → `PLAN_LIMIT { feature: "segment_builder" }` | `requireFeature(…, "segment_builder")` when > 2 (B0.4) |
| `autoAssignConversation(ctx, { conversationId, actor })` | no-op: inbound conversations stay unassigned | `assignConversation(…, "auto")` (B2.1) |
| `assignConversationTo(ctx, { conversationId, userId, actor })` | no-op: capture-link assignee not applied | `assignConversation(…, userId)` (B1.5) |
| `notifyTeam(ctx, notification)` | no-op: no enquiry / template-rejected notifications | `notify` (B0.5) |

The engine reads `businessSettings` directly (§2.4) through `messaging/lib.readMessagingSettings(ctx, businessId)`. With no row, it reads `RESTRICTIVE_SETTINGS_FALLBACK` (explicit consent, quiet hours 08:00–20:00, STOP/UNSUBSCRIBE/NO/CANCEL). That is a read-only fallback, not a replacement for B's `getSettings` defaults.

**A1.1 messaging engine — `convex/messaging/lib.ts`:**

```ts
enqueueMessage(ctx: MutationCtx, args: EnqueueArgs): Promise<EnqueueResult>   // §5.6; args.compliance only for opt-out confirmations
checkSendability(ctx, { business, contact, channelType, purpose, hasApprovedTemplate, hasTemplate?, isTest?, compliance?,
  conversation?, smsBody?, fromReservation?, now? }): Promise<{ ok: true; channel; deferUntil? } | { ok: false; reason }>
resolveVariables(ctx, { business, contact, extras? }): Promise<Record<string, string>>
  // first_name, last_name, full_name, business_name, city, preferred_service, last_visit_date, branch_name, staff_name, custom.<key>
renderMessage(body, vars), extractVariables(body)          // from convex/lib/render.ts (client-safe), re-exported
estimateCost(ctx, { businessId, whatsappCount, smsBodies }): Promise<{ whatsappCostMinor; smsCredits; currency }>
readMessagingSettings(ctx, businessId), smsSegments(body)
```

- Pipeline (`convex/messaging/internal.ts`, all internal): `deliver` (action) → `claim` (compare-and-set `queued → sending`; fails `cancelled` / `contact_deleted` / `channel_disconnected` / `opted_out` at send time) → adapter → `report`. `report` records sent + `providerMessageId`, cost (WhatsApp, USD cents), SMS credit debit (from the campaign reservation when there is one), period usage, entity stats (`sent`), `message.sent`, and starts the demo lifecycle. Retryable errors (429) back off 2 s / 4 s, up to 3 attempts. Thrown and ambiguous errors fail once with `provider_error`. Demo messages never touch credits or usage.
- Status (`convex/messaging/status.ts`): `applyMessageStatus(ctx, { messageId, status: "delivered" | "read" | "failed", at?, failureReason?, detail? })` and internal mutation `messaging.status.applyStatus` (by `messageId` or `providerMessageId`). Forward only; `read` implies `delivered`; `failed` never follows `delivered`. Each status updates the message, `campaignRecipients` (by `messageId`), entity stats (campaign/automation/template) and events.
- Public: `api.messaging.mutations.retry({ businessId, messageId })` `[inbox.manage]`. It re-checks sendability (throws `SEND_BLOCKED { reason }` while still blocked). Retryable reasons: `provider_error`, `insufficient_credits`, `template_not_approved`, `channel_disconnected`, `window_closed`.
- **For B's Inbox `sendMessage`:** call `enqueueMessage(ctx, { businessId, contactId, channel, body | templateId, purpose: "service", source: { type: "agent", userId } })`. For agent sends, `{ ok: false, reason }` is returned without storing anything; throw `SEND_BLOCKED { reason }`. Internal notes go through `core/conversations.appendMessage` directly (`direction: "internal"`, `kind: "note"`, `status: "note"`).

**A1.2 inbound pipeline — `convex/messaging/inbound.ts`:** `receiveInbound(ctx, { channelId, from, body, providerMessageId?, eventId?, at?, media? })` → `{ status: "received", messageId, conversationId, contactId, optedOut } | { status: "duplicate" } | { status: "ignored", reason }`; internal mutation `messaging.inbound.receive` for the Phase 4 webhooks. The pipeline runs in order:
1. Dedupe by `webhookEvents` / `providerMessageId`.
2. Capture-link marker (`REF-XXXXX`): source by link kind, then stripped from the stored text.
3. `upsertContactByPhone` (source `inbound`) and the conversation.
4. `appendMessage`.
5. `whatsapp`/`sms = "yes"`.
6. Opt-out keyword (exact match on `consent.optOutKeywords`) → `optOutContact` on that channel, a compliance confirmation, and stop.
7. Capture-link tags, `sourceCaptureLinkId`, branch and link stats (`messages`, `leads`).
8. Reply attribution to the latest campaign/automation outbound in 7 days: `campaignRecipients.repliedAt` and `replies` entity stats.
9. Auto-assign hook.
10. `message.inbound` (metadata `isReply`, `segmentId`) and `enquiry.created` events.
11. Notify hook.

Automation resume and trigger matching are A3.1.

**A1.3 demo — `convex/messaging/providers/{types,demo,index}.ts`, `convex/messaging/demo.ts`, `convex/channels/{lib,mutations}.ts`:**

```ts
ensureDemoChannels(ctx, businessId): Promise<{ whatsapp: Id<"channels">; sms: Id<"channels"> }>   // idempotent; call from bootstrap (B0.4)
findSendChannel(ctx, businessId, type), findDemoChannel(ctx, businessId, type)
api.channels.mutations.simulateInbound({ businessId, contactId? | phone?, body, channelType, refToken? })   // [inbox.manage], demo channels only
```

- The demo adapter returns `demo_<hex>` ids. Receipts are scheduled after a send: 5% `failed / invalid_number`; otherwise `delivered` after 2–5 s, and 60% of WhatsApp messages `read` after 5–20 s. Sample contacts reply to campaign and automation messages 20% of the time (1 in 10 of those replies is `STOP`). Templates are decided after 20 s.
- `getAdapter(provider)` returns only the demo adapter; `meta_cloud` / `sms:*` arrive in Phase 4.

**A1.4 components — `src/components/dashboard/messaging` (index exports):**
- `MessageBubble({ message: BubbleMessage, sourceLabel?, authorName?, demo?, onRetry?, retrying?, timeZone? })` covers inbound, outbound, internal note and system line. Text is always rendered as text, never HTML. Retry shows only for fixable failures.
- `PhonePreview({ channel, body, vars?, senderName, footer?, buttons?, templateStatus? })` renders sample variables, a character count, and for SMS the segments and encoding.
- `DeliveryState({ status, failureReason?, showLabel? })`.
- `ChannelPicker({ value, onChange, options: ChannelOption[], label? })` is controlled and data-free: pass `{ type, connected, demo?, disabledReason? }`.
- Also exported: `ChannelGlyph`, `CHANNEL_LABELS`, `DELIVERY_LABELS`, `FAILURE_REASON_LABELS`, `RETRYABLE_REASONS`.
- They use `src/components/ui` primitives directly; A will switch to kit atoms (`ChannelIcon`, `StatusBadge`) if B wants one source of truth.

**A1.6 templates backend — `convex/templates/{system,lib,queries,mutations}.ts`:**
- Queries for any member: `api.templates.queries.list({ businessId, status?, channel?, paginationOpts })`, `get({ businessId, templateId })` → `{ template, warnings }`, `library({ businessId, industry?, category?, channel? })` (adds `inBusiness`), `listForPicker({ businessId, channel: "whatsapp" | "sms", approvedOnly? })`.
- Mutations `[templates.manage]`: `create`, `update` (editing an approved WhatsApp template returns a **new** draft id), `submit` (demo channel only for now; `CHANNEL_NOT_READY` otherwise), `archive`, `duplicate`, `useSystem({ systemKey })`.
- `templates/lib.seedDemo(ctx, businessId)` clones six approved templates for the business industry, idempotently. Call it from B1.7.
- `validateTemplate(draft)` → `{ errors, warnings }`; `TEMPLATE_VARIABLES`; `TEMPLATE_CATEGORIES`. The catalog has 25 entries.

**A2.1 segments — `convex/segments/{rules,lib,queries,mutations,internal}.ts`:**
- Lib functions: `evaluateContact(ctx, contact, rules, now?)`, `makeEvaluator(ctx, businessId, rules, now?)` (use it for many contacts), `iterateSegment(ctx, segment, cursor, pageSize ≤ 500)`, `validateRules`, `describeRules`, `seedSystemSegments(ctx, businessId)`. Call the last one from bootstrap.
- Pure: `segments/rules.ts` `matchesRules` / `evaluateRule`. B's contact-list "dynamic segment" filter can use `makeEvaluator`.
- Queries `[contacts.view]`: `list`, `get` (→ `{ segment, summary }`), `listForPicker`, `members` (paginated contact summaries), `preview({ businessId, rules })` → `{ scanned, matched, estimatedCount, exact, channel, sample, warnings, summary }`.
- Mutations `[campaigns.manage]`: `create`, `update`, `archive`, `duplicate`, `addContacts`, `removeContacts` (static, ≤ 200), `recount`. Rule edits start a versioned recount chain (`segments.internal.recount`, 500 per step).

Tests: `tests/{messaging,templates,segments,messaging-ui}-integration.test.ts` (26 + 9 + 168 + 4).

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

- **REQ-A-1** (blocks live sending and the plan gates, not B): B0.4 lands `convex/plans/lib.ts` (`getEntitlements`, `requireWithinLimit`, `requireFeature`, `requireCanSendLive`) and `convex/workspace/lib.ts` (`getSettings`, `nextSendWindow`) with the §5.3 / §5.8 signatures. A then replaces `canSendLive`, `requireContactCapacity` and `requireSegmentRuleAllowance` in `convex/core/hooks.ts`. B may make those one-line edits itself in the same PR that lands `plans/lib` (log it as a contract change).
- **Note on `agent-b/phase-0` (seen read-only on origin, not merged):** thanks for REQ-A-1 and REQ-A-2. That branch is based on `71ef2e7`, before Phase 1 landed, so its bootstrap calls `getUsage` but not `ensureDemoChannels` (`convex/channels/lib.ts`) or `seedSystemSegments` (`convex/segments/lib.ts`). Both are on `master` now; please call them in `bootstrap` after merging `master`, otherwise new workspaces have no demo channels. Merging `master` into that branch conflicts only in `convex/_generated/api.d.ts`; regenerate it with `node scripts/convex-codegen-offline.mjs`. Once `plans/lib` is on `master`, A wires the hooks in `convex/core/hooks.ts` (or B may, in the same PR).
- **REQ-A-2** (non-blocking): `workspace.mutations.bootstrap` (B0.4) should call `getUsage(ctx, businessId)` (`core/usage`), `ensureDemoChannels(ctx, businessId)` (`channels/lib`) and `seedSystemSegments(ctx, businessId)` (`segments/lib`). B's demo seed (B1.7) should call `templates/lib.seedDemo(ctx, businessId)`.
- **REQ-A-3** (non-blocking): `inbox/lib.assignConversation` (B1.5/B2.1). A wires it into `autoAssignConversation` and `assignConversationTo`, or B can.
- **REQ-A-5** (non-blocking): in Inbox `sendMessage` (B1.5), call `automations/lib.pauseRunsOnAgentReply(ctx, conversationId)` after an agent reply. Please also add a notification type for the automation "Notify team" block (A uses `follow_up_due` for now). `inbox/lib.assignConversation` and `recordConversion` are already called by automation blocks and will start working as soon as they are implemented.
- **REQ-A-4**: done (see Landed). A now also emits `template_approved`, `campaign_completed`, `campaign_failed` and `campaign_needs_approval`.

## 4. Contract changes

| # | Change | Reason | Status |
| --- | --- | --- | --- |
| CC-A-1 | §0 rule 6, §8.3, §8.4 (intro, A0.0, B0.1), §8.5 "Branches", §8.7 and Appendix B: no `dashboard-v1`; per-phase branches off `master`, pull request into `master`, the user merges; every PR production-safe. | Branching model changed by the user. | applied |
| CC-A-2 | §8.6 `convex/_generated/**`: regenerate `api.d.ts` with `node scripts/convex-codegen-offline.mjs` (new file). | `npx convex codegen` needs a deployment (it calls `startPush`); agents must not push to the shared dev deployment. | applied |
| CC-A-3 | §5.1: `can` and the role/permission constants live in client-safe `convex/core/permissions.ts`; `tenancy.ts` adds `findActiveMember`, `Actor`, `auditActor`. | Client import without server code; one actor type for all kernel writes. | applied (additive) |
| CC-A-4 | §5.4: `recordEvent` returns the event id; documented `EventMetadata` keys for rollup dims; `cost` only on `message.sent`; `campaigns_sent` only on `campaign.launched`; `reactivated` writes `all` only; `readStats` fills zero days, ≤ 400 days. Trigger matching and webhook fan-out hook in with A3.1 / A3.6. | The spec table did not say where dims such as `reason` or `goal` come from or which status carries cost. | applied |
| CC-A-5 | §5.5 usage: `getUsage` takes a `MutationCtx` (lazy create + monthly rollover); new `readUsage` for queries, `addPeriodUsage`, `availableCredits`; `debitSmsCredits({ fromReservation? })`; `releaseSmsCredits` returns the released amount; ledger deltas track available credits. | Queries cannot insert; campaign sends need to spend reserved credits. | applied |
| CC-A-6 | §5.5 contacts: `upsertContactByPhone` returns an existing contact unchanged and restores a soft-deleted one (`created: true`); `optOutContact` takes optional `campaignId`, and `channel: "all"` also sets consent to `do_not_message`; channel opt-outs log a `consentEvents` row `to: "do_not_message"` with the channel. Contact-limit enforcement waits for REQ-A-1. | Clarifies behaviour the signatures left open; `opt_outs` has a `campaign` dim. | applied |
| CC-A-7 | §5.6 implementation notes: extra `checkSendability` inputs and returned channel; plan step only when a channel exists; fail-closed `canSendLive`; unapproved template blocked even in the window; quiet hours in the business time zone; restrictive settings fallback; `enqueueMessage({ compliance })`; blocked campaign/automation sends stored without touching the conversation; opt-out by keyword applies to the arriving channel; `renderMessage` in `convex/lib/render.ts`. | Behaviour the spec left open, and B's helpers not on master. | applied |
| CC-A-8 | §5.4 `enquiry.created`: emitted by the inbound pipeline when the conversation had no customer message (in or out) in the previous 7 days. | "No outbound in 7 days" counted every message in a customer's first burst as a new enquiry. | applied |
| CC-A-9 | §5.7: demo template review is deterministic (body or footer containing "guarantee" → rejected, else approved); 1 in 10 simulated replies is STOP. | Testable, predictable demo. | applied |
| CC-A-10 | §7.4 rule value shapes, `has_whatsapp` = confirmed WhatsApp, custom-field operators, 20 rules per group, fail-closed 2-rule gate; "High spenders" system segment deferred to A2.3 (needs a conversion-value rule). | The rule table did not define values. | applied |
| CC-A-11 | §5.5 `debitSmsCredits({ allowOverdraft })`. | A charge after the provider accepted a message must be recorded, not thrown. | applied |
| CC-A-12 | §7.5 implementation notes: no crons (scheduled launches via `runAt`, per-batch fallback sweeps, self-rescheduling completion); fallback recipient semantics and two additive `campaignRecipients` indexes; launch requires an approved template whenever WhatsApp is in the strategy, a test since the last message edit, and SMS opt-out language; estimate sampling; approve sends immediately; contacts audiences ≤ 1,000; entity stat keys; detail-page actions deferred to A2.5. | No working crons in production; behaviour the spec left open. | applied |
| CC-A-13 | §7.9 implementation notes: code and ref-marker formats, live-channel links need `qr_capture` and `live_channels`, demo links have no redirect target, link stats, `/l/[code]` held back; WhatsApp credential storage, webhook processing without a registered route, inbound profile name and ad referrals, Meta template submission deferred to A4.2. | Behaviour the spec left open; no new public endpoints without approval. | applied |
| CC-A-14 | §6/§7.9: `/l/[code]` uses the public anonymous mutation `capture.redirects.scan` (documented exception to `requireMember`); demo links render an explanation page; `/widget.js` doesn't call Convex; `/whatsapp/webhook` is registered with GET handshake, POST signature check and a 256 KB limit. | Public routes approved by the user. | applied |
| CC-A-15 | §7.9 channel management functions (`connectDemo`, `setDefault`, `disconnect`, `sendTest`, `list`, `overview`) and `segments.queries.ruleOptions` for A's pickers. | Needed by the Channels, QR and segment builder screens. | applied |
| CC-A-18 | §5.5 implementation notes: live sends never write `businessUsage`. Period usage is in sharded rollups, which `readUsage` adds to the row (`{ period: false }` skips them). Campaign SMS credits are settled once at the end (`settleReservation`); `debitSmsCredits` no longer takes `fromReservation`. | K9: avoid write contention on the usage row at campaign volume. Matches §7.11 "balance changes only on … reservation and settlement". | applied |
| CC-A-17 | §7.10 implementation notes: feature gating per card, `requestGuards` rate limits and replay markers (additive), website form details (honeypot `company_website`, consent never overrides an opt-out, conversation marked as needing a reply), webhook retry schedule and auto-pause, signature over `timestamp.body`, `ck_live_` keys generated in actions, `GET /api/v1/events`, HTTP status mapping. | Behaviour the spec left open; the timestamp is signed so receivers can reject replays. | applied |
| CC-A-16 | §7.6 implementation notes: `automationVersions` snapshots and `by_status_trigger` index (additive), trigger events and the `firstInbound` / `resumedRun` metadata, no `tag_added` from automations, unmatched choice replies keep waiting, `gte`/`lte` conditions, test runs not attributed, B-dependent blocks log skips, hourly scan at 08:00, `pauseRunsOnAgentReply` for B. | Behaviour the spec left open; deterministic runs. | applied |
| CC-A-19 | §5.7 implementation notes: sender resolution is the contact's active branch's connected default channel (`channels/lib.findBranchChannel`), then the workspace default; campaigns keep their prefetched workspace channels as the fallback. | REQ-B-8: Settings records a sender per branch. | applied |

## 5. Known issues

- **Run `npx tsc -p convex --noEmit` before every push.** The production deploy type-checks Convex functions with `convex/tsconfig.json` (`lib: ["ES2021", "dom"]`, no `DOM.Iterable`), which is stricter than the root `npx tsc --noEmit`. After #15 merged, `Object.fromEntries(headers)` in `convex/integrations/routes.ts` passed the root check but failed the Vercel/Convex deploy. That is fixed in `claude/agent-a-fix-convex-typecheck`. Agent A now runs both type-checks.

- (A, own area) New contacts still increment `businessUsage.contactCount` on one row (`adjustContactCount`). This is fine for single creates and the 30/min form limit. Bulk import (B1.4) should batch its count updates, as it does today.
- (A, own area) A running campaign can send slightly more than it reserved, for example when rendered messages are longer than estimated. The extra is charged at settlement as a `send` ledger row, not blocked mid-campaign.
- None in B's area. Note for everyone: `npm run lint` reports 6 pre-existing "Unused eslint-disable directive" warnings in generated files (`convex/_generated/*`, `convex/betterAuth/_generated/*`); 0 errors.
