import { SAMPLE_VARIABLES } from "../../lib/render";
import { hmacSha256Hex, timingSafeEqual } from "../../lib/crypto";
import type { FailureReason } from "../../schema/_shared";
import type { ProviderAdapter, ProviderEvent, SendInput, SendResult, SubmitTemplateInput, SubmitTemplateResult } from "./types";

// Spec §5.6 / A4.1: Meta WhatsApp Cloud API adapter.
//
// Payload shapes and error codes follow Meta's Cloud API documentation as known when this was
// written; the fixtures in tests/fixtures/meta are hand-written to those shapes, not recorded
// traffic. Re-check against the current docs (and record real fixtures) when credentials
// exist (D4 / A4.2). No route reaches this adapter's webhook parser yet.

export const META_PROVIDER = "meta_cloud";
export const DEFAULT_GRAPH_VERSION = "v21.0";
export type MetaSecrets = { accessToken: string };

const graphBase = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || DEFAULT_GRAPH_VERSION}`;

const RETRYABLE_CODES = new Set([4, 613, 80007, 130429, 131056]);
const TEMPLATE_CODES = new Set([132000, 132001, 132005, 132007, 132012, 132015, 132016, 132068, 132069]);
const DISCONNECTED_CODES = new Set([10, 190, 200, 131031, 368]);

/** Meta error code → our failure reason and whether an automatic retry is safe. */
export function mapMetaError(code: number | undefined, httpStatus?: number): { reason: FailureReason; retryable: boolean } {
  if (code !== undefined && RETRYABLE_CODES.has(code)) return { reason: "provider_error", retryable: true };
  if (httpStatus === 429) return { reason: "provider_error", retryable: true };
  if (code === 131047) return { reason: "window_closed", retryable: false };
  if (code === 131026) return { reason: "whatsapp_unavailable", retryable: false };
  if (code === 131050) return { reason: "opted_out", retryable: false };
  if (code === 131021 || code === 131030) return { reason: "invalid_number", retryable: false };
  if (code !== undefined && TEMPLATE_CODES.has(code)) return { reason: "template_not_approved", retryable: false };
  if (code !== undefined && DISCONNECTED_CODES.has(code)) return { reason: "channel_disconnected", retryable: false };
  return { reason: "provider_error", retryable: false };
}

/** Request body for POST /{phone-number-id}/messages. */
export function buildMessagePayload(input: Pick<SendInput, "to" | "body" | "media" | "template">): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to: input.to.replace(/^\+/, "") };
  if (input.template) {
    const parameters = input.template.variables.map(text => ({ type: "text", text: text || " " }));
    return {
      ...base, type: "template",
      template: { name: input.template.name, language: { code: input.template.language }, components: parameters.length ? [{ type: "body", parameters }] : [] },
    };
  }
  if (input.media) {
    const type = input.media.mimeType.startsWith("image/") ? "image" : input.media.mimeType.startsWith("video/") ? "video"
      : input.media.mimeType.startsWith("audio/") ? "audio" : "document";
    const media: Record<string, unknown> = { link: input.media.url };
    if (type !== "audio" && input.body) media.caption = input.body;
    if (type === "document" && input.media.fileName) media.filename = input.media.fileName;
    return { ...base, type, [type]: media };
  }
  return { ...base, type: "text", text: { body: input.body, preview_url: false } };
}

function isConnectionFailure(error: unknown) {
  const cause = (error as { cause?: { code?: string } })?.cause?.code;
  return ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ECONNRESET"].includes(cause ?? "");
}

async function graphPost(path: string, token: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> | null } | { connectionFailed: boolean; message: string }> {
  try {
    const response = await fetch(`${graphBase()}/${path}`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => null) as Record<string, unknown> | null;
    return { status: response.status, json };
  } catch (error) {
    return { connectionFailed: isConnectionFailure(error), message: error instanceof Error ? error.message : "Network error" };
  }
}

/** Named `{{first_name}}` variables → Meta's positional `{{1}}`, in template.variables order. */
export function toPositional(body: string, variables: string[]): string {
  return body.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (match, name: string) => {
    const index = variables.indexOf(name);
    return index === -1 ? match : `{{${index + 1}}}`;
  });
}

/** Meta template names: lower-case letters, digits and underscores. */
export function metaTemplateName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 500) || "template";
}

export function buildTemplatePayload(template: SubmitTemplateInput["template"]): Record<string, unknown> {
  const components: Array<Record<string, unknown>> = [{
    type: "BODY", text: toPositional(template.body, template.variables),
    ...(template.variables.length ? { example: { body_text: [template.variables.map(name => SAMPLE_VARIABLES[name] ?? "Sample")] } } : {}),
  }];
  if (template.footer) components.push({ type: "FOOTER", text: template.footer });
  if (template.buttons.length) {
    components.push({
      type: "BUTTONS",
      buttons: template.buttons.map(button => button.type === "quick_reply" ? { type: "QUICK_REPLY", text: button.text }
        : button.type === "url" ? { type: "URL", text: button.text, url: button.value } : { type: "PHONE_NUMBER", text: button.text, phone_number: button.value }),
    });
  }
  return {
    name: template.providerTemplateName ?? metaTemplateName(template.name), language: template.language,
    category: template.waCategory === "utility" ? "UTILITY" : "MARKETING", components,
  };
}

function secretsOf(value: unknown): MetaSecrets | null {
  const token = (value as { accessToken?: unknown } | null)?.accessToken;
  return typeof token === "string" && token ? { accessToken: token } : null;
}

type MetaStatus = { id: string; status: string; timestamp: string; errors?: Array<{ code?: number; title?: string; message?: string }> };
type MetaMessage = {
  id: string; from: string; timestamp: string; type: string;
  text?: { body: string }; button?: { text: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
  image?: MetaMedia; video?: MetaMedia; audio?: MetaMedia; document?: MetaMedia & { filename?: string }; sticker?: MetaMedia;
  referral?: { source_type?: string; source_id?: string; headline?: string };
};
type MetaMedia = { id: string; mime_type: string; caption?: string };

/** X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, raw body). */
export async function verifyMetaSignature(rawBody: string, header: string | undefined, appSecret: string | undefined): Promise<boolean> {
  if (!appSecret || !header?.startsWith("sha256=")) return false;
  return timingSafeEqual(header.slice("sha256=".length).toLowerCase(), await hmacSha256Hex(appSecret, rawBody));
}

/** GET /whatsapp/webhook subscription handshake: returns the challenge to echo, or null. */
export function verifySubscription(params: URLSearchParams, verifyToken = process.env.META_WEBHOOK_VERIFY_TOKEN): string | null {
  if (!verifyToken || params.get("hub.mode") !== "subscribe") return null;
  const token = params.get("hub.verify_token") ?? "";
  return timingSafeEqual(token, verifyToken) ? params.get("hub.challenge") : null;
}

/** Webhook body → provider-neutral events. Unknown fields and message types are ignored or labelled. */
export function parseMetaEvents(payload: unknown): ProviderEvent[] {
  const events: ProviderEvent[] = [];
  const entries = (payload as { object?: string; entry?: unknown[] })?.entry;
  if ((payload as { object?: string })?.object !== "whatsapp_business_account" || !Array.isArray(entries)) return events;
  for (const entry of entries as Array<{ changes?: Array<{ field?: string; value?: Record<string, unknown> }> }>) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      if (change.field === "messages") {
        const accountId = (value.metadata as { phone_number_id?: string } | undefined)?.phone_number_id;
        const profiles = (value.contacts as Array<{ wa_id: string; profile?: { name?: string } }> | undefined) ?? [];
        for (const message of (value.messages as MetaMessage[] | undefined) ?? []) {
          const media = message.image ?? message.video ?? message.audio ?? message.document ?? message.sticker;
          const body = message.text?.body ?? message.button?.text ?? message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title
            ?? media?.caption ?? (media ? "" : `[${message.type} message]`);
          events.push({
            kind: "inbound", eventId: message.id, channelType: "whatsapp", from: `+${message.from}`, body, providerMessageId: message.id,
            at: Number(message.timestamp) * 1000, accountId, profileName: profiles.find(contact => contact.wa_id === message.from)?.profile?.name,
            ...(media ? { media: { providerMediaId: media.id, mimeType: media.mime_type, fileName: message.document?.filename } } : {}),
            ...(message.referral ? { referral: { sourceType: message.referral.source_type, sourceId: message.referral.source_id, headline: message.referral.headline } } : {}),
          });
        }
        for (const status of (value.statuses as MetaStatus[] | undefined) ?? []) {
          if (!["sent", "delivered", "read", "failed"].includes(status.status)) continue;
          const error = status.errors?.[0];
          events.push({
            kind: "status", eventId: `${status.id}:${status.status}`, providerMessageId: status.id, status: status.status as "sent" | "delivered" | "read" | "failed",
            at: Number(status.timestamp) * 1000,
            ...(status.status === "failed" ? { failureReason: mapMetaError(error?.code).reason, detail: error?.title ?? error?.message } : {}),
          });
        }
      } else if (change.field === "message_template_status_update") {
        const event = String(value.event ?? "");
        if (event !== "APPROVED" && event !== "REJECTED") continue;
        events.push({
          kind: "template_status", eventId: `${value.message_template_id}:${event}`, providerTemplateId: String(value.message_template_id),
          status: event === "APPROVED" ? "approved" : "rejected", reason: typeof value.reason === "string" && value.reason !== "NONE" ? value.reason : undefined,
        });
      }
    }
  }
  return events;
}

export const metaCloudAdapter: ProviderAdapter = {
  async send(input): Promise<SendResult> {
    const secrets = secretsOf(input.secrets);
    if (!secrets || !input.channel.phoneNumberId) {
      return { ok: false, retryable: false, reason: "channel_disconnected", detail: "WhatsApp credentials are missing for this channel." };
    }
    const result = await graphPost(`${input.channel.phoneNumberId}/messages`, secrets.accessToken, buildMessagePayload(input));
    if ("connectionFailed" in result) return { ok: false, retryable: result.connectionFailed, reason: "provider_error", detail: result.message };
    const id = (result.json?.messages as Array<{ id?: string }> | undefined)?.[0]?.id;
    if (result.status >= 200 && result.status < 300 && id) return { ok: true, providerMessageId: id };
    const error = result.json?.error as { code?: number; message?: string } | undefined;
    const mapped = mapMetaError(error?.code, result.status);
    return { ok: false, ...mapped, detail: `${result.status}${error?.code ? ` (${error.code})` : ""}: ${error?.message ?? "WhatsApp rejected the message."}`.slice(0, 500) };
  },

  async submitTemplate(input): Promise<SubmitTemplateResult> {
    const secrets = secretsOf(input.secrets);
    if (!secrets || !input.channel.wabaId) throw new Error("WhatsApp credentials are missing for this channel.");
    const result = await graphPost(`${input.channel.wabaId}/message_templates`, secrets.accessToken, buildTemplatePayload(input.template));
    if ("connectionFailed" in result) throw new Error(result.message);
    const id = result.json?.id;
    if (result.status < 200 || result.status >= 300 || typeof id !== "string") {
      const error = result.json?.error as { message?: string } | undefined;
      throw new Error(error?.message ?? `WhatsApp rejected the template (${result.status}).`);
    }
    const status = String(result.json?.status ?? "PENDING");
    return { providerTemplateId: id, status: status === "APPROVED" ? "approved" : status === "REJECTED" ? "rejected" : "submitted" };
  },

  async parseWebhook({ headers, rawBody }) {
    const signature = headers["x-hub-signature-256"] ?? headers["X-Hub-Signature-256"];
    if (!(await verifyMetaSignature(rawBody, signature, process.env.META_APP_SECRET))) return { verified: false, events: [] };
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return { verified: true, events: [] };
    }
    return { verified: true, events: parseMetaEvents(payload) };
  },
};
