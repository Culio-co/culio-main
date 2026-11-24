import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ConvexError } from "convex/values";
import type { NextRequest } from "next/server";
import { adminRoute, blogRequestJson } from "@/lib/admin-route";
import { fetchAuthMutation } from "@/lib/auth-server";
import { api } from "../../../../../../convex/_generated/api";

export const runtime = "nodejs";
export const maxDuration = 180;

type ProviderImage = { b64_json?: string; media_type?: string };
type CoverResult = { url?: string; creditRejected?: boolean };
const imageTypes = new Set(["image/webp", "image/jpeg", "image/png"]);
const compositions = [
  "Use a wide scene that shows the business in context.",
  "Use a closer view of the main object with a strong foreground and distinct cast shadows.",
  "Use a different viewpoint and arrangement, with the orange thread winding through the scene.",
];

export async function POST(request: NextRequest) {
  return adminRoute(request, true, async () => {
    const payload = await blogRequestJson(request);
    const brief = typeof payload?.brief === "string" ? payload.brief.trim() : "";
    if (!brief || brief.length > 600) {
      throw new ConvexError({ code: "VALIDATION", message: "Describe the cover in 600 characters or fewer." });
    }

    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) throw new ConvexError({ code: "AI_UNAVAILABLE", message: "Cover generation is unavailable. You can still upload an image." });

    const styleFolder = join(process.cwd(), "docs", "blog-covers");
    const [template, reference] = await Promise.all([
      readFile(join(styleFolder, "culio-cover-style-prompt.md"), "utf8"),
      readFile(join(styleFolder, "culio-cover-style-reference.webp"), "base64"),
    ]);
    const style = template.slice(template.indexOf("Create one landscape"))
      .replace("[ARTICLE TOPIC]", "the subject described below")
      .replace(" The main takeaway is [TAKEAWAY].", "");
    const prompt = [
      style,
      "Use the attached image as a style reference. Create a fresh scene based on the brief. Vary the framing, focal objects and orange thread path across the options.",
      "Follow the style rules above even if the scene brief requests a different visual treatment. Keep all lettering out of the artwork.",
      "Scene brief: " + brief,
    ].join("\n\n");

    await fetchAuthMutation(api.blog.reserveCoverGeneration, {});
    const timeout = AbortSignal.timeout(155_000);
    try {
      async function generateCover(composition: string): Promise<CoverResult> {
        const response = await fetch("https://openrouter.ai/api/v1/images", {
          method: "POST",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          signal: AbortSignal.any([request.signal, timeout]),
          body: JSON.stringify({
            model: "openai/gpt-image-2.6-flare",
            prompt: prompt + "\nComposition: " + composition,
            input_references: [{ type: "image_url", image_url: { url: "data:image/webp;base64," + reference } }],
            aspect_ratio: "16:9",
            quality: "medium",
            n: 1,
            output_format: "webp",
            output_compression: 85,
            response_format: "b64_json",
          }),
        });
        if (!response.ok) {
          console.warn("OpenRouter cover generation failed", { status: response.status });
          return { creditRejected: response.status === 402 };
        }
        const result: { data?: ProviderImage[] } = await response.json();
        const image = result.data?.[0];
        if (!image?.b64_json || !image.media_type || !imageTypes.has(image.media_type)) return {};
        return { url: "data:" + image.media_type + ";base64," + image.b64_json };
      }
      const results = await Promise.allSettled(compositions.map(generateCover));
      const hasCover = results.some(result => result.status === "fulfilled" && result.value.url);
      const images: string[] = [];
      let creditRejected = false;
      // Keep the combined payload below Vercel's response size limit.
      let remainingBytes = 4_000_000;
      for (const [index, result] of results.entries()) {
        if (result.status !== "fulfilled") continue;
        let option = result.value;
        // A concurrent request can exhaust the available balance temporarily.
        if (option.creditRejected && hasCover && !timeout.aborted && !request.signal.aborted) {
          option = await generateCover(compositions[index]).catch(() => ({}));
        }
        const { url, creditRejected: rejected } = option;
        creditRejected ||= rejected === true;
        if (!url || url.length > remainingBytes) continue;
        images.push(url);
        remainingBytes -= url.length;
      }
      if (!images.length && creditRejected) {
        throw new ConvexError({ code: "AI_UNAVAILABLE", message: "OpenRouter has insufficient credits for cover generation. Add credits or upload an image." });
      }
      if (!images.length) throw new Error("No usable images returned");
      return { images };
    } catch (failure) {
      if (failure instanceof ConvexError) throw failure;
      throw new ConvexError({
        code: "AI_UNAVAILABLE",
        message: timeout.aborted ? "Cover generation took too long. Please try again." : "Couldn't generate covers. Please try again or upload an image.",
      });
    }
  });
}
