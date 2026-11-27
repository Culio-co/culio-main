import { DEMO_PROVIDER, demoAdapter } from "./demo";
import { META_PROVIDER, metaCloudAdapter } from "./metaCloud";
import type { ProviderAdapter } from "./types";

// Adapter selection by `channel.provider`: demo, and `meta_cloud` (A4.1). `sms:<provider>` lands
// with A4.3; until then an SMS channel without an adapter fails sends with provider_error. A
// meta_cloud channel can only exist once embedded signup (A4.2) stores its credentials.

const ADAPTERS: Record<string, ProviderAdapter> = {
  [DEMO_PROVIDER]: demoAdapter,
  [META_PROVIDER]: metaCloudAdapter,
};

export function getAdapter(provider: string): ProviderAdapter | null {
  return ADAPTERS[provider] ?? null;
}

export function isDemoProvider(provider: string | undefined): boolean {
  return provider === DEMO_PROVIDER;
}
