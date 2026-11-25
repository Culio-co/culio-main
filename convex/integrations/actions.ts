import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { encryptSecret, hashToken, messagingKey } from "../lib/crypto";
import { fail } from "../lib/errors";
import { apiKey, webhookSecret } from "../lib/ids";

// Spec §7.10: API keys and webhook signing secrets are generated here (outside a mutation, so the
// randomness is never replayed), shown once, and stored hashed or encrypted. The internal
// mutations check `integrations.manage` and the `api_webhooks` feature with the caller's identity.

function encryptionKey(): string {
  try {
    return messagingKey();
  } catch {
    fail("CONFLICT", "Webhooks aren't available yet on this workspace's server. Please contact support.");
  }
}

export const createApiKey = action({
  args: { businessId: v.id("businesses"), name: v.string(), scopes: v.array(v.string()) },
  returns: v.object({ keyId: v.id("apiKeys"), key: v.string(), prefix: v.string() }),
  handler: async (ctx, args): Promise<{ keyId: Id<"apiKeys">; key: string; prefix: string }> => {
    const { key, prefix } = apiKey();
    const keyId: Id<"apiKeys"> = await ctx.runMutation(internal.integrations.internal.storeApiKey, { ...args, prefix, keyHash: await hashToken(key) });
    return { keyId, key, prefix };
  },
});

export const createWebhookEndpoint = action({
  args: { businessId: v.id("businesses"), url: v.string(), events: v.array(v.string()) },
  returns: v.object({ endpointId: v.id("webhookEndpoints"), secret: v.string() }),
  handler: async (ctx, args): Promise<{ endpointId: Id<"webhookEndpoints">; secret: string }> => {
    const secret = webhookSecret();
    const { ciphertext, iv } = await encryptSecret(secret, encryptionKey());
    const endpointId: Id<"webhookEndpoints"> = await ctx.runMutation(internal.integrations.internal.storeWebhookEndpoint, { ...args, secretCiphertext: ciphertext, iv });
    return { endpointId, secret };
  },
});

/** Issues a new signing secret; the old one stops verifying immediately. */
export const rotateWebhookSecret = action({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints") },
  returns: v.object({ secret: v.string() }),
  handler: async (ctx, args): Promise<{ secret: string }> => {
    const secret = webhookSecret();
    const { ciphertext, iv } = await encryptSecret(secret, encryptionKey());
    await ctx.runMutation(internal.integrations.internal.storeWebhookSecret, { ...args, secretCiphertext: ciphertext, iv });
    return { secret };
  },
});
