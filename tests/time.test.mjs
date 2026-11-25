import test from "node:test";
import assert from "node:assert/strict";
import {
    addDays, dayKey, dayRange, diffDays, isDayKey, isValidTimeZone, isWithinSendWindow, monthKey,
    nextSendWindowStart, parseClock, startOfDay, zonedParts, zonedTimeToEpoch,
} from "../convex/lib/time.ts";

const at = Date.parse("2026-11-25T23:30:00Z");

test("day and month keys follow the business time zone", () => {
    assert.equal(dayKey(at, "Africa/Accra"), "2026-11-25");
    assert.equal(dayKey(at, "Asia/Tokyo"), "2026-11-26");
    assert.equal(dayKey(at, "America/Los_Angeles"), "2026-11-25");
    assert.equal(monthKey(Date.parse("2026-11-30T23:30:00Z"), "Asia/Tokyo"), "2026-12");
    assert.equal(zonedParts(at, "Asia/Tokyo").weekday, 4);
    assert.equal(zonedParts(Date.parse("2026-11-25T00:00:00Z"), "UTC").hour, 0);
});

test("calendar arithmetic handles month ends and leap years", () => {
    assert.equal(addDays("2026-01-31", 1), "2026-02-01");
    assert.equal(addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(addDays("2027-02-28", 1), "2027-03-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(diffDays("2026-11-01", "2026-12-01"), 30);
    assert.equal(diffDays("2026-12-01", "2026-11-01"), -30);
    assert.deepEqual(dayRange("2026-02-27", "2026-03-02"), ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
    assert.deepEqual(dayRange("2026-03-02", "2026-03-01"), []);
    assert.throws(() => dayRange("2025-01-01", "2026-12-31"));
});

test("day keys and clocks are validated", () => {
    assert.equal(isDayKey("2026-02-29"), false);
    assert.equal(isDayKey("2028-02-29"), true);
    assert.equal(isDayKey("2026-1-01"), false);
    assert.throws(() => addDays("2026-13-01", 1));
    assert.equal(parseClock("08:30"), 510);
    assert.equal(parseClock("24:00"), 1440);
    for (const value of ["8:30", "24:01", "12:60", "noon"]) assert.throws(() => parseClock(value), value);
    assert.equal(isValidTimeZone("Africa/Accra"), true);
    assert.equal(isValidTimeZone("Mars/Base"), false);
});

test("zoned wall-clock times convert across DST", () => {
    assert.equal(zonedTimeToEpoch("2026-11-25", 8 * 60, "Africa/Accra"), Date.parse("2026-11-25T08:00:00Z"));
    assert.equal(zonedTimeToEpoch("2026-07-01", 9 * 60, "Europe/London"), Date.parse("2026-07-01T08:00:00Z"));
    assert.equal(zonedTimeToEpoch("2026-12-01", 9 * 60, "Europe/London"), Date.parse("2026-12-01T09:00:00Z"));
    // US DST starts 2026-03-08: midnight is still standard time, 09:00 is daylight time.
    assert.equal(startOfDay("2026-03-08", "America/New_York"), Date.parse("2026-03-08T05:00:00Z"));
    assert.equal(zonedTimeToEpoch("2026-03-08", 9 * 60, "America/New_York"), Date.parse("2026-03-08T13:00:00Z"));
    // US DST ends 2026-11-01.
    assert.equal(zonedTimeToEpoch("2026-11-01", 9 * 60, "America/New_York"), Date.parse("2026-11-01T14:00:00Z"));
    // 02:30 does not exist on 2026-03-08 in New York; the result is still on that day.
    assert.equal(dayKey(zonedTimeToEpoch("2026-03-08", 150, "America/New_York"), "America/New_York"), "2026-03-08");
    assert.equal(startOfDay("2026-11-26", "Asia/Tokyo"), Date.parse("2026-11-25T15:00:00Z"));
});

test("send windows defer to the next start", () => {
    const window = { start: "08:00", end: "20:00" };
    const tz = "Africa/Accra";
    const inside = Date.parse("2026-11-25T12:00:00Z");
    assert.equal(isWithinSendWindow(inside, window, tz), true);
    assert.equal(nextSendWindowStart(inside, window, tz), inside);
    assert.equal(nextSendWindowStart(Date.parse("2026-11-25T06:00:00Z"), window, tz), Date.parse("2026-11-25T08:00:00Z"));
    assert.equal(nextSendWindowStart(Date.parse("2026-11-25T20:00:00Z"), window, tz), Date.parse("2026-11-26T08:00:00Z"));
    assert.equal(nextSendWindowStart(Date.parse("2026-11-30T21:00:00Z"), window, tz), Date.parse("2026-12-01T08:00:00Z"));
    assert.equal(nextSendWindowStart(Date.parse("2026-11-25T10:00:00Z"), window, "America/New_York"), Date.parse("2026-11-25T13:00:00Z"));
});

test("overnight and always-open windows", () => {
    const overnight = { start: "22:00", end: "06:00" };
    assert.equal(isWithinSendWindow(Date.parse("2026-11-25T23:00:00Z"), overnight, "UTC"), true);
    assert.equal(isWithinSendWindow(Date.parse("2026-11-25T05:59:00Z"), overnight, "UTC"), true);
    assert.equal(isWithinSendWindow(Date.parse("2026-11-25T06:00:00Z"), overnight, "UTC"), false);
    assert.equal(nextSendWindowStart(Date.parse("2026-11-25T12:00:00Z"), overnight, "UTC"), Date.parse("2026-11-25T22:00:00Z"));
    assert.equal(isWithinSendWindow(at, { start: "00:00", end: "00:00" }, "UTC"), true);
    assert.equal(isWithinSendWindow(Date.parse("2026-11-25T23:59:00Z"), { start: "08:00", end: "24:00" }, "UTC"), true);
});
