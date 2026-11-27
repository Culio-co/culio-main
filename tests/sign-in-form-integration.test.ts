import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import AuthCard from "../src/components/common/auth-card";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

test.each([null, "email", "email-code", "google", "microsoft"] as const)(
  "the login form opens in email-code mode with last-login method %s",
  lastLoginMethod => {
    const html = renderToStaticMarkup(createElement(AuthCard, { signup: false, lastLoginMethod }));
    expect(html).toContain("Continue with Google");
    expect(html).toContain("Continue with Microsoft");
    expect(html).toContain('type="email"');
    expect(html).not.toContain('name="password"');
    expect(html).toContain("Continue with email");
    expect(html).toContain("Use password instead");
  },
);
