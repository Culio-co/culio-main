import type { Doc } from "../../_generated/dataModel";
import type { ChannelType, FailureReason } from "../../schema/_shared";

// Spec §5.6 provider adapter interface. Adapters are selected by `channel.provider`
// ("demo" | "meta_cloud" | "sms:<name>") in ./index.ts. Nothing outside the delivery
// pipeline (messaging/internal.ts) and template submission may call an adapter.

export type SendInput = {
  channel: Doc<"channels">;
  secrets: unknown; // decrypted channelSecrets payload; null for demo
  to: string; // E.164
  body: string;
  media?: { url: string; mimeType: string; fileName?: string };
  template?: { name: string; language: string; variables: string[]; buttons?: Doc<"templates">["buttons"] };
};

export type SendResult =
  | { ok: true; providerMessageId: string }
  | { ok: false; retryable: boolean; reason: FailureReason; detail: string };

export type SubmitTemplateInput = { channel: Doc<"channels">; secrets: unknown; template: Doc<"templates"> };
export type SubmitTemplateResult = { providerTemplateId: string; status: "submitted" | "approved" | "rejected"; reason?: string };

export type InboundEvent = {
  kind: "inbound"; eventId: string; channelType: ChannelType; from: string; to?: string; body: string;
  providerMessageId?: string; at: number; media?: { providerMediaId: string; mimeType: string; fileName?: string };
  /** Provider account the message arrived on (Meta: phone_number_id). */
  accountId?: string;
  profileName?: string;
  /** Click-to-WhatsApp ad referral (Meta): attributed to source "ads". */
  referral?: { sourceType?: string; sourceId?: string; headline?: string };
};
export type StatusEvent = {
  kind: "status"; eventId: string; providerMessageId: string; status: "sent" | "delivered" | "read" | "failed";
  at: number; failureReason?: FailureReason; detail?: string;
};
export type TemplateStatusEvent = {
  kind: "template_status"; eventId: string; providerTemplateId: string; status: "approved" | "rejected"; reason?: string;
};
export type ChannelStatusEvent = {
  kind: "channel_status"; eventId: string; status: Doc<"channels">["status"]; detail?: string; accountId?: string;
};
export type ProviderEvent = InboundEvent | StatusEvent | TemplateStatusEvent | ChannelStatusEvent;

export interface ProviderAdapter {
  send(input: SendInput): Promise<SendResult>;
  submitTemplate?(input: SubmitTemplateInput): Promise<SubmitTemplateResult>;
  parseWebhook?(request: { headers: Record<string, string>; rawBody: string }): Promise<{ verified: boolean; events: ProviderEvent[] }>;
}
