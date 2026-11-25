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
import type * as auth from "../auth.js";
import type * as authEmails from "../authEmails.js";
import type * as bachs from "../bachs.js";
import type * as billing from "../billing.js";
import type * as blog from "../blog.js";
import type * as core_contacts from "../core/contacts.js";
import type * as core_conversations from "../core/conversations.js";
import type * as core_events from "../core/events.js";
import type * as core_permissions from "../core/permissions.js";
import type * as core_tenancy from "../core/tenancy.js";
import type * as core_usage from "../core/usage.js";
import type * as crons from "../crons.js";
import type * as freeCheckout from "../freeCheckout.js";
import type * as home_mutations from "../home/mutations.js";
import type * as home_queries from "../home/queries.js";
import type * as http from "../http.js";
import type * as inbox_lib from "../inbox/lib.js";
import type * as lib_billing from "../lib/billing.js";
import type * as lib_blog from "../lib/blog.js";
import type * as lib_checkoutReturn from "../lib/checkoutReturn.js";
import type * as lib_countries from "../lib/countries.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_customerAdmin from "../lib/customerAdmin.js";
import type * as lib_developmentBilling from "../lib/developmentBilling.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_freeCheckout from "../lib/freeCheckout.js";
import type * as lib_ids from "../lib/ids.js";
import type * as lib_paidCheckoutTest from "../lib/paidCheckoutTest.js";
import type * as lib_phone from "../lib/phone.js";
import type * as lib_plans from "../lib/plans.js";
import type * as lib_prepaidBilling from "../lib/prepaidBilling.js";
import type * as lib_rates from "../lib/rates.js";
import type * as lib_regionalPricing from "../lib/regionalPricing.js";
import type * as lib_signupAlertsEnabled from "../lib/signupAlertsEnabled.js";
import type * as lib_sms from "../lib/sms.js";
import type * as lib_time from "../lib/time.js";
import type * as lib_verificationEmail from "../lib/verificationEmail.js";
import type * as messaging_scheduled from "../messaging/scheduled.js";
import type * as notifications_delivery from "../notifications/delivery.js";
import type * as notifications_lib from "../notifications/lib.js";
import type * as notifications_mutations from "../notifications/mutations.js";
import type * as notifications_queries from "../notifications/queries.js";
import type * as onboarding from "../onboarding.js";
import type * as plans_lib from "../plans/lib.js";
import type * as schema__shared from "../schema/_shared.js";
import type * as schema_analytics from "../schema/analytics.js";
import type * as schema_automations from "../schema/automations.js";
import type * as schema_campaigns from "../schema/campaigns.js";
import type * as schema_capture from "../schema/capture.js";
import type * as schema_contacts from "../schema/contacts.js";
import type * as schema_messaging from "../schema/messaging.js";
import type * as schema_platform from "../schema/platform.js";
import type * as schema_segments from "../schema/segments.js";
import type * as schema_templates from "../schema/templates.js";
import type * as schema_tenancy from "../schema/tenancy.js";
import type * as signupAlerts from "../signupAlerts.js";
import type * as tasks_lib from "../tasks/lib.js";
import type * as workspace_lib from "../workspace/lib.js";
import type * as workspace_mutations from "../workspace/mutations.js";
import type * as workspace_queries from "../workspace/queries.js";
import type * as workspace_scheduled from "../workspace/scheduled.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminCustomers: typeof adminCustomers;
  auth: typeof auth;
  authEmails: typeof authEmails;
  bachs: typeof bachs;
  billing: typeof billing;
  blog: typeof blog;
  "core/contacts": typeof core_contacts;
  "core/conversations": typeof core_conversations;
  "core/events": typeof core_events;
  "core/permissions": typeof core_permissions;
  "core/tenancy": typeof core_tenancy;
  "core/usage": typeof core_usage;
  crons: typeof crons;
  freeCheckout: typeof freeCheckout;
  "home/mutations": typeof home_mutations;
  "home/queries": typeof home_queries;
  http: typeof http;
  "inbox/lib": typeof inbox_lib;
  "lib/billing": typeof lib_billing;
  "lib/blog": typeof lib_blog;
  "lib/checkoutReturn": typeof lib_checkoutReturn;
  "lib/countries": typeof lib_countries;
  "lib/crypto": typeof lib_crypto;
  "lib/customerAdmin": typeof lib_customerAdmin;
  "lib/developmentBilling": typeof lib_developmentBilling;
  "lib/errors": typeof lib_errors;
  "lib/freeCheckout": typeof lib_freeCheckout;
  "lib/ids": typeof lib_ids;
  "lib/paidCheckoutTest": typeof lib_paidCheckoutTest;
  "lib/phone": typeof lib_phone;
  "lib/plans": typeof lib_plans;
  "lib/prepaidBilling": typeof lib_prepaidBilling;
  "lib/rates": typeof lib_rates;
  "lib/regionalPricing": typeof lib_regionalPricing;
  "lib/signupAlertsEnabled": typeof lib_signupAlertsEnabled;
  "lib/sms": typeof lib_sms;
  "lib/time": typeof lib_time;
  "lib/verificationEmail": typeof lib_verificationEmail;
  "messaging/scheduled": typeof messaging_scheduled;
  "notifications/delivery": typeof notifications_delivery;
  "notifications/lib": typeof notifications_lib;
  "notifications/mutations": typeof notifications_mutations;
  "notifications/queries": typeof notifications_queries;
  onboarding: typeof onboarding;
  "plans/lib": typeof plans_lib;
  "schema/_shared": typeof schema__shared;
  "schema/analytics": typeof schema_analytics;
  "schema/automations": typeof schema_automations;
  "schema/campaigns": typeof schema_campaigns;
  "schema/capture": typeof schema_capture;
  "schema/contacts": typeof schema_contacts;
  "schema/messaging": typeof schema_messaging;
  "schema/platform": typeof schema_platform;
  "schema/segments": typeof schema_segments;
  "schema/templates": typeof schema_templates;
  "schema/tenancy": typeof schema_tenancy;
  signupAlerts: typeof signupAlerts;
  "tasks/lib": typeof tasks_lib;
  "workspace/lib": typeof workspace_lib;
  "workspace/mutations": typeof workspace_mutations;
  "workspace/queries": typeof workspace_queries;
  "workspace/scheduled": typeof workspace_scheduled;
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
