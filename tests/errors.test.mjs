import test from "node:test";
import assert from "node:assert/strict";
import { ConvexError } from "convex/values";
import { appError, ERROR_CODES, fail, isAppError } from "../convex/lib/errors.ts";

test("fail throws a ConvexError with code, message and defined details", () => {
    assert.throws(() => fail("PLAN_LIMIT", "Upgrade to add more contacts.", { limit: "contacts", max: 100, plan: "trial", skipped: undefined }), error => {
        assert.ok(error instanceof ConvexError);
        assert.deepEqual(error.data, { limit: "contacts", max: 100, plan: "trial", code: "PLAN_LIMIT", message: "Upgrade to add more contacts." });
        return true;
    });
});

test("details cannot override the code or message", () => {
    const error = appError("FORBIDDEN", "You do not have access.", { code: "NOT_FOUND", message: "other" });
    assert.equal(error.data.code, "FORBIDDEN");
    assert.equal(error.data.message, "You do not have access.");
});

test("isAppError recognises only coded dashboard errors", () => {
    const error = appError("VALIDATION", "Enter a name.", { field: "name" });
    assert.equal(isAppError(error), true);
    assert.equal(isAppError(error, "VALIDATION"), true);
    assert.equal(isAppError(error, "CONFLICT"), false);
    assert.equal(isAppError(new ConvexError("Verify your email first.")), false);
    assert.equal(isAppError(new ConvexError({ code: "DELETE_BLOCKED", message: "x" })), false);
    assert.equal(isAppError(new Error("plain")), false);
    assert.equal(isAppError(null), false);
});

test("every spec §5.9 code is available", () => {
    assert.deepEqual([...ERROR_CODES].sort(), ["CHANNEL_NOT_READY", "CONFLICT", "FORBIDDEN", "INSUFFICIENT_CREDITS", "NOT_FOUND", "PLAN_LIMIT", "RATE_LIMITED", "SEND_BLOCKED", "UNAUTHENTICATED", "VALIDATION"]);
});
