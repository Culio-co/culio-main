// Server-render smoke tests for the A1.4 messaging components (no DOM needed).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ChannelPicker, DeliveryState, MessageBubble, PhonePreview, type BubbleMessage } from "../src/components/dashboard/messaging";

const at = Date.parse("2026-11-25T10:05:00Z");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const bubble = (message: Partial<BubbleMessage>, extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(MessageBubble, {
  message: { direction: "outbound", kind: "text", body: "Hello", status: "sent", channelType: "whatsapp", createdAt: at, ...message }, timeZone: "UTC", ...extra,
}));

describe("messaging components", () => {
  test("DeliveryState labels every outgoing state and hides for inbound", () => {
    expect(text(renderToStaticMarkup(createElement(DeliveryState, { status: "read" })))).toBe("Read");
    expect(text(renderToStaticMarkup(createElement(DeliveryState, { status: "failed", failureReason: "window_closed", showLabel: true }))))
      .toBe("Failed: 24-hour reply window closed");
    expect(renderToStaticMarkup(createElement(DeliveryState, { status: "received" }))).toBe("");
  });

  test("MessageBubble renders text safely, shows demo, source and Retry only for fixable failures", () => {
    const html = bubble({ body: "<script>alert(1)</script>" }, { demo: true, sourceLabel: "Rainy Day Promo" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(text(html)).toContain("Rainy Day Promo");
    expect(text(html)).toContain("Demo");
    expect(text(bubble({ status: "failed", failureReason: "provider_error" }, { onRetry: () => {} }))).toContain("Not delivered: Provider error Retry");
    expect(text(bubble({ status: "failed", failureReason: "opted_out" }, { onRetry: () => {} }))).not.toContain("Retry");
    expect(text(bubble({ direction: "internal", kind: "note", body: "VIP", status: "note" }, { authorName: "Esi" }))).toContain("Esi · internal note");
    expect(text(bubble({ kind: "system", body: "Assigned to Esi" }))).toMatch(/^Assigned to Esi · 10:05/); // time follows the viewer's locale
  });

  test("PhonePreview renders variables with sample values and counts SMS segments", () => {
    const sms = text(renderToStaticMarkup(createElement(PhonePreview, { channel: "sms", body: "Hi {{first_name}} " + "x".repeat(160), senderName: "CULIO" })));
    expect(sms).toContain("Hi Ama");
    expect(sms).toContain("2 segments");
    expect(sms).toContain("GSM-7");
    const wa = text(renderToStaticMarkup(createElement(PhonePreview, {
      channel: "whatsapp", body: "Hello {{first_name}}", vars: { first_name: "Kofi" }, senderName: "Glow", templateStatus: "Approved",
      buttons: [{ type: "quick_reply", text: "Book now" }],
    })));
    expect(wa).toContain("Hello Kofi");
    expect(wa).toContain("Book now");
    expect(wa).toContain("10 / 1024 characters");
    expect(wa).toContain("Approved");
  });

  test("ChannelPicker explains unavailable channels instead of hiding them", () => {
    const html = renderToStaticMarkup(createElement(ChannelPicker, {
      value: "whatsapp", onChange: () => {}, options: [{ type: "whatsapp", connected: true, demo: true }, { type: "sms", connected: false }],
    }));
    expect(text(html)).toContain("SMS: SMS isn't connected");
    expect(html).toContain('aria-label="SMS (unavailable: SMS isn&#x27;t connected)"');
  });
});
