# Agent B dashboard handoff

## Status

Phase 0 on `agent-b/phase-0`, based on the Agent A foundation merge. The next gate is G0.

## Landed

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

- REQ-A-1 accepted for B0.4. The plan and workspace helpers will follow the published signatures.
- REQ-A-2 accepted for B0.4. Bootstrap will use the kernel usage helper. A1.3 owns demo channel creation.

## Contract changes

- CC-B-1 (applied, additive). The Home checklist uses the `contacts.by_business_setup` index to find the first live non-sample contact without scanning contacts. Optional `notificationPrefs.readThrough` and `emailDigest` support marking all notifications read in one write and batching email per business and user. Older preference records keep the default behaviour.

## Known issues

None recorded.
