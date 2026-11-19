import type { NextRequest } from "next/server";
import { fetchAuthQuery, fetchAuthMutation } from "@/lib/auth-server";
import { adminRoute, blogRequestJson } from "@/lib/admin-route";
import { api } from "../../../../../convex/_generated/api";

export async function GET(request: NextRequest) {
  return adminRoute(request, false, async () => {
    const filter = request.nextUrl.searchParams.get("status");
    const status = filter === "draft" || filter === "published" ? filter : "all";
    return fetchAuthQuery(api.blog.list, { status, paginationOpts: { cursor: request.nextUrl.searchParams.get("cursor"), numItems: 20 } });
  });
}
export async function POST(request: NextRequest) {
  return adminRoute(request, true, async () => {
    const body = await blogRequestJson(request);
    if (body?.action === "import") return fetchAuthMutation(api.blog.importDraft, { legacyId: body.legacyId, title: body.title, body: body.body });
    return fetchAuthMutation(api.blog.create, { title: typeof body?.title === "string" ? body.title : undefined });
  });
}
