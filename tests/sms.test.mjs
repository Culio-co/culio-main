import test from "node:test";
import assert from "node:assert/strict";
import { isGsm7, smsRemaining, smsSegments } from "../convex/lib/sms.ts";

test("GSM-7 single and multipart boundaries", () => {
    assert.deepEqual(smsSegments(""), { encoding: "GSM-7", length: 0, segments: 0 });
    assert.deepEqual(smsSegments("a".repeat(160)), { encoding: "GSM-7", length: 160, segments: 1 });
    assert.deepEqual(smsSegments("a".repeat(161)), { encoding: "GSM-7", length: 161, segments: 2 });
    assert.deepEqual(smsSegments("a".repeat(306)), { encoding: "GSM-7", length: 306, segments: 2 });
    assert.deepEqual(smsSegments("a".repeat(307)), { encoding: "GSM-7", length: 307, segments: 3 });
    assert.equal(smsSegments("Hello Ama, your appointment is tomorrow at 10:00. Reply STOP to opt out.").segments, 1);
});

test("extension characters count twice and are never split", () => {
    assert.deepEqual(smsSegments("€".repeat(80)), { encoding: "GSM-7", length: 160, segments: 1 });
    assert.deepEqual(smsSegments("a" + "€".repeat(80)), { encoding: "GSM-7", length: 161, segments: 2 });
    // 152 septets then an escape pair: the pair moves to the second segment.
    assert.equal(smsSegments("a".repeat(152) + "{" + "a".repeat(10)).segments, 2);
    assert.equal(smsSegments("a".repeat(152) + "{" + "a".repeat(152)).segments, 3);
    assert.equal(isGsm7("Price: GH₵50"), false);
    assert.equal(isGsm7("Café £5 [today] {only} ~ü"), true);
});

test("UCS-2 counts UTF-16 units and keeps emoji whole", () => {
    assert.deepEqual(smsSegments("Hi 👋"), { encoding: "UCS-2", length: 5, segments: 1 });
    assert.deepEqual(smsSegments("ā".repeat(70)), { encoding: "UCS-2", length: 70, segments: 1 });
    assert.deepEqual(smsSegments("ā".repeat(71)), { encoding: "UCS-2", length: 71, segments: 2 });
    assert.deepEqual(smsSegments("ā".repeat(134)), { encoding: "UCS-2", length: 134, segments: 2 });
    assert.equal(smsSegments("ā".repeat(66) + "😀" + "ā".repeat(10)).segments, 2);
    assert.equal(smsSegments("ā".repeat(66) + "😀".repeat(34)).segments, 3);
});

test("remaining characters before the next segment", () => {
    assert.equal(smsRemaining(""), 160);
    assert.equal(smsRemaining("a".repeat(150)), 10);
    assert.equal(smsRemaining("a".repeat(161)), 145);
    assert.equal(smsRemaining("ā"), 69);
});
