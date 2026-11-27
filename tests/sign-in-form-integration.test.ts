import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import AuthCard from "../src/components/auth/auth-card";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

test.each([null, "email", "email-code", "google", "microsoft"] as const)(
  "the login form opens in email-code mode with last-login method %s",
  lastLoginMethod => {
    const html = renderToStaticMarkup(createElement(AuthCard, { signup: false, lastLoginMethod }));
    expect(html).toContain(">Google</span>");
    expect(html).toContain(">Microsoft</span>");
    expect(html).toContain('type="email"');
    expect(html).not.toContain('name="password"');
    expect(html).toContain("Continue with email");
    expect(html).toContain(">use password</button>");
  },
);
