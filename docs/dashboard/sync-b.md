# Agent B dashboard handoff

## Status

Current is B4.5 release verification on `agent-b/b4-5-release-verification`. B4.4 merged in PR #34. B4.5 is the final planned Agent B task.

## B4.5 for review

- The [release verification guide](release-verification.md) maps the automated suites and browser walkthrough to G0–G4.
- The new G2 test follows an approved template and dynamic segment through a demo Winback campaign, a redeemed Agent invitation, Inbox assignment, conversion attribution, Home totals, and STOP suppression in the next estimate.
- The new G3 test creates and scans a QR link, verifies contact attribution, branches and assigns the thread, and sends a next-day follow-up with an approved WhatsApp template. It also verifies the Starter limit, website form submission, and Lead sources reporting.
- Local Chrome verified all 12 navigation links, a 200-row CSV review at 375 px, QR creation and public scan with an assigned and tagged Inbox lead, the plan badges, and the priority pages at 1280, 768, and 375 px. The Inbox and campaign builder passed keyboard-only checks at 375 px. Checkout confirmation and the Starter activation limit were verified through automated tests.

### Agent A cross-review

| Spec | Evidence and remaining work |
| --- | --- |
| §7.4 Segments | Rule/operator coverage, dynamic recount, archived picker exclusion, and a campaign using the live audience have automated coverage. **Open.** Preview takes 1,000 recent rows before filtering soft deletions. A workspace with one older active contact behind 1,000 newer soft deletions returns zero in preview and one in recount. The active-contact creation index already used by Contacts is available for preview. |
| §7.5 Campaigns | Automated coverage includes deduplication under concurrent dispatch, exclusions, cancellation, the Winback funnel, replies, conversions, and the 5,000-recipient demo run. Agent A's documented difference between estimated and final reserved SMS credits still applies when personalized text expands. |
| §7.6 Automations | The custom QR flow verifies branch selection, assignment through B's Inbox, and follow-up through an approved template. The current automation suite covers published snapshots, stale timers, and opt-outs. **Open.** The built-in Lead capture flow waits 24 hours, then attempts a free-text WhatsApp nudge. The run logs `Not sent: window_closed`. The built-in flow needs an approved template for the next-day nudge or a timeout within the reply window. |
| §7.7 Templates | Catalog, cloning, demo submission, rejection, approved-template selection, and variable rendering have automated coverage. Home reads submitted and rejected templates for Needs attention. Live Meta submission remains part of D4. |
| §7.9 Channels and capture | QR source/tag attribution, link lookup, disconnect and send blocking are covered. The WhatsApp fixtures cover signatures, inbound messages, delivery receipts, and template updates. SMS provider fixtures, the opt-out link, and live WhatsApp onboarding remain open. |
| §7.10 Integrations and API | Website form submission reaches Inbox in the G3 journey. The integration suite covers replay and size limits, signed outbound webhooks, and immediate key revocation. |

Agent A hardening merged in PR #18. Inbox assignment and conversion hooks are available, as exercised by both new journeys. G4 remains open for Agent A's review items, D2 (SMS provider and opt-out), D4 (Meta setup and live provider checks), and D5 (credit pack pricing).

## B4.4 for review

- Shared loading and error states cover Agent B routes. Inbox list and thread errors recover independently. Filtered empty states link back to unfiltered results, and permission and unavailable-record states have a way back into the dashboard.
- Inbox conversation rows are virtualized once more than 60 are loaded. Tab and Shift+Tab continue through the loaded results as rows enter and leave the viewport. Long notification, activity and mobile contact lists defer offscreen rendering.
- Reconnecting preserves a reply draft and pauses the composer’s send controls. The Inbox summarizes failed messages in loaded history, retains per-message retry, and uses the existing contact CSV export for authorized members.
- The shell shows reconnect and setup links for disconnected channels and keeps navigation available when optional notification, badge or billing queries fail.

## B4.3 for review

