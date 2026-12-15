/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminCustomers from "../adminCustomers.js";
import type * as analytics_comparison from "../analytics/comparison.js";
import type * as analytics_lib from "../analytics/lib.js";
import type * as analytics_queries from "../analytics/queries.js";
import type * as analytics_reportData from "../analytics/reportData.js";
import type * as analytics_reports from "../analytics/reports.js";
import type * as analytics_sections from "../analytics/sections.js";
import type * as analytics_snapshots from "../analytics/snapshots.js";
import type * as auth from "../auth.js";
import type * as authEmails from "../authEmails.js";
import type * as automations_graph from "../automations/graph.js";
import type * as automations_internal from "../automations/internal.js";
import type * as automations_lib from "../automations/lib.js";
import type * as automations_mutations from "../automations/mutations.js";
import type * as automations_queries from "../automations/queries.js";
import type * as automations_system from "../automations/system.js";
import type * as automations_validation from "../automations/validation.js";
import type * as bachs from "../bachs.js";
import type * as billing from "../billing.js";
import type * as campaigns_internal from "../campaigns/internal.js";
import type * as campaigns_lib from "../campaigns/lib.js";
import type * as campaigns_mutations from "../campaigns/mutations.js";
import type * as campaigns_queries from "../campaigns/queries.js";
import type * as capture_internal from "../capture/internal.js";
import type * as capture_lib from "../capture/lib.js";
import type * as capture_mutations from "../capture/mutations.js";
import type * as capture_queries from "../capture/queries.js";
import type * as capture_redirects from "../capture/redirects.js";
import type * as channels_lib from "../channels/lib.js";
import type * as channels_mutations from "../channels/mutations.js";
import type * as channels_queries from "../channels/queries.js";
import type * as contacts_actions from "../contacts/actions.js";
import type * as contacts_exportData from "../contacts/exportData.js";
import type * as contacts_internal from "../contacts/internal.js";
import type * as contacts_lib from "../contacts/lib.js";
import type * as contacts_mutations from "../contacts/mutations.js";
import type * as contacts_profile from "../contacts/profile.js";
import type * as contacts_queries from "../contacts/queries.js";
import type * as contacts_tags from "../contacts/tags.js";
import type * as core_contacts from "../core/contacts.js";
import type * as core_conversations from "../core/conversations.js";
import type * as core_events from "../core/events.js";
import type * as core_hooks from "../core/hooks.js";
import type * as core_permissions from "../core/permissions.js";
import type * as core_tenancy from "../core/tenancy.js";
import type * as core_usage from "../core/usage.js";
import type * as crons from "../crons.js";
import type * as culioManual from "../culioManual.js";
import type * as culioManualContacts from "../culioManualContacts.js";
import type * as culioManualGateway from "../culioManualGateway.js";
import type * as freeCheckout from "../freeCheckout.js";
import type * as home_attention from "../home/attention.js";
import type * as home_mutations from "../home/mutations.js";
import type * as home_queries from "../home/queries.js";
import type * as home_stats from "../home/stats.js";
import type * as http from "../http.js";
import type * as imports_actions from "../imports/actions.js";
import type * as imports_fields from "../imports/fields.js";
import type * as imports_internal from "../imports/internal.js";
import type * as imports_lib from "../imports/lib.js";
import type * as imports_mutations from "../imports/mutations.js";
import type * as imports_queries from "../imports/queries.js";
import type * as inbox_internal from "../inbox/internal.js";
import type * as inbox_lib from "../inbox/lib.js";
import type * as inbox_media from "../inbox/media.js";
import type * as inbox_mutations from "../inbox/mutations.js";
import type * as inbox_queries from "../inbox/queries.js";
import type * as inbox_savedReplies from "../inbox/savedReplies.js";
import type * as inbox_workflow from "../inbox/workflow.js";
import type * as integrations_actions from "../integrations/actions.js";
import type * as integrations_internal from "../integrations/internal.js";
import type * as integrations_lib from "../integrations/lib.js";
import type * as integrations_mutations from "../integrations/mutations.js";
import type * as integrations_queries from "../integrations/queries.js";
import type * as integrations_routes from "../integrations/routes.js";
import type * as lib_billing from "../lib/billing.js";
import type * as lib_checkoutReturn from "../lib/checkoutReturn.js";
import type * as lib_countries from "../lib/countries.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_customerAdmin from "../lib/customerAdmin.js";
import type * as lib_developmentBilling from "../lib/developmentBilling.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_freeCheckout from "../lib/freeCheckout.js";
import type * as lib_ids from "../lib/ids.js";
import type * as lib_notificationPreferences from "../lib/notificationPreferences.js";
import type * as lib_paidCheckoutTest from "../lib/paidCheckoutTest.js";
import type * as lib_phone from "../lib/phone.js";
import type * as lib_plans from "../lib/plans.js";
import type * as lib_prepaidBilling from "../lib/prepaidBilling.js";
import type * as lib_rates from "../lib/rates.js";
import type * as lib_regionalPricing from "../lib/regionalPricing.js";
import type * as lib_render from "../lib/render.js";
import type * as lib_signupAlertsEnabled from "../lib/signupAlertsEnabled.js";
import type * as lib_sms from "../lib/sms.js";
import type * as lib_statsScope from "../lib/statsScope.js";
import type * as lib_tierPricing from "../lib/tierPricing.js";
import type * as lib_time from "../lib/time.js";
import type * as lib_verificationEmail from "../lib/verificationEmail.js";
import type * as messaging_demo from "../messaging/demo.js";
import type * as messaging_inbound from "../messaging/inbound.js";
import type * as messaging_internal from "../messaging/internal.js";
import type * as messaging_lib from "../messaging/lib.js";
import type * as messaging_mutations from "../messaging/mutations.js";
import type * as messaging_providers_demo from "../messaging/providers/demo.js";
import type * as messaging_providers_index from "../messaging/providers/index.js";
import type * as messaging_providers_metaCloud from "../messaging/providers/metaCloud.js";
import type * as messaging_providers_types from "../messaging/providers/types.js";
import type * as messaging_scheduled from "../messaging/scheduled.js";
import type * as messaging_status from "../messaging/status.js";
import type * as messaging_webhooks from "../messaging/webhooks.js";
import type * as migrations_removeChatAssignment from "../migrations/removeChatAssignment.js";
import type * as notifications_delivery from "../notifications/delivery.js";
import type * as notifications_events from "../notifications/events.js";
import type * as notifications_lib from "../notifications/lib.js";
import type * as notifications_mutations from "../notifications/mutations.js";
import type * as notifications_queries from "../notifications/queries.js";
import type * as notifications_whatsapp from "../notifications/whatsapp.js";
import type * as notifications_whatsappLink from "../notifications/whatsappLink.js";
import type * as onboarding from "../onboarding.js";
import type * as plans_internal from "../plans/internal.js";
import type * as plans_lib from "../plans/lib.js";
import type * as plans_mutations from "../plans/mutations.js";
import type * as plans_queries from "../plans/queries.js";
import type * as plans_usage from "../plans/usage.js";
import type * as schema__shared from "../schema/_shared.js";
import type * as schema_analytics from "../schema/analytics.js";
import type * as schema_automations from "../schema/automations.js";
import type * as schema_campaigns from "../schema/campaigns.js";
import type * as schema_capture from "../schema/capture.js";
import type * as schema_contacts from "../schema/contacts.js";
import type * as schema_manualWhatsApp from "../schema/manualWhatsApp.js";
import type * as schema_messaging from "../schema/messaging.js";
import type * as schema_platform from "../schema/platform.js";
import type * as schema_segments from "../schema/segments.js";
import type * as schema_templates from "../schema/templates.js";
import type * as schema_tenancy from "../schema/tenancy.js";
import type * as search_queries from "../search/queries.js";
import type * as segments_internal from "../segments/internal.js";
import type * as segments_lib from "../segments/lib.js";
import type * as segments_mutations from "../segments/mutations.js";
import type * as segments_queries from "../segments/queries.js";
import type * as segments_rules from "../segments/rules.js";
import type * as signupAlerts from "../signupAlerts.js";
import type * as tasks_internal from "../tasks/internal.js";
import type * as tasks_lib from "../tasks/lib.js";
import type * as tasks_mutations from "../tasks/mutations.js";
import type * as templates_lib from "../templates/lib.js";
import type * as templates_mutations from "../templates/mutations.js";
import type * as templates_queries from "../templates/queries.js";
import type * as templates_rules from "../templates/rules.js";
import type * as templates_system from "../templates/system.js";
import type * as workspace_branchSettings from "../workspace/branchSettings.js";
import type * as workspace_customFields from "../workspace/customFields.js";
import type * as workspace_data from "../workspace/data.js";
import type * as workspace_deletion from "../workspace/deletion.js";
import type * as workspace_demo from "../workspace/demo.js";
import type * as workspace_demoFixtures from "../workspace/demoFixtures.js";
import type * as workspace_lib from "../workspace/lib.js";
import type * as workspace_members from "../workspace/members.js";
import type * as workspace_mutations from "../workspace/mutations.js";
import type * as workspace_profile from "../workspace/profile.js";
import type * as workspace_queries from "../workspace/queries.js";
import type * as workspace_scheduled from "../workspace/scheduled.js";
import type * as workspace_security from "../workspace/security.js";
import type * as workspace_settings from "../workspace/settings.js";
import type * as workspace_suppressions from "../workspace/suppressions.js";
import type * as workspace_team from "../workspace/team.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminCustomers: typeof adminCustomers;
  "analytics/comparison": typeof analytics_comparison;
  "analytics/lib": typeof analytics_lib;
  "analytics/queries": typeof analytics_queries;
  "analytics/reportData": typeof analytics_reportData;
  "analytics/reports": typeof analytics_reports;
  "analytics/sections": typeof analytics_sections;
  "analytics/snapshots": typeof analytics_snapshots;
  auth: typeof auth;
  authEmails: typeof authEmails;
  "automations/graph": typeof automations_graph;
  "automations/internal": typeof automations_internal;
  "automations/lib": typeof automations_lib;
  "automations/mutations": typeof automations_mutations;
  "automations/queries": typeof automations_queries;
  "automations/system": typeof automations_system;
  "automations/validation": typeof automations_validation;
  bachs: typeof bachs;
  billing: typeof billing;
  "campaigns/internal": typeof campaigns_internal;
  "campaigns/lib": typeof campaigns_lib;
  "campaigns/mutations": typeof campaigns_mutations;
  "campaigns/queries": typeof campaigns_queries;
  "capture/internal": typeof capture_internal;
  "capture/lib": typeof capture_lib;
  "capture/mutations": typeof capture_mutations;
  "capture/queries": typeof capture_queries;
  "capture/redirects": typeof capture_redirects;
  "channels/lib": typeof channels_lib;
  "channels/mutations": typeof channels_mutations;
  "channels/queries": typeof channels_queries;
  "contacts/actions": typeof contacts_actions;
  "contacts/exportData": typeof contacts_exportData;
  "contacts/internal": typeof contacts_internal;
  "contacts/lib": typeof contacts_lib;
  "contacts/mutations": typeof contacts_mutations;
  "contacts/profile": typeof contacts_profile;
  "contacts/queries": typeof contacts_queries;
  "contacts/tags": typeof contacts_tags;
  "core/contacts": typeof core_contacts;
  "core/conversations": typeof core_conversations;
  "core/events": typeof core_events;
  "core/hooks": typeof core_hooks;
  "core/permissions": typeof core_permissions;
  "core/tenancy": typeof core_tenancy;
  "core/usage": typeof core_usage;
  crons: typeof crons;
  culioManual: typeof culioManual;
  culioManualContacts: typeof culioManualContacts;
  culioManualGateway: typeof culioManualGateway;
  freeCheckout: typeof freeCheckout;
  "home/attention": typeof home_attention;
  "home/mutations": typeof home_mutations;
  "home/queries": typeof home_queries;
  "home/stats": typeof home_stats;
  http: typeof http;
  "imports/actions": typeof imports_actions;
  "imports/fields": typeof imports_fields;
  "imports/internal": typeof imports_internal;
  "imports/lib": typeof imports_lib;
  "imports/mutations": typeof imports_mutations;
  "imports/queries": typeof imports_queries;
  "inbox/internal": typeof inbox_internal;
  "inbox/lib": typeof inbox_lib;
  "inbox/media": typeof inbox_media;
  "inbox/mutations": typeof inbox_mutations;
  "inbox/queries": typeof inbox_queries;
  "inbox/savedReplies": typeof inbox_savedReplies;
  "inbox/workflow": typeof inbox_workflow;
  "integrations/actions": typeof integrations_actions;
  "integrations/internal": typeof integrations_internal;
  "integrations/lib": typeof integrations_lib;
  "integrations/mutations": typeof integrations_mutations;
  "integrations/queries": typeof integrations_queries;
  "integrations/routes": typeof integrations_routes;
  "lib/billing": typeof lib_billing;
  "lib/checkoutReturn": typeof lib_checkoutReturn;
  "lib/countries": typeof lib_countries;
  "lib/crypto": typeof lib_crypto;
  "lib/customerAdmin": typeof lib_customerAdmin;
  "lib/developmentBilling": typeof lib_developmentBilling;
  "lib/errors": typeof lib_errors;
  "lib/freeCheckout": typeof lib_freeCheckout;
  "lib/ids": typeof lib_ids;
  "lib/notificationPreferences": typeof lib_notificationPreferences;
  "lib/paidCheckoutTest": typeof lib_paidCheckoutTest;
  "lib/phone": typeof lib_phone;
  "lib/plans": typeof lib_plans;
  "lib/prepaidBilling": typeof lib_prepaidBilling;
  "lib/rates": typeof lib_rates;
  "lib/regionalPricing": typeof lib_regionalPricing;
  "lib/render": typeof lib_render;
  "lib/signupAlertsEnabled": typeof lib_signupAlertsEnabled;
  "lib/sms": typeof lib_sms;
  "lib/statsScope": typeof lib_statsScope;
  "lib/tierPricing": typeof lib_tierPricing;
  "lib/time": typeof lib_time;
  "lib/verificationEmail": typeof lib_verificationEmail;
  "messaging/demo": typeof messaging_demo;
  "messaging/inbound": typeof messaging_inbound;
  "messaging/internal": typeof messaging_internal;
  "messaging/lib": typeof messaging_lib;
  "messaging/mutations": typeof messaging_mutations;
  "messaging/providers/demo": typeof messaging_providers_demo;
  "messaging/providers/index": typeof messaging_providers_index;
  "messaging/providers/metaCloud": typeof messaging_providers_metaCloud;
  "messaging/providers/types": typeof messaging_providers_types;
  "messaging/scheduled": typeof messaging_scheduled;
  "messaging/status": typeof messaging_status;
  "messaging/webhooks": typeof messaging_webhooks;
  "migrations/removeChatAssignment": typeof migrations_removeChatAssignment;
  "notifications/delivery": typeof notifications_delivery;
  "notifications/events": typeof notifications_events;
  "notifications/lib": typeof notifications_lib;
  "notifications/mutations": typeof notifications_mutations;
  "notifications/queries": typeof notifications_queries;
  "notifications/whatsapp": typeof notifications_whatsapp;
  "notifications/whatsappLink": typeof notifications_whatsappLink;
  onboarding: typeof onboarding;
  "plans/internal": typeof plans_internal;
  "plans/lib": typeof plans_lib;
  "plans/mutations": typeof plans_mutations;
  "plans/queries": typeof plans_queries;
  "plans/usage": typeof plans_usage;
  "schema/_shared": typeof schema__shared;
  "schema/analytics": typeof schema_analytics;
  "schema/automations": typeof schema_automations;
  "schema/campaigns": typeof schema_campaigns;
  "schema/capture": typeof schema_capture;
  "schema/contacts": typeof schema_contacts;
  "schema/manualWhatsApp": typeof schema_manualWhatsApp;
  "schema/messaging": typeof schema_messaging;
  "schema/platform": typeof schema_platform;
  "schema/segments": typeof schema_segments;
  "schema/templates": typeof schema_templates;
  "schema/tenancy": typeof schema_tenancy;
  "search/queries": typeof search_queries;
  "segments/internal": typeof segments_internal;
  "segments/lib": typeof segments_lib;
  "segments/mutations": typeof segments_mutations;
  "segments/queries": typeof segments_queries;
  "segments/rules": typeof segments_rules;
  signupAlerts: typeof signupAlerts;
  "tasks/internal": typeof tasks_internal;
  "tasks/lib": typeof tasks_lib;
  "tasks/mutations": typeof tasks_mutations;
  "templates/lib": typeof templates_lib;
  "templates/mutations": typeof templates_mutations;
  "templates/queries": typeof templates_queries;
  "templates/rules": typeof templates_rules;
  "templates/system": typeof templates_system;
  "workspace/branchSettings": typeof workspace_branchSettings;
  "workspace/customFields": typeof workspace_customFields;
  "workspace/data": typeof workspace_data;
  "workspace/deletion": typeof workspace_deletion;
  "workspace/demo": typeof workspace_demo;
  "workspace/demoFixtures": typeof workspace_demoFixtures;
  "workspace/lib": typeof workspace_lib;
  "workspace/members": typeof workspace_members;
  "workspace/mutations": typeof workspace_mutations;
  "workspace/profile": typeof workspace_profile;
  "workspace/queries": typeof workspace_queries;
  "workspace/scheduled": typeof workspace_scheduled;
  "workspace/security": typeof workspace_security;
  "workspace/settings": typeof workspace_settings;
  "workspace/suppressions": typeof workspace_suppressions;
  "workspace/team": typeof workspace_team;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
};
