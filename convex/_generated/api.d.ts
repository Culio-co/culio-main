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
import type * as crons from "../crons.js";
import type * as freeCheckout from "../freeCheckout.js";
import type * as http from "../http.js";
import type * as lib_billing from "../lib/billing.js";
import type * as lib_blog from "../lib/blog.js";
import type * as lib_checkoutReturn from "../lib/checkoutReturn.js";
import type * as lib_countries from "../lib/countries.js";
import type * as lib_customerAdmin from "../lib/customerAdmin.js";
import type * as lib_developmentBilling from "../lib/developmentBilling.js";
import type * as lib_freeCheckout from "../lib/freeCheckout.js";
import type * as lib_paidCheckoutTest from "../lib/paidCheckoutTest.js";
import type * as lib_prepaidBilling from "../lib/prepaidBilling.js";
import type * as lib_regionalPricing from "../lib/regionalPricing.js";
import type * as lib_signupAlertsEnabled from "../lib/signupAlertsEnabled.js";
import type * as lib_verificationEmail from "../lib/verificationEmail.js";
import type * as onboarding from "../onboarding.js";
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
  crons: typeof crons;
  freeCheckout: typeof freeCheckout;
  http: typeof http;
  "lib/billing": typeof lib_billing;
  "lib/blog": typeof lib_blog;
  "lib/checkoutReturn": typeof lib_checkoutReturn;
  "lib/countries": typeof lib_countries;
  "lib/customerAdmin": typeof lib_customerAdmin;
  "lib/developmentBilling": typeof lib_developmentBilling;
  "lib/freeCheckout": typeof lib_freeCheckout;
  "lib/paidCheckoutTest": typeof lib_paidCheckoutTest;
  "lib/prepaidBilling": typeof lib_prepaidBilling;
  "lib/regionalPricing": typeof lib_regionalPricing;
  "lib/signupAlertsEnabled": typeof lib_signupAlertsEnabled;
  "lib/verificationEmail": typeof lib_verificationEmail;
  onboarding: typeof onboarding;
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
