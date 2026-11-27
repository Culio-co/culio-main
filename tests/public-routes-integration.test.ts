// Public routes: /l/[code] (Next), /widget.js (Next), /whatsapp/webhook (Convex HTTP).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { scanResponse, widgetScript } from "../src/lib/capture/public-responses";
import inboundText from "./fixtures/meta/inbound-text.json";
import { createUser, createWorkspace, setupConvex } from "./helpers/workspace";

const client = vi.hoisted(() => ({ mutation: vi.fn() }));
vi.mock("convex/browser", () => ({ ConvexHttpClient: class { mutation = client.mutation; } }));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") });
  client.mutation.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("/l/[code]", () => {
  const call = async (code: string) => {
    const { GET } = await import("../src/app/l/[code]/route");
    return GET(new Request(`https://culio.test/l/${code}`), { params: Promise.resolve({ code }) });
  };

  test("redirects live links with 302 and no caching", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    client.mutation.mockResolvedValue({ target: "https://wa.me/233200000000?text=Hi", demo: false, prefilledText: "Hi" });
    const response = await call("abcd2345");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://wa.me/233200000000?text=Hi");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(client.mutation.mock.calls[0][1]).toEqual({ code: "abcd2345" });
  });

  test("unknown or malformed codes are 404 without a lookup leak; failures are 502/503", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    client.mutation.mockResolvedValue(null);
    expect((await call("zzzz9999")).status).toBe(404);
    expect((await call("../etc")).status).toBe(404);
    expect((await call("ABCD")).status).toBe(404);
    expect(client.mutation).toHaveBeenCalledTimes(1);
    client.mutation.mockRejectedValue(new Error("down"));
    expect((await call("abcd2345")).status).toBe(502);
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    expect((await call("abcd2345")).status).toBe(503);
  });

  test("demo links show an escaped explanation page instead of redirecting", async () => {
    const response = scanResponse({ target: null, demo: true, prefilledText: "<script>alert(1)</script> (ref REF-ABCDE)" });
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; (ref REF-ABCDE)");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
  });
});

describe("/widget.js", () => {
  test("serves a script for valid codes and refuses others", async () => {
    const response = widgetScript("https://culio.test", "abcd2345", "Book on WhatsApp</script><script>alert(1)");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/javascript");
    const script = await response.text();
    expect(script).toContain('"href":"https://culio.test/l/abcd2345"');
    expect(script).not.toContain("</script>");
    expect(script).toContain('"text":"Book on WhatsApp\\u003c/script>\\u003cscript>alert(1"'); // escaped and cut to 40 characters
    expect(widgetScript("https://culio.test", "abcd2345", null).status).toBe(200);
    expect(widgetScript("https://culio.test", "x\"+alert(1)+\"", null).status).toBe(400);
    expect(widgetScript("https://culio.test", null, null).status).toBe(400);
    const { GET } = await import("../src/app/widget.js/route");
    const routed = await GET(new Request("https://culio.test/widget.js?code=abcd2345"));
    expect(await routed.text()).toContain("https://culio.test/l/abcd2345");
  });
});

describe("capture.redirects.scan (anonymous)", () => {
  test("anyone can resolve an active code; unknown and archived codes return null", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.com");
    const { businessId, whatsappChannelId } = await createWorkspace(t, owner);
    const link = await owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, kind: "qr", name: "Counter", openingMessage: "Hi!" });
    expect(await t.mutation(api.capture.redirects.scan, { code: link.code })).toEqual({ target: null, demo: true, prefilledText: `Hi! (ref ${link.refToken})` });
    expect(await t.mutation(api.capture.redirects.scan, { code: "unknown1" })).toBeNull();
    await owner.as.mutation(api.capture.mutations.archive, { businessId, linkId: link.linkId });
    expect(await t.mutation(api.capture.redirects.scan, { code: link.code })).toBeNull();
    expect((await owner.as.query(api.capture.queries.get, { businessId, linkId: link.linkId })).stats.scans).toBe(1);
  });
});

describe("/whatsapp/webhook", () => {
  test("subscription handshake, signature check, size limit and inbound processing", async () => {
    vi.stubEnv("META_WEBHOOK_VERIFY_TOKEN", "verify-me");
    vi.stubEnv("META_APP_SECRET", "test-app-secret");
    vi.stubEnv("SITE_URL", "https://culio.test"); // read by the Better Auth routes on the same router
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.com");
    const { businessId } = await createWorkspace(t, owner);
    await t.run(ctx => ctx.db.insert("channels", {
      businessId, type: "whatsapp", provider: "meta_cloud", status: "connected", setupStep: 7, displayName: "Glow", phoneNumberId: "109000000000001",
      capabilities: { twoWay: true, media: true, templates: true }, isDefault: false, createdAt: 0, updatedAt: 0,
    }));
    const handshake = await t.fetch("/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=8675309");
    expect(handshake.status).toBe(200);
    expect(await handshake.text()).toBe("8675309");
    expect((await t.fetch("/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1")).status).toBe(403);

    const body = JSON.stringify(inboundText);
    const post = (signature: string, payload = body) => t.fetch("/whatsapp/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": signature }, body: payload });
    expect((await post("sha256=00")).status).toBe(401);
    expect(await t.run(ctx => ctx.db.query("messages").collect())).toHaveLength(0);
    const signature = `sha256=${createHmac("sha256", "test-app-secret").update(body).digest("hex")}`;
    expect((await post(signature)).status).toBe(200);
    expect((await post(signature)).status).toBe(200); // Meta retries are idempotent
    const messages = await t.run(ctx => ctx.db.query("messages").collect());
    expect(messages.map(message => message.body)).toEqual(["Hi, do you have braids appointments on Saturday?"]);
    expect((await post(signature, "x".repeat(262_145))).status).toBe(413);
  });
});