- The Inbox smart helper offers a reply draft, a summary, lead detail extraction, and an action recommendation. Inserted replies join the current draft. Contact edits and workflow actions require user confirmation through the existing mutations and dialogs.
- `POST /api/dashboard/ai/inbox` reuses the existing server-only OpenRouter key and model. Convex checks Inbox access and reserves up to 40 requests per account in a rolling 24-hour period across workspaces. The context is loaded on the server and excludes private notes, system entries, unsent messages, and attachment links.
- Extracted requested dates and budgets are optional editable contact fields. Requested dates use YYYY-MM-DD and budgets preserve the customer’s stated currency or range. Live provider calls need the existing OpenRouter key and the new Convex functions.

## B4.2 for review

- `search.queries.global({ businessId, q })` returns up to five hits each for contacts, conversations, campaigns, templates, segments, and automations. Searches use workspace-scoped indexes and the permissions of the destination routes. Conversations look up indexed contacts and skip deleted contacts.
- The dashboard command palette searches records and section links. Ctrl/⌘+K opens search, arrows select a result, and Enter opens it. Ctrl/⌘+/ opens the shortcut guide. The plain slash shortcut still opens saved replies in the Inbox composer when available.
- Vercel Preview’s shared development Convex requires the new search function and Automation index before it can return record results.

## B4.1 for review

- Phone layouts use bottom navigation, full-screen dialogs and card layouts for wide dashboard tables. The Inbox uses the list → conversation → contact drawer flow, and Analytics displays one series with comparison values available under Daily values.
- Tablet layouts use an expandable sidebar rail, two Inbox panes and a bottom sheet for contact details. At 1024 px and wider the Inbox adds the resizable desktop context pane. Changing the viewport keeps the active reply draft.

## B3.5 for review

- Custom field management retains keys and types; select edits preserve existing choices. Archiving hides fields from new mappings and retains saved values. The template editor inserts active custom variables. Notifications use the existing B2.3 settings.
- Security shows the signed-in account and paginated audit history, with Better Auth session revocation that preserves the current session.
- Data settings adds paginated import history and error reports, contact export and asynchronous conversation CSV export. Conversation CSV rows contain thread metadata, with requester-only status and a five-minute download lifetime.
- Workspace owners can submit a typed deletion request. The workspace remains readable, tenant edits and new sends are blocked, and support receives a retried email. This flow does not erase data or change the account subscription.

## B3.4 for review

- Plan comparison uses the workspace owner's verified regional pricing, includes the limits calculator and add-on contact options, and expands the shared upgrade modal. Checkout and the portal recheck the workspace owner's billing permission.
- Starter and Pro subscriptions are optional USD products. Enable a cadence with both `BACHS_STARTER_MONTHLY` and `BACHS_STARTER_MONTHLY_PRICE` (or the equivalent `STARTER_ANNUAL`, `PRO_MONTHLY`, or `PRO_ANNUAL` pair). Prices are USD major units with up to two decimal places. Conflicting or incomplete product configuration stays off sale. The action checks the live product's currency, price, and cadence before checkout.
- Signed provider events must match the saved tier reservation on first activation. Existing customers retain the bound billing terms if a tier is later removed from new sales. Existing Growth checkout, GHS prepaid access, and payment test flows remain supported.
- The calculator estimates SMS credits. Pack pricing and paid top-ups remain pending D5.

## B3.3 for review

- Billing overview reads owner-account status, usage meters and balances, workspace SMS ledger entries, and prepaid GHS invoices through `billing.view` queries. Dashboard portal access rechecks `billing.manage` and the workspace owner on the server. Existing personal checkout and portal flows are preserved.
- SMS packs are examples with contact-to-purchase until D5 defines pricing. Test credits use the existing sandbox guard and an idempotent ledger reference. Live checkout for packs stays disabled.
- Live banners and the hourly sweep share usage thresholds, including credits charged over the last 30 days. SMS balances and usage counters retain their existing accounting semantics. The dashboard shows stronger critical and warning states and allows dismissing 70% notices.

## B3.2 for review

