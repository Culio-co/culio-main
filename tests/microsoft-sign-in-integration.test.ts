import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { components } from "../convex/_generated/api";
import { setupConvex, type TestConvex } from "./helpers/workspace";

const site = "https://culio.test";
const invite = "/invite/" + "a".repeat(72);
const callbackURL = "/success?next=" + encodeURIComponent(invite);
const errorCallbackURL = "/sign-in?provider=microsoft&next=" + encodeURIComponent(invite);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SITE_URL", site);
  vi.stubEnv("CONVEX_SITE_URL", "https://test.convex.site");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("MICROSOFT_CLIENT_ID", "test-client");
  vi.stubEnv("MICROSOFT_CLIENT_SECRET", "test-secret");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function start(t: TestConvex) {
  return t.fetch("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: site },
    body: JSON.stringify({ provider: "microsoft", callbackURL, errorCallbackURL }),
  });
}

async function startCallback(t: TestConvex) {
  const response = await start(t);
  expect(response.status).toBe(200);
  const url = new URL((await response.json()).url);
  expect(url.origin + url.pathname).toBe("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
  expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
  expect(url.searchParams.get("redirect_uri")).toBe(site + "/api/auth/callback/microsoft");
  const state = url.searchParams.get("state");
  expect(state).toBeTruthy();
  const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
  return (query: string) => t.fetch(`/api/auth/callback/microsoft?state=${state}&${query}`, { headers: { cookie } });
}

test.each(["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"])("Microsoft requires %s", async key => {
  vi.stubEnv(key, "");
  const response = await start(setupConvex());
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: "PROVIDER_NOT_FOUND" });
});

test("declining Microsoft sign-in returns to the sign-in form with the invitation", async () => {
  const callback = await startCallback(setupConvex());
  const response = await callback("error=access_denied");
  expect(response.headers.get("location")).toBe(errorCallbackURL + "&error=access_denied");
});

test.each([true, false])("Microsoft signup respects email verification (%s) and keeps the invitation", async verified => {
  const t = setupConvex();
  const callback = await startCallback(t);
  const email = "employee@example.com";
  const profile = { sub: "test-employee", name: "Employee", email, email_verified: verified };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const idToken = [encode({ alg: "RS256" }), encode(profile), "fixture"].join(".");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.href === "https://login.microsoftonline.com/common/oauth2/v2.0/token") {
      return Response.json({ access_token: "test-access-token", token_type: "Bearer", id_token: idToken });
    }
    if (url.hostname === "graph.microsoft.com") return new Response(null, { status: 404 });
    throw new Error("Unexpected request to " + url.origin);
  });

  const response = await callback("code=test-code");
  expect(response.headers.get("location")).toBe(callbackURL);
  expect(response.headers.getSetCookie()).toContainEqual(expect.stringMatching(/^__Secure-better-auth\.session_token=[^;]+;/));
  const user = await t.query(components.betterAuth.adapter.findOne, {
    model: "user", where: [{ field: "email", value: email }],
  });
  expect(user).toMatchObject({ emailVerified: verified });
  const otp = await t.query(components.betterAuth.adapter.findOne, {
    model: "verification", where: [{ field: "identifier", value: "email-verification-otp-" + email }],
  });
  expect(Boolean(otp)).toBe(!verified);
});
