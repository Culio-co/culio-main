import type { CampaignGoal, ChannelType, FailureReason } from "../../schema/_shared";
import type { ProviderAdapter } from "./types";

// Spec §5.7 demo provider. `send` never leaves Convex; what happens afterwards (receipts,
// replies, template decisions) is planned by the pure functions below and scheduled by
// convex/messaging/demo.ts, so tests can drive every branch with a stubbed random source.

export const DEMO_PROVIDER = "demo";
export const DEMO_TEMPLATE_DECISION_MS = 20_000;

function randomId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export const demoAdapter: ProviderAdapter = {
  async send() {
    return { ok: true, providerMessageId: `demo_${randomId()}` };
  },
  async submitTemplate() {
    return { providerTemplateId: `demo_tpl_${randomId()}`, status: "submitted" };
  },
};

type Random = () => number;
const between = (random: Random, min: number, max: number) => Math.round(min + random() * (max - min));

export type DemoDeliveryPlan =
  | { outcome: "failed"; afterMs: number; reason: FailureReason }
  | { outcome: "delivered"; deliveredAfterMs: number; readAfterMs?: number };

/** 5% fail as invalid_number; otherwise delivered after 2–5 s, and 60% of WhatsApp messages read after 5–20 s. */
export function planDemoDelivery(channelType: ChannelType, random: Random = Math.random): DemoDeliveryPlan {
  if (random() < 0.05) return { outcome: "failed", afterMs: between(random, 2_000, 5_000), reason: "invalid_number" };
  const deliveredAfterMs = between(random, 2_000, 5_000);
  if (channelType === "whatsapp" && random() < 0.6) {
    return { outcome: "delivered", deliveredAfterMs, readAfterMs: Math.max(deliveredAfterMs + 1_000, between(random, 5_000, 20_000)) };
  }
  return { outcome: "delivered", deliveredAfterMs };
}

const CANNED_REPLIES: Record<CampaignGoal | "default", string[]> = {
  promo: ["Is this still available this weekend?", "How much is it with the discount?", "Yes please, book me in!"],
  winback: ["Thanks for remembering me! Do you have space on Saturday?", "I'd love to come back. What times are free?", "Can I bring a friend too?"],
  appointment_reminder: ["Yes, I'll be there.", "Can we move it to the afternoon?", "Confirmed, thank you!"],
  enquiry_follow_up: ["Yes, I'm still interested. What's the price?", "Can you send more details?", "Sorry for the late reply, is it still possible?"],
  review_request: ["5 stars, thank you!", "It was great, I'll leave a review.", "Service was good but a bit slow."],
  referral_request: ["My sister might be interested, I'll share it.", "Sure, how does the referral work?", "Sent it to two friends!"],
  event_invite: ["Count me in!", "What time does it start?", "Can I bring someone?"],
  announcement: ["Sounds great, tell me more.", "When does it start?", "How much does it cost?"],
  default: ["Thank you!", "Can you tell me more?", "Yes please."],
};

/**
 * Simulated customer reply for campaign/automation messages to sample contacts: 20% reply after
 * 10–60 s, chosen from canned replies per goal; about 1 in 10 replies (2% of messages) is "STOP".
 */
export function planDemoReply(goal: CampaignGoal | undefined, random: Random = Math.random): { afterMs: number; body: string } | null {
  if (random() >= 0.2) return null;
  const afterMs = between(random, 10_000, 60_000);
  if (random() < 0.1) return { afterMs, body: "STOP" };
  const replies = CANNED_REPLIES[goal ?? "default"];
  return { afterMs, body: replies[Math.min(replies.length - 1, Math.floor(random() * replies.length))] };
}

/** Demo template review: rejected when the body contains "guarantee" (to exercise the rejected state), otherwise approved. */
export function demoTemplateDecision(body: string): { status: "approved" } | { status: "rejected"; reason: string } {
  if (/guarantee/i.test(body)) {
    return { status: "rejected", reason: "Promotional claims such as guarantees are not allowed. Remove the guarantee and resubmit." };
  }
  return { status: "approved" };
}
