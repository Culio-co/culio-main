export const paidCheckoutTestAmount = 1;
export const paidCheckoutTestAccessMs = 24 * 60 * 60 * 1000;

export function paidCheckoutTestAllowed(email: string) {
    const normalized = email.trim().toLowerCase();
    return process.env.BACHS_ENVIRONMENT === "production" && Boolean(
        normalized && process.env.BACHS_PAID_TEST_EMAILS?.split(",").some(entry => entry.trim().toLowerCase() === normalized),
    );
}

export function verifyPaidCheckoutTest(
    payment: { status: string; amount: string; currency: string; checkout_id?: unknown; payment_method?: unknown },
    checkoutId: string,
    currency: "USD" | "GHS",
) {
    const method = currency === "USD" ? "USD_CARD" : "MOMO_GHS";
    if (payment.status !== "succeeded" || payment.currency !== currency || payment.payment_method !== method
        || payment.checkout_id !== checkoutId || Number(payment.amount) !== paidCheckoutTestAmount) {
        throw new Error("Payment does not match the live checkout test");
    }
}
