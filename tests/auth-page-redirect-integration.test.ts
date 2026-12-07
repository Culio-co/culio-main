import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { isValidElement } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { appError } from "../convex/lib/errors";
import ForgotPasswordPage from "../src/app/(auth)/forgot-password/page";
import ResetPasswordPage from "../src/app/(auth)/reset-password/page";
import SignInPage from "../src/app/(auth)/sign-in/page";
import SignUpPage from "../src/app/(auth)/sign-up/page";
import SuccessPage from "../src/app/(auth)/success/page";
import VerifyEmailPage from "../src/app/(auth)/verify-email/page";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  isAuthenticated: vi.fn(),
  fetchAuthQuery: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => new Map(),
  headers: mocks.headers,
}));
vi.mock("@/lib/auth-server", () => ({
  isAuthenticated: mocks.isAuthenticated,
  fetchAuthQuery: mocks.fetchAuthQuery,
}));

const email = "member@example.test";
const invite = `/invite/${"a".repeat(72)}`;
const sessionCookie = "better-auth.session_token=example-session";
const search = <T extends Record<string, string>>(params: T) => ({ searchParams: Promise.resolve(params) });
const queries = {
  user: getFunctionName(api.auth.getCurrentUser),
  workspace: getFunctionName(api.workspace.queries.current),
  onboarding: getFunctionName(api.onboarding.getMine),
};
const queryResults = new Map<string, unknown>();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.headers.mockResolvedValue(new Headers({ cookie: sessionCookie }));
  mocks.isAuthenticated.mockResolvedValue(true);
  queryResults.clear();
  queryResults.set(queries.user, { email, emailVerified: true });
  queryResults.set(queries.workspace, { active: { business: { name: "Example workspace" } } });
  queryResults.set(queries.onboarding, null);
  mocks.fetchAuthQuery.mockImplementation(async (query: FunctionReference<"query">) => {
    const name = getFunctionName(query);
    if (!queryResults.has(name)) throw new Error(`Unexpected Convex query ${name}`);
    return queryResults.get(name);
  });
});

const expectRedirect = (page: Promise<unknown>, destination: string) =>
  expect(page).rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;${destination};307;` });

test.each([
  ["sign-in", () => SignInPage(search({}))],
  ["sign-up", () => SignUpPage(search({}))],
  ["forgot password", async () => ForgotPasswordPage()],
  ["reset password without a token", () => ResetPasswordPage(search({}))],
  ["verify email", () => VerifyEmailPage(search({ email }))],
  ["authentication callback", () => SuccessPage(search({}))],
])("%s sends a verified workspace member directly to the dashboard", async (_, renderPage) => {
  await expectRedirect(renderPage(), "/dashboard");
  expect(mocks.fetchAuthQuery.mock.calls.map(([query]) => getFunctionName(query))).toEqual([
    queries.user,
    queries.workspace,
  ]);
});

test.each([
  ["new", null],
  ["partially onboarded", { currentStep: 3 }],
])("a %s account without a workspace continues onboarding", async (_, profile) => {
  queryResults.set(queries.workspace, { active: null });
  queryResults.set(queries.onboarding, profile);
  await expectRedirect(SuccessPage(search({})), "/onboarding");
});

test("a completed onboarding profile can proceed to dashboard workspace setup", async () => {
  queryResults.set(queries.workspace, { active: null });
  queryResults.set(queries.onboarding, { completedAt: 1 });
  await expectRedirect(SuccessPage(search({})), "/dashboard");
});

test("a verified session follows the workspace invitation from sign-in", async () => {
  mocks.headers.mockResolvedValue(new Headers({ cookie: `__Secure-${sessionCookie}` }));
  await expectRedirect(SignInPage(search({ next: invite })), invite);
});

test("an unverified session continues to email verification with its invitation", async () => {
  queryResults.set(queries.user, { email, emailVerified: false });
  await expectRedirect(
    SignInPage(search({ next: invite })),
    `/verify-email?email=${encodeURIComponent(email)}&next=${encodeURIComponent(invite)}`,
  );
  expect(isValidElement(await VerifyEmailPage(search({ email, next: invite })))).toBe(true);
});

test("a verified session follows the workspace invitation from email verification", async () => {
  await expectRedirect(VerifyEmailPage(search({ email, next: invite })), invite);
});

test("an external return destination is ignored", async () => {
  await expectRedirect(SignInPage(search({ next: "https://example.test/" })), "/dashboard");
});

test("a token-bearing reset link is available during an existing session", async () => {
  expect(isValidElement(await ResetPasswordPage(search({ token: "password-reset-token" })))).toBe(true);
  expect(mocks.isAuthenticated).not.toHaveBeenCalled();
});

test("signed-out visitors see sign-in without a backend auth request", async () => {
  mocks.headers.mockResolvedValue(new Headers());
  expect(isValidElement(await SignInPage(search({})))).toBe(true);
  expect(mocks.isAuthenticated).not.toHaveBeenCalled();
});

test("a signed-out callback returns to sign-in with its invitation", async () => {
  mocks.headers.mockResolvedValue(new Headers());
  mocks.isAuthenticated.mockResolvedValue(false);
  await expectRedirect(SuccessPage(search({ next: invite })), `/sign-in?next=${encodeURIComponent(invite)}`);
});

test("a session cookie rejected by the backend still shows sign-in", async () => {
  mocks.isAuthenticated.mockResolvedValue(false);
  expect(isValidElement(await SignInPage(search({})))).toBe(true);
  expect(mocks.fetchAuthQuery).not.toHaveBeenCalled();
});

test("a session revoked between validation and user lookup still shows sign-in", async () => {
  mocks.fetchAuthQuery.mockRejectedValue(new ConvexError("Unauthenticated"));
  expect(isValidElement(await SignInPage(search({})))).toBe(true);
});

test("a session revoked before workspace lookup returns the callback to sign-in", async () => {
  mocks.fetchAuthQuery
    .mockResolvedValueOnce({ email, emailVerified: true })
    .mockRejectedValueOnce(appError("UNAUTHENTICATED", "Sign in to continue."));
  await expectRedirect(SuccessPage(search({})), "/sign-in");
});

test.each([
  ["used Google chooser", SignInPage, "oauth", "state_mismatch"],
  ["cancelled Google signup", SignUpPage, "google", "access_denied"],
  ["provider refused an existing account", SignInPage, "microsoft", "account_not_linked"],
] as const)("%s offers fresh sign-in even with the previous session", async (_, page, provider, error) => {
  expect(isValidElement(await page(search({ provider, error, next: invite })))).toBe(true);
  expect(mocks.isAuthenticated).not.toHaveBeenCalled();
});

test("an unrelated sign-in error does not alter the signed-in redirect", async () => {
  await expectRedirect(SignInPage(search({ error: "state_mismatch" })), "/dashboard");
});
