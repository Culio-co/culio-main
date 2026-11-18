import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { fetchAuthMutation } from "@/lib/auth-server";
import { adminApiError } from "@/lib/admin-api";
import { api } from "../../../../../../convex/_generated/api";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Reject cross-origin requests before any authenticated mutation.
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const session = await getAdminSession();
    if (!session.allowed) return NextResponse.json({ error: "Admin access is required.", code: "FORBIDDEN" }, { status: session.signedIn ? 403 : 401 });
    const { id } = await params;
    if (Number(request.headers.get("content-length") ?? 0) > 4096) return NextResponse.json({ error: "Invalid confirmation." }, { status: 400 });
    const text = await request.text();
    if (text.length > 4096) return NextResponse.json({ error: "Invalid confirmation." }, { status: 400 });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Invalid confirmation." }, { status: 400 }); }
    if (!id || id.length > 200 || !body || typeof body !== "object" || !("confirmationEmail" in body) || typeof body.confirmationEmail !== "string" || body.confirmationEmail.length > 320) {
      return NextResponse.json({ error: "Enter the customer's email to confirm deletion." }, { status: 400 });
    }
    const result = await fetchAuthMutation(api.adminCustomers.deleteCustomer, { userId: id, confirmationEmail: body.confirmationEmail });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return adminApiError(error); }
}
