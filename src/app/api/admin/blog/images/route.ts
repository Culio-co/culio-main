import type { NextRequest } from "next/server";
import { fetchAuthMutation } from "@/lib/auth-server";
import { adminRoute, blogRequestJson } from "@/lib/admin-route";
import { api } from "../../../../../../convex/_generated/api";

export async function POST(request: NextRequest) {
  return adminRoute(request, true, async () => {
    const body = await blogRequestJson(request);
    if (body?.storageId) return fetchAuthMutation(api.blog.registerImage, { storageId: body.storageId });
    return { uploadUrl: await fetchAuthMutation(api.blog.uploadUrl, {}) };
  });
}
