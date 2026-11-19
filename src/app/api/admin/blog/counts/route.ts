import type { NextRequest } from "next/server";
import { fetchAuthQuery } from "@/lib/auth-server";
import { adminRoute } from "@/lib/admin-route";
import { api } from "../../../../../../convex/_generated/api";
export async function GET(request: NextRequest) {
  return adminRoute(request, false, async () => {
    let total = 0; let published = 0; let cursor: string | null = null;
    for (;;) {
      const result: { total: number; published: number; isDone: boolean; continueCursor: string } = await fetchAuthQuery(api.blog.countPage, { paginationOpts: { cursor, numItems: 20 } });
      total += result.total; published += result.published;
      if (result.isDone) return { total, published, drafts: total - published };
      cursor = result.continueCursor;
    }
  });
}