- Six additional Analytics views, using the B3.1 date, comparison, channel and Pro branch controls. The server applies `analytics.view` and the relevant standard or advanced feature. CSV uses the active filters and exports the paginated conversions log when applicable.
- Additive contract: new conversation, currency-scoped conversion value, SMS credit and segment recount rollups. Older conversion rows remain valid. Historical data without the new breakdowns stays out of those breakdowns, and original conversion amounts remain in the log.
- Inbox state is live and bounded. Larger breakdowns flag their rollup limits. Automation step reach uses lifetime counters and records stops and failures by step going forward. Lead acquisition costs appear where cost data is available.

## B3.1 for review

- `analytics.queries.overview` and `campaigns` read daily rollups, with workspace time-zone date ranges and a previous period of equal length. `campaignReport` paginates campaign activity, and `campaignExport` enforces Pro CSV export server-side.
- Overview includes nine metrics, a daily trend, and insights. Campaign Performance includes charts, a sortable campaign table, and a full export for the selected scope. The campaign breakdown charts reflect the rows loaded in the table.
- Additive contract change: event rollups now record campaign-by-channel, conversion-type-by-channel, first-response-by-channel, and inbound-lead source channel dimensions. Existing dimensions and readers are preserved. Older events without these dimensions are omitted from the new channel-level breakdowns. No recomputation from raw messages runs as part of a report.
- Cost displays the recorded WhatsApp cost estimate in USD. SMS provider fees are not in the cost rollup.

B2.4 merged into `master` in PR #25.

## B2.4 for review

- `workspace.settings` manages business profile and workspace policy. The logo action validates the file and checks workspace access again before committing it. Settings changes write audit events.
- `workspace.branchSettings` validates branch members and available senders, protects the main branch, and applies the plan gates. Branch sender IDs are saved on the branch.
- `workspace.team` manages invitations, roles, removal and ownership transfer. Pending invites reserve seats, links expire in seven days, resending rotates the token, and acceptance checks the verified email and activates the workspace. It uses the B2.3 member activation helper for the join alert.
- `workspace.suppressions` manages the suppression list and paginated audit logs. CSV export escapes spreadsheet formulas. Removing a list entry does not grant consent.

### Requests for Agent A

- REQ-B-8. Wire the branch sender IDs into the shared outbound sender resolution with a workspace fallback. Settings records and validates the branch choice. The current sender resolver still uses the workspace default.
- REQ-B-9. Wire `businessSettings.consent.doubleOptIn` into capture confirmation and consent capture. Settings persists the toggle. Contact-time-zone mode continues to use the documented business-time-zone fallback while contacts have no time zone.

## B1.5 for review

- `inbox.queries.list` paginates workspace conversations and supports queues, channel, lead and name/phone filters. `counts` supplies live badge data. `messages` shows newest-first thread items, author and source labels, and attachment URLs. `contactPanel` supplies composer channels and contact context.
- `inbox.mutations.startConversation`, `sendMessage`, `addNote`, `markRead` and `simulateInbound` support the B1.6 Inbox. Sends use the engine, optionally deduplicate a client request ID, record first response once, and stop active automation runs under the workspace policy. Pass `lastSeenMessageId` from the visible thread to avoid clearing a newly arrived reply. Reuse `messaging.mutations.retry` for failed sends.
- `inbox.media.upload` accepts JPEG, PNG, WebP or PDF up to 5 MB and returns a thread-bound attachment ID for one send. Demo inbound runs only when the workspace has no connected live channel.
- Shared assignment, status, attribution and task helpers now write real workflow data. Follow-up tasks maintain the earliest open due date on the conversation. B1.6 owns the screen and live nav badge wiring. B2.1 owns the workflow UI, saved replies and SLA/task sweeps.

## B1.4

- `/dashboard/contacts/import` and the Create menu open the CSV wizard. It supports drag and drop, suggested mappings, five sample values per column, plan-aware duplicate and consent review, and per-file and per-row tags.
- Import jobs resume by URL and keep running after leaving the page. The workspace history links back to each job. Completed imports notify the uploader and provide a short-lived error CSV when rows were skipped.
- The optional campaign-list mode creates a static segment and links to a new campaign draft. Previously opted-out contacts stay suppressed and are excluded from that segment.
- Commit jobs scan up to 200 rows per step and use smaller write batches to stay within Convex transaction limits. Verification covers a multi-batch file, repeated imports with Skip, plan limits, file checksum validation, and approved consent sources.

