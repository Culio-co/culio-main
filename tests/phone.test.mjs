import test from "node:test";
import assert from "node:assert/strict";
import { isE164, maskPhone, normalizePhone } from "../convex/lib/phone.ts";

test("national numbers use the business country as default region", () => {
    assert.deepEqual(normalizePhone("024 123 4567", "GH"), { phone: "+233241234567", country: "GH" });
    assert.deepEqual(normalizePhone("(201) 555-0123", "US"), { phone: "+12015550123", country: "US" });
    assert.deepEqual(normalizePhone("07400 123456", "GB"), { phone: "+447400123456", country: "GB" });
});

test("international formats are accepted regardless of the default country", () => {
    assert.deepEqual(normalizePhone("+233 24 123 4567", "US"), { phone: "+233241234567", country: "GH" });
    assert.deepEqual(normalizePhone("00233241234567", "GH"), { phone: "+233241234567", country: "GH" });
    assert.deepEqual(normalizePhone("233241234567", "GH"), { phone: "+233241234567", country: "GH" });
    assert.deepEqual(normalizePhone("447400123456"), { phone: "+447400123456", country: "GB" });
    assert.deepEqual(normalizePhone("+12015550123"), { phone: "+12015550123", country: "US" });
});

test("invalid input is rejected instead of guessed", () => {
    for (const input of ["", "   ", "abc", "12345", "024 123", "+233 24 123 4567 ext 9", "+1+2015550123", "1+2015550123", "9".repeat(41)]) {
        assert.equal(normalizePhone(input, "GH"), null, input);
    }
    assert.equal(normalizePhone("0241234567"), null, "a national number needs a default country");
    assert.equal(normalizePhone("0241234567", "XX"), null, "unsupported countries are ignored");
});

test("isE164 accepts only valid stored numbers", () => {
    assert.equal(isE164("+233241234567"), true);
    assert.equal(isE164("233241234567"), false);
    assert.equal(isE164("+233 24 123 4567"), false);
    assert.equal(isE164("+2331"), false);
    assert.equal(isE164("+999999999999"), false);
});

test("maskPhone keeps only the last four digits", () => {
    assert.equal(maskPhone("+233241234567"), "+••••••••4567");
    assert.equal(maskPhone("123"), "•••");
});
