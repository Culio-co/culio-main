import { getFunctionName, type FunctionReference } from "convex/server"
import { expect, test, vi } from "vitest"

import { api } from "../convex/_generated/api"
import ActivatePage from "../src/app/activate/page"
import { MarketingPricing } from "../src/components/marketing/marketing-pricing"
import { displayCurrencyForCountry } from "../src/lib/activation-currency"

const mocks = vi.hoisted(() => ({ headers: vi.fn(), fetchAuthQuery: vi.fn() }))

vi.mock("next/headers", () => ({ headers: mocks.headers }))
vi.mock("@/lib/auth-server", () => ({ fetchAuthQuery: mocks.fetchAuthQuery }))
vi.mock("@/lib/require-verified-user", () => ({
    requireVerifiedUser: async () => ({ _id: "owner" }),
}))
vi.mock("@/components/onboarding/activation-page", () => ({ default: () => null }))
vi.mock("@/components/marketing/public-pricing", () => ({ PublicPricing: () => null }))

test.each([
    ["GH", "GHS"],
    [" gb ", "GBP"],
    ["UK", "GBP"],
    ["JE", "GBP"],
    ["FR", "EUR"],
    ["CH", "EUR"],
    ["NO", "EUR"],
    ["PL", "EUR"],
    ["US", "USD"],
    ["CA", "USD"],
    ["NG", "USD"],
    ["XX", "USD"],
    [null, "USD"],
    [undefined, "USD"],
] as const)("selects the display currency for %s", (country, currency) => {
    expect(displayCurrencyForCountry(country)).toBe(currency)
})

test("activation starts in the saved business country's display currency", async () => {
    const queries = new Map<string, unknown>([
        [getFunctionName(api.billing.getPricing), { currency: "USD", region: "global" }],
        [getFunctionName(api.freeCheckout.canStart), false],
        [getFunctionName(api.workspace.queries.current), { active: null }],
        [getFunctionName(api.onboarding.getMine), { country: "GB" }],
    ])
    mocks.fetchAuthQuery.mockImplementation(async (query: FunctionReference<"query">) => {
        const name = getFunctionName(query)
        if (!queries.has(name)) throw new Error("Unexpected query " + name)
        return queries.get(name)
    })

    expect(await ActivatePage()).toMatchObject({ props: { initialCurrency: "GBP" } })
})

test("homepage and public pricing start in the currency for the request's country", async () => {
    mocks.headers.mockResolvedValueOnce(new Headers({ "x-vercel-ip-country": "GH" }))
    expect(await MarketingPricing({ embedded: true })).toMatchObject({
        props: { initialCurrency: "GHS", embedded: true },
    })

    mocks.headers.mockResolvedValueOnce(new Headers({ "x-vercel-ip-country": "FR" }))
    expect(await MarketingPricing({})).toMatchObject({
        props: { initialCurrency: "EUR", embedded: false },
    })
})
