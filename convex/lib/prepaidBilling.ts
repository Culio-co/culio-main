export function prepaidPrice(frequency: "monthly" | "annual") {
    return frequency === "monthly" ? 299 : 2868;
}

export function prepaidExpiry(paidAt: number, frequency: "monthly" | "annual", existingEnd = 0) {
    const start = new Date(Math.max(paidAt, existingEnd));
    const day = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() + (frequency === "monthly" ? 1 : 12));
    const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, lastDay));
    return start.getTime();
}

export function verifyPrepaidPayment(payment: { status: string; amount: string; currency: string; checkout_id?: unknown; payment_method?: unknown }, checkoutId: string, frequency: "monthly" | "annual") {
    if (payment.status !== "succeeded" || payment.currency !== "GHS" || payment.payment_method !== "MOMO_GHS" || payment.checkout_id !== checkoutId || Number(payment.amount) !== prepaidPrice(frequency)) throw new Error("Payment does not match the Ghana access pass");
}
