import type { NextRequest } from "next/server";
import { fetchAuthQuery, fetchAuthMutation } from "@/lib/auth-server";
import { adminRoute, blogRequestJson } from "@/lib/admin-route";
import { api } from "../../../../../../convex/_generated/api";
import { ConvexError } from "convex/values";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  return adminRoute(request, false, async () => fetchAuthQuery(api.blog.get, { id: (await params).id }));
}
export async function PUT(request: NextRequest, { params }: Context) {
  return adminRoute(request, true, async () => {
    const body = await blogRequestJson(request);
    return fetchAuthMutation(api.blog.save, { id: (await params).id, expectedVersion: body?.expectedVersion, fields: body?.fields });
  });
}
export async function POST(request: NextRequest, { params }: Context) {
  return adminRoute(request, true, async () => {
    const body = await blogRequestJson(request); const args = { id: (await params).id, expectedVersion: body?.expectedVersion };
    if (body?.action === "publish") return fetchAuthMutation(api.blog.publish, args);
    if (body?.action === "unpublish") return fetchAuthMutation(api.blog.unpublish, args);
    throw new ConvexError({ code: "VALIDATION", message: "Unknown publishing action." });
  });
}
export async function DELETE(request: NextRequest, { params }: Context) {
  return adminRoute(request, true, async () => {
    const body = await blogRequestJson(request);
    return fetchAuthMutation(api.blog.remove, { id: (await params).id, expectedVersion: body?.expectedVersion });
  });
}
