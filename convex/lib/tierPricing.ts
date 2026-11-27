import type { BillingFrequency } from "./billing.ts";

export type OptionalTier = "starter" | "pro";
export type TierProduct = { tier: OptionalTier; frequency: BillingFrequency; productId: string; amount: number };

const tiers = ["starter", "pro"] as const;
const frequencies = ["monthly", "annual"] as const;

/** Active sale catalog. An unset, invalid, or ambiguous product stays off sale. */
export function tierProducts(env: Record<string, string | undefined>): TierProduct[] {
  const products = tiers.flatMap(tier => frequencies.flatMap(frequency => {
    const key = "BACHS_" + tier.toUpperCase() + "_" + frequency.toUpperCase();
    const productId = env[key]?.trim();
    const price = env[key + "_PRICE"]?.trim();
    if (!productId || !price || !/^\d{1,6}(?:\.\d{1,2})?$/.test(price) || Number(price) <= 0) return [];
    return [{ tier, frequency, productId, amount: Number(price) }];
  }));
  const ids = [env.BACHS_CULIO_MONTHLY?.trim(), env.BACHS_CULIO_ANNUAL?.trim(), ...products.map(product => product.productId)];
  return products.filter(product => ids.filter(id => id === product.productId).length === 1);
}

export function matchesTierProduct(product: {
  id: string; archived_at?: string | null;
  price: { currency: string; price_type: string; amount: string };
  billing_cycle?: { interval?: string; frequency?: number } | null;
}, offer: Pick<TierProduct, "frequency" | "productId" | "amount">) {
  return product.id === offer.productId && !product.archived_at && product.price.currency === "USD" &&
    product.price.price_type === "fixed" && Number(product.price.amount) === offer.amount &&
    product.billing_cycle?.interval === (offer.frequency === "monthly" ? "month" : "year") && product.billing_cycle.frequency === 1;
}

export function offeredTier(env: Record<string, string | undefined>, tier: OptionalTier, frequency: BillingFrequency) {
  return tierProducts(env).find(product => product.tier === tier && product.frequency === frequency);
}
