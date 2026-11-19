import { NextResponse } from "next/server";
import { ConvexError } from "convex/values";

export function adminApiError(error: unknown) {
  if (error instanceof ConvexError && error.data && typeof error.data === "object" && "code" in error.data && "message" in error.data) {
    const code = String(error.data.code);
    const message = String(error.data.message);
    return NextResponse.json({ error: message, code }, { status: code === "FORBIDDEN" ? 403 : code === "NOT_FOUND" ? 404 : code === "RATE_LIMITED" ? 429 : code === "AI_UNAVAILABLE" ? 503 : ["DELETE_BLOCKED", "CONFLICT"].includes(code) ? 409 : 400, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "Couldn't reach the database. Please try again.", code: "UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
