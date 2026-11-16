export function developmentBillingEnabled(env: Record<string, string | undefined> = process.env) {
    return env.BILLING_DEV_CONTROLS === "true"
        && env.BACHS_ENVIRONMENT === "sandbox"
        && ["https://tremendous-corgi-22.convex.cloud", "https://tremendous-corgi-22.eu-west-1.convex.cloud"].includes(env.CONVEX_CLOUD_URL ?? "");
}
