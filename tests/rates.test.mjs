import test from "node:test";
import assert from "node:assert/strict";
import { RATE_CURRENCY, smsCredits, smsCreditsPerSegment, whatsappCostMinor, whatsappRateMicros } from "../convex/lib/rates.ts";

test("WhatsApp rates by country and category with a default", () => {
    assert.equal(RATE_CURRENCY, "USD");
    assert.equal(whatsappRateMicros("GH", "marketing"), 22_500);
    assert.equal(whatsappRateMicros("gh", "utility"), 4_000);
    assert.equal(whatsappRateMicros("ZZ", "marketing"), 60_400);
    assert.equal(whatsappRateMicros(undefined, "utility"), 7_700);
    assert.equal(whatsappRateMicros("GH", "service"), 0);
});

test("WhatsApp totals are integer cents rounded up", () => {
    assert.equal(whatsappCostMinor("GH", "marketing", 1), 3);
    assert.equal(whatsappCostMinor("GH", "marketing", 100), 225);
    assert.equal(whatsappCostMinor("GH", "marketing", 0), 0);
    assert.equal(whatsappCostMinor("GH", "service", 1000), 0);
    assert.ok(Number.isInteger(whatsappCostMinor("NG", "utility", 7)));
});

test("SMS credits are per segment, doubled for international destinations", () => {
    assert.equal(smsCreditsPerSegment("GH", "GH"), 1);
    assert.equal(smsCreditsPerSegment("NG", "GH"), 2);
    assert.equal(smsCreditsPerSegment(undefined, "GH"), 1);
    assert.equal(smsCredits(3, "GH", "GH"), 3);
    assert.equal(smsCredits(3, "US", "GH"), 6);
    assert.equal(smsCredits(0, "GH", "GH"), 0);
});
