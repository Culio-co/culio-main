import { createHmac } from "node:crypto"
import { afterEach, expect, test, vi } from "vitest"
import { api, internal } from "../convex/_generated/api"
import { createUser, setupConvex } from "./helpers/workspace"

const provider = vi.hoisted(() => ({
    product: vi.fn(),
    create: vi.fn(),
    checkout: vi.fn(),
    payment: vi.fn(),
}))

vi.mock("@bachs/sdk", async importOriginal => ({
    ...await importOriginal<typeof import("@bachs/sdk")>(),
    Bachs: class {
        environment = "sandbox"
        products = { get: provider.product }
        checkoutSessions = { create: provider.create, get: provider.checkout }
        payments = { get: provider.payment }
    },
}))

afterEach(() => {
    vi.resetAllMocks()
    vi.unstubAllEnvs()
})

test.each([
    ["GHS", "8970.00", "MOMO_GHS"],
    ["USD", "1470.00", "USD_CARD"],
] as const)("five years of Core uses one verified %s payment", async (currency, amount, method) => {
    vi.stubEnv("BACHS_ENVIRONMENT", "sandbox")
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "test")
    vi.stubEnv("BACHS_API_KEY", "test")
    vi.stubEnv("SITE_URL", "https://app.example.test")
    provider.create.mockResolvedValue({ checkout_id: "five-year-checkout", checkout_url: "https://checkout.example.test", expires_at: new Date(Date.now() + 3600000).toISOString() })
    const t = setupConvex()
    const owner = await createUser(t, "long-term@example.invalid")
    await owner.as.mutation(api.onboarding.saveBusiness, { businessName: "Long term", branches: 1, country: "GH", city: "Accra" })
    await owner.as.mutation(api.onboarding.saveContact, { phone: "+233241234567" })
    const args = { currency, frequency: "five-year" as const }
    await owner.as.action(api.bachs.createCheckout, args)
    await owner.as.action(api.bachs.createCheckout, args)
    expect(provider.create).toHaveBeenCalledTimes(1)
    const request = provider.create.mock.calls[0][0]
    expect(request).toMatchObject({ billing_currency: currency, pricing: { currency, amount }, payment_method_types: [method], metadata: { culio_kind: "prepaid" } })
    expect(request.product_cart).toBeUndefined()
    const paidAt = "2028-02-29T12:00:00.000Z"
    provider.checkout.mockResolvedValue({ metadata: request.metadata })
    const payment = { payment_id: "charge", checkout_id: "five-year-checkout", amount, currency, payment_method: method, status: "succeeded", completed_at: paidAt }
    provider.payment.mockResolvedValueOnce({ ...payment, amount: "1.00" }).mockResolvedValue(payment)
    async function deliver(id: string) {
        const time = Math.floor(Date.now() / 1000)
        const body = JSON.stringify({ id, type: "collection.succeeded", organization_id: "org_test", created_at: new Date().toISOString(), data: { checkout_id: payment.checkout_id, charge_id: payment.payment_id } })
        const sig = createHmac("sha256", "test").update(time + "." + body).digest("hex")
        return t.action(internal.bachs.processWebhook, { body, headers: { "x-bachs-signature-v2": "t=" + time + ",v1=" + sig } })
    }
    await expect(deliver("evt_wrong")).rejects.toThrow("does not match")
    expect(await deliver("evt_paid")).toEqual({ status: 200 })
    expect(await deliver("evt_replay")).toEqual({ status: 200 })
    const account = await t.query(internal.billing.getAccount, { userId: owner.id })
    expect(account).toMatchObject({ frequency: "five-year", prepaidUntil: Date.parse("2033-02-28T12:00:00Z") })
})

test("a Ghana business can choose cedi MoMo or the fixed USD card subscription", async () => {
    vi.stubEnv("BACHS_ENVIRONMENT", "sandbox")
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "test")
    vi.stubEnv("BACHS_CULIO_MONTHLY", "core-monthly")
    vi.stubEnv("BACHS_CULIO_ANNUAL", "core-annual")
    vi.stubEnv("BACHS_API_KEY", "test")
    vi.stubEnv("SITE_URL", "https://app.example.test")
    provider.create.mockResolvedValue({ checkout_id: "test-checkout", checkout_url: "https://checkout.example.test", expires_at: new Date(Date.now() + 3600000).toISOString() })
    provider.product.mockResolvedValue({ id: "core-annual", price: { currency: "USD", price_type: "fixed", amount: "468.00" }, billing_cycle: { interval: "year", frequency: 1 } })

    const t = setupConvex()
    const owner = await createUser(t, "pricing@example.invalid")
    await owner.as.mutation(api.onboarding.saveBusiness, { businessName: "Pricing test", branches: 1, country: "GH", city: "Accra" })
    await owner.as.mutation(api.onboarding.saveContact, { phone: "+233241234567" })
    await owner.as.action(api.bachs.createCheckout, { currency: "GHS", frequency: "monthly" })
    expect(provider.create.mock.calls[0][0]).toMatchObject({
        billing_currency: "GHS", payment_method_types: ["MOMO_GHS"],
        pricing: { currency: "GHS", price_type: "fixed", amount: "299.00" },
    })
    await owner.as.action(api.bachs.createCheckout, { currency: "USD", frequency: "annual" })
    expect(provider.create.mock.calls[1][0]).toMatchObject({
        billing_currency: "USD", payment_method_types: ["USD_CARD"],
        product_cart: [{ product_id: "core-annual", quantity: 1 }],
    })

    provider.product.mockResolvedValueOnce({ id: "core-monthly", price: { currency: "USD", price_type: "fixed", amount: "99.00" }, billing_cycle: { interval: "month", frequency: 1 } })
    await expect(owner.as.action(api.bachs.createCheckout, { currency: "USD", frequency: "monthly" })).rejects.toThrow("checkout price has changed")
    expect(provider.create).toHaveBeenCalledTimes(2)
})
