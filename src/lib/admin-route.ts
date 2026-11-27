import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "./admin-session";
import { adminApiError } from "./admin-api";

export async function adminRoute(request: NextRequest, write: boolean, work: () => Promise<unknown>) {
  if (write && request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const session = await getAdminSession();
    if (!session.allowed) return NextResponse.json({ error: "Sign in with an approved admin account.", code: "FORBIDDEN" }, { status: session.signedIn ? 403 : 401, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(await work(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return adminApiError(error); }
}
