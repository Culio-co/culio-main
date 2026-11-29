import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createUser, setupConvex, type TestConvex } from "./helpers/workspace";

const email = "member@example.com";
const site = "https://some.convex.site";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SITE_URL", site);
  vi.stubEnv("CONVEX_SITE_URL", site);
  vi.stubEnv("BETTER_AUTH_SECRET", "a-test-secret-used-only-in-the-local-test-suite");
  vi.stubEnv("RESEND_FROM", "login@example.com");
  vi.stubEnv("RESEND_API_KEY", "test-key");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(t: TestConvex, path: string, body: Record<string, string>) {
  return t.fetch("/api/auth/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: site },
    body: JSON.stringify(body),
  });
}

function captureMail() {
  const messages: { to: string[]; subject: string; text: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    expect(url).toBe("https://api.resend.com/emails");
    messages.push(JSON.parse(String(options.body)));
    return Response.json({ id: "test-email" });
  });
  return messages;
}

test("a verified password account can use either its password or a single-use email code", async () => {
  const t = setupConvex();
  const messages = captureMail();
  const credentials = { email, password: "test-password-for-member" };
  expect((await post(t, "sign-up/email", { ...credentials, name: "Member" })).ok).toBe(true);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(messages[0].subject).toBe("Your Culio verification code");
  const verification = messages[0].text.match(/\b\d{6}\b/)![0];
  expect((await post(t, "email-otp/verify-email", { email, otp: verification })).ok).toBe(true);
  expect((await post(t, "sign-in/email", credentials)).ok).toBe(true);

  expect((await post(t, "email-otp/send-verification-otp", { email, type: "sign-in" })).ok).toBe(true);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(messages[1]).toMatchObject({ subject: "Your Culio sign-in code", to: [email] });
  const otp = messages[1].text.match(/\b\d{6}\b/)![0];
  const login = await post(t, "sign-in/email-otp", { email, otp });
  expect(login.ok).toBe(true);
  expect(await login.json()).toMatchObject({ user: { email, emailVerified: true } });
  expect(login.headers.getSetCookie()).toContainEqual(expect.stringMatching(/^__Secure-better-auth\.session_token=[^;]+;/));
  expect((await post(t, "sign-in/email-otp", { email, otp })).ok).toBe(false);
});

test("a code request for an unknown or unverified address returns the generic acknowledgement without sending mail", async () => {
  const t = setupConvex();
  const messages = captureMail();
  await createUser(t, email, { verified: false });
  for (const address of [email, "unknown@example.com"]) {
    const request = await post(t, "email-otp/send-verification-otp", { email: address, type: "sign-in" });
    expect(request.status).toBe(200);
    expect(await request.json()).toEqual({ success: true });
  }
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(messages).toEqual([]);
});

test("resending replaces the previous sign-in code and the replacement expires after ten minutes", async () => {
  const t = setupConvex();
  const messages = captureMail();
  await createUser(t, email);
  for (let request = 0; request < 2; request++) {
    expect((await post(t, "email-otp/send-verification-otp", { email, type: "sign-in" })).ok).toBe(true);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  }
  expect(messages).toHaveLength(2);
  const [first, second] = messages.map(message => message.text.match(/\b\d{6}\b/)![0]);
  if (first !== second) {
    const replaced = await post(t, "sign-in/email-otp", { email, otp: first });
    expect(await replaced.json()).toMatchObject({ code: "INVALID_OTP" });
  }
  vi.setSystemTime(Date.now() + 601_000);
  const expired = await post(t, "sign-in/email-otp", { email, otp: second });
  expect(await expired.json()).toMatchObject({ code: "OTP_EXPIRED" });
});
