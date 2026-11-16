export const freeTestAccessMs = 24 * 60 * 60 * 1000;

export function freeCheckoutAllowed(email: string, allowlist = process.env.BACHS_FREE_TEST_EMAILS) {
    const normalized = email.trim().toLowerCase();
    return Boolean(normalized && allowlist?.split(",").some(item => item.trim().toLowerCase() === normalized));
}

export function isCompletedFreeCheckout(
    checkout: { checkout_id: string; status: string; amount?: string; currency?: string; charge?: unknown; recurring?: unknown },
    expected: { checkoutId: string; currency: string },
) {
    return checkout.checkout_id === expected.checkoutId
        && checkout.status === "completed"
        && /^0(?:\.0+)?$/.test(checkout.amount ?? "")
        && checkout.currency === expected.currency
        && !checkout.charge
        && !checkout.recurring;
}
