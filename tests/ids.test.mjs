import test from "node:test";
import assert from "node:assert/strict";
import { apiKey, base64UrlEncode, captureCode, CODE_ALPHABET, findRefToken, randomCode, randomToken, refToken, webhookSecret } from "../convex/lib/ids.ts";

test("tokens are URL-safe and unique", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => randomToken()));
    assert.equal(tokens.size, 200);
    for (const token of tokens) assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.match(randomToken(16), /^[A-Za-z0-9_-]{22}$/);
    assert.equal(base64UrlEncode(new Uint8Array([251, 255])), "-_8");
});

test("codes use only the requested alphabet and length", () => {
    for (let index = 0; index < 200; index++) {
        const code = captureCode();
        assert.equal(code.length, 8);
        for (const char of code) assert.ok(CODE_ALPHABET.includes(char), char);
    }
    assert.match(randomCode(20, "ab"), /^[ab]{20}$/);
    assert.throws(() => randomCode(4, "a"));
});

test("ref tokens round-trip through message text", () => {
    const token = refToken();
    assert.match(token, /^REF-[A-HJ-NP-Z2-9]{5}$/);
    assert.equal(findRefToken(`Hi! I'd like to book a cut ${token}`), token);
    assert.equal(findRefToken(`hello ${token.toLowerCase()} thanks`), token);
    assert.equal(findRefToken("no marker here"), null);
    assert.equal(findRefToken("REF-ABC"), null);
});

test("api keys expose a prefix but keep the secret long", () => {
    const { key, prefix } = apiKey();
    assert.match(key, /^ck_live_[A-Za-z0-9_-]{43}$/);
    assert.equal(prefix, key.slice(0, 16));
    assert.match(webhookSecret(), /^whsec_[A-Za-z0-9_-]{43}$/);
});
