import { DEMO_PROVIDER, demoAdapter } from "./demo";
import type { ProviderAdapter } from "./types";

// Adapter selection by `channel.provider`. Real adapters land in Phase 4: `meta_cloud` (A4.1)
// and `sms:<provider>` (A4.3). Until then a non-demo channel has no adapter and its sends fail
// with provider_error (they are also blocked earlier by the plan gate).

const ADAPTERS: Record<string, ProviderAdapter> = {
  [DEMO_PROVIDER]: demoAdapter,
};

export function getAdapter(provider: string): ProviderAdapter | null {
  return ADAPTERS[provider] ?? null;
}

export function isDemoProvider(provider: string | undefined): boolean {
  return provider === DEMO_PROVIDER;
}
