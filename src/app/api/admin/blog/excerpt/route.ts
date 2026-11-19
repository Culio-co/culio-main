import { ConvexError } from "convex/values";
import type { NextRequest } from "next/server";
import { adminRoute, blogRequestJson } from "@/lib/admin-route";
import { fetchAuthMutation } from "@/lib/auth-server";
import { blogExcerpt } from "@/mastra/agents/blog-excerpt";
import { api } from "../../../../../../convex/_generated/api";
import { bodyText, normalizeBody } from "../../../../../../convex/lib/blog";

export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(request: NextRequest) {
  return adminRoute(request, true, async () => {
    const payload = await blogRequestJson(request);
    if (typeof payload?.title !== "string" || payload.title.length > 180) throw new ConvexError({ code: "VALIDATION", message: "Add a valid article title first." });
    const text = bodyText(normalizeBody(payload?.body)).replace(/\s+/g, " ").trim();
    if (!text && !payload.title.trim()) throw new ConvexError({ code: "VALIDATION", message: "Add a title or article content before generating an excerpt." });
    if (!process.env.OPENROUTER_API_KEY?.trim()) throw new ConvexError({ code: "AI_UNAVAILABLE", message: "AI generation is temporarily unavailable. You can still write the excerpt yourself." });
    await fetchAuthMutation(api.blog.reserveExcerpt, {});
    const timeout = AbortSignal.timeout(20_000);
    try {
      const result = await blogExcerpt.generate(JSON.stringify({ source: text ? "article" : "title", title: payload.title.trim(), article: text.slice(0, 24000) }), {
        abortSignal: AbortSignal.any([request.signal, timeout]), maxSteps: 1, maxProcessorRetries: 0,
        modelSettings: { maxOutputTokens: 160, maxRetries: 0 },
        providerOptions: { openrouter: { reasoning: { effort: "low", exclude: true }, provider: { data_collection: "deny" } } },
      });
      const excerpt = result.text.trim().replace(/^"|"$/g, "").replace(/\s+/g, " ");
      if (!excerpt || excerpt.length > 200) throw new Error("Invalid excerpt length");
      return { excerpt };
    } catch {
      throw new ConvexError({ code: "AI_UNAVAILABLE", message: timeout.aborted ? "Generation took too long. Please try again." : "Couldn't generate an excerpt. Please try again or write your own." });
    }
  });
}
