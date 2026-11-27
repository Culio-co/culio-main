import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import {
    base64ToBytes, bytesToBase64, decryptSecret, encryptSecret, hashToken, hmacSha1Base64, hmacSha256Base64, hmacSha256Hex,
    messagingKey, sha256Hex, timingSafeEqual,
} from "../convex/lib/crypto.ts";

const key = bytesToBase64(new Uint8Array(32).map((_, index) => index));

test("AES-GCM round-trips with a fresh IV each time", async () => {
    const first = await encryptSecret("meta-access-token", key);
    const second = await encryptSecret("meta-access-token", key);
    assert.notEqual(first.iv, second.iv);
    assert.notEqual(first.ciphertext, second.ciphertext);
    assert.equal(base64ToBytes(first.iv).length, 12);
    assert.equal(await decryptSecret(first, key), "meta-access-token");
    assert.equal(await decryptSecret(await encryptSecret("", key), key), "");
});

test("decryption fails with the wrong key or tampered data", async () => {
    const secret = await encryptSecret("value", key);
    const other = bytesToBase64(new Uint8Array(32).fill(7));
    await assert.rejects(() => decryptSecret(secret, other));
    const bytes = base64ToBytes(secret.ciphertext);
    bytes[0] ^= 1;
    await assert.rejects(() => decryptSecret({ ...secret, ciphertext: bytesToBase64(bytes) }, key));
    await assert.rejects(() => encryptSecret("value", bytesToBase64(new Uint8Array(16))), /32 bytes/);
});

test("hashes and HMACs match Node's implementations", async () => {
    assert.equal(await sha256Hex("token"), createHash("sha256").update("token").digest("hex"));
    assert.equal(await hashToken("token"), await sha256Hex("token"));
    assert.equal(await hmacSha256Hex("secret", "body"), createHmac("sha256", "secret").update("body").digest("hex"));
    assert.equal(await hmacSha256Base64("secret", "body"), createHmac("sha256", "secret").update("body").digest("base64"));
    assert.equal(await hmacSha1Base64("secret", "body"), createHmac("sha1", "secret").update("body").digest("base64"));
});

test("base64 helpers accept URL-safe input without padding", () => {
    assert.deepEqual([...base64ToBytes("-_8")], [251, 255]);
    assert.equal(bytesToBase64(new Uint8Array([251, 255])), "+/8=");
});

test("timingSafeEqual compares whole strings", () => {
    assert.equal(timingSafeEqual("abc", "abc"), true);
    assert.equal(timingSafeEqual("abc", "abd"), false);
    assert.equal(timingSafeEqual("abc", "abcd"), false);
    assert.equal(timingSafeEqual("", ""), true);
});

test("messagingKey requires the environment variable", () => {
    const previous = process.env.MESSAGING_ENCRYPTION_KEY;
    delete process.env.MESSAGING_ENCRYPTION_KEY;
    assert.throws(() => messagingKey(), /MESSAGING_ENCRYPTION_KEY/);
    process.env.MESSAGING_ENCRYPTION_KEY = key;
    assert.equal(messagingKey(), key);
    if (previous === undefined) delete process.env.MESSAGING_ENCRYPTION_KEY;
    else process.env.MESSAGING_ENCRYPTION_KEY = previous;
});
