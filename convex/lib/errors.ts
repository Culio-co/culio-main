import { ConvexError, type Value } from "convex/values";

// Spec §5.9. Existing code that throws string ConvexErrors is left alone.
export const ERROR_CODES = [
  "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "VALIDATION", "CONFLICT", "PLAN_LIMIT",
  "CHANNEL_NOT_READY", "SEND_BLOCKED", "INSUFFICIENT_CREDITS", "RATE_LIMITED",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Payload of every dashboard ConvexError. `message` is plain language, shown to users as-is. */
export type ErrorData = { code: ErrorCode; message: string; [key: string]: Value | undefined };
export type ErrorDetails = Record<string, Value | undefined>;

/** Builds the error without throwing (useful for `expect(...).rejects`). */
export function appError(code: ErrorCode, message: string, details?: ErrorDetails): ConvexError<ErrorData> {
  const data: Record<string, Value> = {};
  for (const [key, value] of Object.entries(details ?? {})) {
    if (value !== undefined) data[key] = value;
  }
  return new ConvexError({ ...data, code, message } as ErrorData & Record<string, Value>);
}

/** `throw new ConvexError({ code, message, ...details })`. Details cannot override `code` or `message`. */
export function fail(code: ErrorCode, message: string, details?: ErrorDetails): never {
  throw appError(code, message, details);
}

/** True for a ConvexError thrown by `fail` (optionally with the given code). */
export function isAppError(error: unknown, code?: ErrorCode): error is ConvexError<ErrorData> {
  if (!(error instanceof ConvexError)) return false;
  const data = error.data as unknown;
  if (typeof data !== "object" || data === null) return false;
  const found = (data as { code?: unknown }).code;
  return typeof found === "string" && (ERROR_CODES as readonly string[]).includes(found) && (code === undefined || found === code);
}