## B1.3

- The contact profile supports editing details and clearing optional fields, changing consent with a source, recording channel preferences, and adding or removing tags. The overview shows segment membership and plan-enabled custom fields.
- The Conversation tab reads the existing thread for members with Inbox access. The Message contact link hands off to Inbox, whose composer is tracked in B1.5. Campaign and automation tabs show the contact’s participation and link to source records for members with access.
- Notes and tasks supports adding and deleting notes and scheduling, reassigning, and completing follow-ups. Activity and conversation history use pagination.

## B1.2

- Contacts now has the workspace list, applied filters, search, persisted columns, manual creation, and tag management. Bulk actions support loaded rows and an all-matching selection, with an affected count before confirmation and a CSV download banner for queued exports.
- The shared ContactPicker searches the workspace when called without options. TagPicker loads the workspace tags when called without options. Both continue to accept caller-provided options.
- Contact rows open a read-only overview. B1.3 adds the full profile workflow. B1.4 and B1.7 cover import and sample data.

## B1.1

- `contacts.queries.list`, `listForPicker`, `filterOptions`, `get`, and `timeline` serve the Contacts list and profile. Search, tags, static and dynamic segments, lifecycle, channel, owner, consent, source, dates, preferences, and custom fields are supported.
- Contact edits, consent, suppression and deletion use the kernel. Tags and notes enforce workspace permissions. Bulk operations accept explicit IDs or the current filter, process 200 contacts per step, and notify the requester when a queued operation finishes. Campaign selections create a draft subject to the campaign limit of 1,000 recipients.
- `contacts.actions.export` returns an audited CSV download with a five-minute lifetime. For a queued export, subscribe to `contacts.exportData.status({businessId,jobId})` using the `exportId` returned by `contacts.mutations.bulk`. The local Convex smoke test exercised authenticated create, update, search, queued export, CSV download, and soft deletion. The CSV limit is 15 MiB. Filtered listing can return a short or empty page before the final cursor. B1.2 and B1.3 supply the list and profile screens.

## Landed

- B0.7 — Home shows the business-local greeting, first-visit welcome, setup progress and permission-aware links. `home.queries.setup`, `home.mutations.acknowledgeWelcome` and `home.mutations.dismissSetup` enforce tenant access. A confirmed checkout still opens `PlanWelcome`. Existing billing management and development controls are available on Billing. Sample seed and live Home metrics have their own later tasks.

- B0.3 — The verified dashboard layout bootstraps once and supplies `WorkspaceProvider`. The shell provides the role-filtered 12-section navigation, tablet rail, mobile navigation, create links, command menu, switcher, profile, help, plan banners and notification bell. `src/lib/dashboard/deep-links.ts` provides §5.11 URLs. Dashboard route placeholders are in place. The command menu searches navigation now. Entity search is B4.2 and live inbox counts are B1.5.

- B0.5 — `notifications/lib.notify` resolves active recipients, applies channel preferences, and creates a five-minute email digest per recipient and workspace. The bell uses `notifications.queries.recent` and `notifications.mutations.markAllRead`. `tasks/lib.createTask` validates the assignee and linked entities. `inbox/lib` exports the agreed assignment, status and conversion signatures. They raise a user-facing conflict until B1.5 implements workflow writes.

- B0.4 — `workspace.mutations.bootstrap()` returns the active business ID or `null` for an account without onboarding or a membership. `workspace.queries.current()`, `setActiveBusiness({businessId})`, and owner-only `addBusiness({businessId,name})` power the switcher. `workspace/lib` exposes `getSettings`, `listActiveMembers`, `nextSendWindow`. `plans/lib` exposes all §5.3 guards. Plan access comes from the owner's billing summary. `CULIO_DEV_PLAN` uses the existing sandbox billing guard.

