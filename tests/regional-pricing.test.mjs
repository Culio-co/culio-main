import test from "node:test";
import assert from "node:assert/strict";
import { businessPhone, regionalPricing } from "../convex/lib/regionalPricing.ts";

test("Ghana country and Ghana local/international numbers select cedi pricing", () => {
    for (const phone of ["024 123 4567", "+233 24 123 4567", "00233 24 123 4567", "233 24 123 4567"]) {
        const price = regionalPricing("GH", phone);
        assert.equal(price.region, "ghana");
        assert.equal(price.currency, "GHS");
        assert.equal(price.monthlyPrice, 299);
        assert.equal(price.annualMonthlyPrice, 239);
        assert.equal(price.annualTotal, 2868);
        assert.equal(price.issue, null);
        assert.equal(businessPhone(phone, "GH").number, "+233241234567");
    }
});

test("non-Ghana country and number retain the global catalog", () => {
    const price = regionalPricing("US", "+1 202 555 0123");
    assert.equal(price.region, "global");
    assert.equal(price.currency, "USD");
    assert.equal(price.monthlyPrice, 49);
    assert.equal(price.annualTotal, 468);
});

test("contradictory country and phone cannot select either regional checkout", () => {
    for (const [country, phone] of [["GH", "+1 202 555 0123"], ["US", "+233 24 123 4567"]]) {
        const price = regionalPricing(country, phone);
        assert.equal(price.region, "unconfirmed");
        assert.match(price.issue, /different pricing regions/);
    }
});

test("missing or invalid inputs require details rather than guessing eligibility", () => {
    for (const [country, phone] of [[undefined, undefined], ["GH", "123"], ["GH", ""], ["XX", "+233241234567"], ["GH", "0241234567 ext 4"]]) {
        assert.equal(regionalPricing(country, phone).region, "unconfirmed");
        assert.ok(regionalPricing(country, phone).issue);
    }
});
