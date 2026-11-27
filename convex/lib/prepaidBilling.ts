import type { CoreBillingPeriod } from "./billing";

export function prepaidExpiry(paidAt: number, frequency: CoreBillingPeriod, existingEnd = 0) {
    const start = new Date(Math.max(paidAt, existingEnd));
    const day = start.getUTCDate();
    start.setUTCDate(1);
    const months = { monthly: 1, annual: 12, "five-year": 60 };
    start.setUTCMonth(start.getUTCMonth() + months[frequency]);
    const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, lastDay));
    return start.getTime();
}

export function verifyPrepaidPayment(payment: { status: string; amount: string; currency: string; checkout_id?: unknown; payment_method?: unknown }, checkoutId: string, currency: "GHS" | "USD", amount: number) {
    const method = currency === "GHS" ? "MOMO_GHS" : "USD_CARD";
    if (payment.status !== "succeeded" || payment.currency !== currency || payment.payment_method !== method || payment.checkout_id !== checkoutId || Number(payment.amount) !== amount) throw new Error("Payment does not match the prepaid access pass");
}
