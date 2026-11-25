// Spec §2.4: timestamps are epoch ms; calendar days are "YYYY-MM-DD" strings in the business
// time zone, derived with Intl.DateTimeFormat("en-CA", { timeZone }).

export const SECOND = 1_000;
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string) {
  let value = formatters.get(timeZone);
  if (!value) {
    value = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", weekday: "short",
    });
    formatters.set(timeZone, value);
  }
  return value;
}

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number };

/** Wall-clock parts of `at` in `timeZone`. `weekday` is 0 (Sunday) – 6 (Saturday). */
export function zonedParts(at: number, timeZone: string): ZonedParts {
  const parts: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(new Date(at))) parts[part.type] = part.value;
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour) % 24, minute: Number(parts.minute), second: Number(parts.second),
    weekday: weekdays.indexOf(parts.weekday),
  };
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** "YYYY-MM-DD" of `at` in `timeZone`. */
export function dayKey(at: number, timeZone: string): string {
  const p = zonedParts(at, timeZone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** "YYYY-MM" of `at` in `timeZone` (usage periods). */
export function monthKey(at: number, timeZone: string): string {
  return dayKey(at, timeZone).slice(0, 7);
}

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDayKey(day: string): boolean {
  const match = dayPattern.exec(day);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
}

function parseDay(day: string) {
  if (!isDayKey(day)) throw new Error(`Invalid day key: ${day}`);
  const [year, month, date] = day.split("-").map(Number);
  return { year, month, date };
}

/** Calendar arithmetic on day keys (time-zone independent). */
export function addDays(day: string, days: number): string {
  const { year, month, date } = parseDay(day);
  const value = new Date(Date.UTC(year, month - 1, date + days));
  return `${pad(value.getUTCFullYear(), 4)}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: string, to: string): number {
  const a = parseDay(from);
  const b = parseDay(to);
  return Math.round((Date.UTC(b.year, b.month - 1, b.date) - Date.UTC(a.year, a.month - 1, a.date)) / DAY);
}

/** Inclusive list of day keys. Throws for ranges longer than `maxDays` (default 400). */
export function dayRange(from: string, to: string, maxDays = 400): string[] {
  const length = diffDays(from, to) + 1;
  if (length <= 0) return [];
  if (length > maxDays) throw new Error(`Day range is longer than ${maxDays} days.`);
  return Array.from({ length }, (_, index) => addDays(from, index));
}

/** "HH:MM" (00:00–24:00) → minutes after midnight. */
export function parseClock(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  const hours = match ? Number(match[1]) : NaN;
  const minutes = match ? Number(match[2]) : NaN;
  if (!match || minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) throw new Error(`Invalid time: ${value}`);
  return hours * 60 + minutes;
}

function offsetAt(at: number, timeZone: string) {
  const p = zonedParts(at, timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - (at - (((at % 1000) + 1000) % 1000));
}

/**
 * Epoch ms of the wall-clock time `minutes` after midnight on `day` in `timeZone`.
 * A time skipped by a DST change resolves to the same offset as just before the change.
 */
export function zonedTimeToEpoch(day: string, minutes: number, timeZone: string): number {
  const { year, month, date } = parseDay(day);
  const wall = Date.UTC(year, month - 1, date, 0, minutes);
  const at = wall - offsetAt(wall, timeZone);
  const offset = offsetAt(at, timeZone);
  if (offset === wall - at) return at;
  // The first guess used the offset on the other side of a transition; retry with the offset at the guess.
  const retry = wall - offset;
  return offsetAt(retry, timeZone) === offset ? retry : at;
}

/** Epoch ms of local midnight that starts `day` in `timeZone`. */
export function startOfDay(day: string, timeZone: string): number {
  return zonedTimeToEpoch(day, 0, timeZone);
}

function minutesOfDay(at: number, timeZone: string) {
  const p = zonedParts(at, timeZone);
  return p.hour * 60 + p.minute;
}

export type SendWindow = { start: string; end: string }; // "HH:MM" in the given time zone

/** True when `at` falls inside the daily window. A window whose end is before its start spans midnight; equal bounds mean always open. */
export function isWithinSendWindow(at: number, window: SendWindow, timeZone: string): boolean {
  const start = parseClock(window.start);
  const end = parseClock(window.end);
  if (start === end) return true;
  const now = minutesOfDay(at, timeZone);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/** `from` when it is inside the window, otherwise the next window start. */
export function nextSendWindowStart(from: number, window: SendWindow, timeZone: string): number {
  if (isWithinSendWindow(from, window, timeZone)) return from;
  const start = parseClock(window.start);
  const today = dayKey(from, timeZone);
  const candidate = zonedTimeToEpoch(today, start, timeZone);
  return candidate > from ? candidate : zonedTimeToEpoch(addDays(today, 1), start, timeZone);
}
