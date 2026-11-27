import test from "node:test";
import assert from "node:assert/strict";
import { resolveHostRoute } from "../src/lib/host-routing.ts";

const split = { marketingOrigin: "https://culio.co", appOrigin: "https://app.culio.co" };
const route = (host, pathname, origins = split) => resolveHostRoute({ host, pathname, ...origins });

test("marketing host sends app pages to app.culio.co", () => {
  for (const path of ["/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/verify-email", "/success", "/onboarding", "/dashboard", "/dashboard/inbox", "/activate", "/billing/return", "/admin", "/admin/blog/1", "/invite/abc"]) {
    assert.deepEqual(route("culio.co", path), { type: "redirect", origin: "https://app.culio.co", pathname: path, permanent: false }, path);
  }
});

test("marketing host serves marketing pages", () => {
  for (const path of ["/", "/blog", "/blog/hello", "/contact", "/roadmap", "/terms", "/privacy", "/sign-upx", "/dashboards"]) {
    assert.deepEqual(route("culio.co", path), { type: "next" }, path);
  }
});

test("app host serves app pages and sends the rest to culio.co", () => {
  assert.deepEqual(route("app.culio.co", "/sign-in"), { type: "next" });
  assert.deepEqual(route("app.culio.co", "/dashboard/settings"), { type: "next" });
  assert.deepEqual(route("app.culio.co", "/"), { type: "rewrite", pathname: "/success" });
  assert.deepEqual(route("app.culio.co", "/blog/hello"), { type: "redirect", origin: "https://culio.co", pathname: "/blog/hello", permanent: true });
  assert.deepEqual(route("app.culio.co", "/terms"), { type: "redirect", origin: "https://culio.co", pathname: "/terms", permanent: true });
});

test("legacy /auth links go to the new paths", () => {
  assert.deepEqual(route("culio.co", "/auth/signin"), { type: "redirect", origin: "https://app.culio.co", pathname: "/sign-in", permanent: true });
  assert.deepEqual(route("culio.co", "/auth/signup/"), { type: "redirect", origin: "https://app.culio.co", pathname: "/sign-up", permanent: true });
  assert.deepEqual(route("app.culio.co", "/auth/reset-password"), { type: "redirect", origin: "", pathname: "/reset-password", permanent: true });
  assert.deepEqual(route("localhost:3000", "/auth/verify-email", { marketingOrigin: "", appOrigin: "" }), { type: "redirect", origin: "", pathname: "/verify-email", permanent: true });
});

test("unknown hosts and a disabled split serve everything", () => {
  assert.deepEqual(route("culio-preview.vercel.app", "/dashboard"), { type: "next" });
  assert.deepEqual(route("culio.co", "/dashboard", { marketingOrigin: "https://culio.co", appOrigin: "" }), { type: "next" });
  assert.deepEqual(route("localhost:3000", "/sign-in", { marketingOrigin: "http://localhost:3000", appOrigin: "http://localhost:3000" }), { type: "next" });
});

test("ports are part of the host in local development", () => {
  const local = { marketingOrigin: "http://localhost:3000", appOrigin: "http://app.localhost:3000" };
  assert.deepEqual(route("localhost:3000", "/sign-up", local), { type: "redirect", origin: "http://app.localhost:3000", pathname: "/sign-up", permanent: false });
  assert.deepEqual(route("app.localhost:3000", "/sign-up", local), { type: "next" });
});

test("capture links work on both hosts", () => {
  for (const host of ["culio.co", "app.culio.co"]) {
    assert.deepEqual(route(host, "/l/abc123"), { type: "next" }, host);
    assert.deepEqual(route(host, "/o/token"), { type: "next" }, host);
  }
  assert.deepEqual(route("culio.co", "/legal"), { type: "next" });
});