- B0.6 — Existing contact and social onboarding steps now persist industry, subcategory, website, social profiles and timezone. Legacy calls with just a phone number preserve any saved profile fields. The additional onboarding columns are optional.

- B0.2 — Import from `@/components/dashboard/kit`. `PageHeader({title, description?, breadcrumb?, actions?})`, `PageBody`, `PageTabs({tabs, active})`, `EmptyState({title, body, icon?, actions?})`, `StatCard({label,value,comparison?,split?})`, `ChartCard({title,insight?,children})`. Badges take `status`, tags take `label`, money takes `minor,currency`, time takes epoch `at`.
- `DataTable({rows,columns,getRowId,empty,bulkActions?,loading?,loadMore?,loadingMore?})` uses the locked TanStack v9 API. Pickers accept `{value,onChange,options:[{value,label}]}`. Date/channel filters update the URL. `ConfirmDialog` requires a consequence, a confirm label and an onConfirm callback. `StepWizard` takes steps with title, content and optional validation, plus onSave/onFinish.
- `useWorkspace()`, authenticated `useWorkspaceQuery(query,args)` and `useWorkspacePaginatedQuery(query,args,pageSize?)`, `useRunAction()`, `PermissionGate`, `FeatureGate`, `useUpgradeGate()`, `UpgradeModal`, `UsageBanner`, and `SystemBanner` are exported. Development preview at `/dashboard/kit-preview`.
- B0.1 — All required shadcn primitives are already present in `src/components/ui`.

## Requests

None.

## Responses

- REQ-A-1 implemented, including the three approved engine hooks. Trial/Starter retain basic segments. Growth and above may use more than two rules.
- REQ-A-2 implemented. Workspace creation calls `getUsage`, `ensureDemoChannels`, and `seedSystemSegments` in the same transaction. B1.7 will call `templates/lib.seedDemo`.
- REQ-A-3 implemented. Existing capture and automation assignment hooks now call Inbox. Missing or ineligible configured assignees are skipped.
- REQ-A-4 accepted. `notify` supports `enquiry.new` and normalizes `template.rejected` to the template rejection preference. Agent A can narrow `TeamNotification.type` to the emitted literals and connect its notification hook.

## Contract changes

- CC-B-6 (applied, additive). Added `contacts.leadDate` and `contacts.leadBudget`. They are editable on the profile and cleared on contact deletion. `aiUsage.by_account_feature` supports per-account quotas for the Inbox helper.

- CC-B-5 (applied, additive). The Automation schema adds a workspace-filtered name search index for B4.2. Existing documents and Automation APIs retain their shape.

- CC-B-4 (applied, additive). The conversation kernel accepts an optional preview-preserving system line, and the badge query uses additive assignee and SLA indexes. The existing REQ-A-3 hooks now delegate to Inbox.
- CC-B-3 (applied, unilateral). Manual opt-outs can pass a consent source to the kernel. The Contacts job uses additive segment membership and campaign draft helpers from §7.3. The owning agent can review the shared helpers at G1. `contactExports` tracks the requesting member and short-lived file for a bulk export.
- CC-B-2 (applied with Agent A approval in REQ-A-1). The three plan hooks in `core/hooks.ts` delegate to the workspace plan guards. `features.segment_builder` denotes the full builder. Trial and Starter can create segments with up to two rules without that flag.
- CC-B-1 (applied, additive). The Home checklist uses the `contacts.by_business_setup` index to find the first live non-sample contact without scanning contacts. Optional `notificationPrefs.readThrough` and `emailDigest` support marking all notifications read in one write and batching email per business and user. Older preference records keep the default behaviour.

## Known issues

The G0 browser review uses a local backend and a synthetic verified user with a completed checkout. The post-merge G0 browser run passed workspace bootstrap, checkout confirmation and dismissal, all 12 desktop navigation destinations, keyboard and mobile navigation, and the onboarding redirect. Tenant isolation and workspace creation passed in the integration suite. Existing account deletion in the protected admin area predates workspace data. The account lifecycle owner should review tenant retention and ownership transfer before enabling workspace deletion.
