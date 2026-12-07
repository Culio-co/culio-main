import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { api } from "../convex/_generated/api";
import { setupConvex } from "./helpers/workspace";

const site = "https://culio.test";
const first = { sub: "first-google-user", name: "First Owner", email: "first@example.com", email_verified: true };
const second = { sub: "second-google-user", name: "Second Owner", email: "second@example.com", email_verified: true };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SITE_URL", site);
  vi.stubEnv("CONVEX_SITE_URL", "https://test.convex.site");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("GOOGLE_CLIENT_ID", "test-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-secret");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("a new Google choice switches to the existing account and a used chooser returns to sign-in", async () => {
  const t = setupConvex();
  const profiles = new Map([["first", first], ["second", second]]);
  const exchanges: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    expect(request.url).toBe("https://oauth2.googleapis.com/token");
    const code = new URLSearchParams(await request.text()).get("code") ?? "";
    const profile = profiles.get(code);
    if (!profile) throw new Error("Unknown test Google account");
    exchanges.push(code);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return Response.json({ access_token: "fixture", token_type: "Bearer", id_token: [encode({ alg: "RS256" }), encode(profile), "fixture"].join(".") });
  });

  const cookies = new Map<string, string>();
  async function auth(path: string, body?: Record<string, string>) {
    const headers = new Headers({ Origin: site, Cookie: Array.from(cookies.values()).join("; ") });
    if (body) headers.set("Content-Type", "application/json");
    const response = await t.fetch("/api/auth/" + path, {
      headers, method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
    });
    for (const value of response.headers.getSetCookie()) {
      const cookie = value.split(";")[0];
      const key = cookie.slice(0, cookie.indexOf("="));
      if (/;\s*Max-Age=0(?:;|$)/i.test(value)) cookies.delete(key);
      else cookies.set(key, cookie);
    }
    return response;
  }

  async function chooseAccount() {
    const started = await auth("sign-in/social", {
      provider: "google", callbackURL: "/success", errorCallbackURL: "/sign-up?provider=google",
    });
    expect(started.status).toBe(200);
    const url = new URL((await started.json()).url);
    expect(url.searchParams.get("prompt")).toBe("select_account");
    const state = url.searchParams.get("state");
    expect(state).toBeTruthy();
    return "callback/google?state=" + encodeURIComponent(state!) + "&code=";
  }

  async function currentAccount() {
    const result = await auth("get-session");
    expect(result.status).toBe(200);
    const { user, session } = await result.json();
    return { user, as: t.withIdentity({ subject: user.id, sessionId: session.id }) };
  }

  const existing = await chooseAccount();
  expect((await auth(existing + "second")).headers.get("location")).toBe("/success");
  const secondAccount = await currentAccount();
  expect(secondAccount.user.email).toBe(second.email);
  await secondAccount.as.mutation(api.onboarding.saveBusiness, {
    businessName: "Second Workspace", branches: 1, country: "GB", city: "London",
  });

  const previousChooser = await chooseAccount();
  expect((await auth(previousChooser + "first")).headers.get("location")).toBe("/success");
  const firstAccount = await currentAccount();
  expect(firstAccount.user.email).toBe(first.email);
  await firstAccount.as.mutation(api.onboarding.saveBusiness, {
    businessName: "First Workspace", branches: 1, country: "GH", city: "Accra",
  });

  const reused = await auth(previousChooser + "second");
  expect(reused.headers.get("location")).toBe(site + "/sign-in?provider=oauth&error=state_mismatch");
  expect(exchanges).toEqual(["second", "first"]);

  const nextChooser = await chooseAccount();
  expect((await auth(nextChooser + "second")).headers.get("location")).toBe("/success");
  const switched = await currentAccount();
  expect(switched.user).toMatchObject({ id: secondAccount.user.id, email: second.email });
  expect(await switched.as.query(api.onboarding.getMine)).toMatchObject({ businessName: "Second Workspace" });
  expect(await firstAccount.as.query(api.onboarding.getMine)).toMatchObject({ businessName: "First Workspace" });

  expect((await auth("sign-out", {})).ok).toBe(true);
  expect(await (await auth("get-session")).json()).toBeNull();
}, 20_000);
