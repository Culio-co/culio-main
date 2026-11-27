import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { SANITY_CACHE_TAG } from "@/sanity/client";

// Called by a Sanity webhook whenever a post, author, or category changes, so the
// blog updates within seconds instead of waiting for the five-minute cache.
export async function POST(request: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: "Revalidation isn't configured." }, { status: 500 });
  try {
    // `true` waits briefly so the published change is readable before revalidating.
    const { isValidSignature, body } = await parseBody<{ _type?: string }>(request, secret, true);
    if (!isValidSignature) return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    revalidateTag(SANITY_CACHE_TAG, { expire: 0 });
    return NextResponse.json({ revalidated: true, type: body?._type ?? null });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
