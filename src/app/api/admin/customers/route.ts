import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { fetchAuthQuery } from "@/lib/auth-server";
import { adminApiError } from "@/lib/admin-api";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session.allowed) return NextResponse.json({ error: "Sign in with an approved admin account.", code: "FORBIDDEN" }, { status: session.signedIn ? 403 : 401, headers: { "Cache-Control": "no-store" } });
    const cursor = request.nextUrl.searchParams.get("cursor");
    if (cursor && cursor.length > 10000) return NextResponse.json({ error: "Invalid page cursor." }, { status: 400 });
    const result = await fetchAuthQuery(api.adminCustomers.list, { paginationOpts: { cursor, numItems: 50 } });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return adminApiError(error); }
}
