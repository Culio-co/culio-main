import type { Metadata } from "next";
import { NextStudio, metadata as studioMetadata } from "next-sanity/studio";
import config from "../../../../sanity.config";
import { sanityConfigured } from "@/sanity/env";

// Sanity Studio is a single-page app: Next.js serves the shell and the Studio
// handles its own routing and sign-in (only members of the Sanity project can edit).
export const dynamic = "force-static";
export const metadata: Metadata = { ...studioMetadata, title: "Culio Blog Studio", robots: { index: false, follow: false } };
export { viewport } from "next-sanity/studio";

export default function StudioPage() {
  if (!sanityConfigured) {
    return <main className="grid min-h-dvh place-items-center px-6 select-text">
      <div className="max-w-md">
        <h1 className="text-2xl font-medium tracking-tight">Sanity isn’t connected yet</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Set <code className="font-mono">NEXT_PUBLIC_SANITY_PROJECT_ID</code> and <code className="font-mono">NEXT_PUBLIC_SANITY_DATASET</code>, then restart the server. See <code className="font-mono">docs/blog-sanity.md</code>.
        </p>
      </div>
    </main>;
  }
  // The root layout disables text selection for the marketing site; the Studio needs it.
  return <div className="select-text"><NextStudio config={config} /></div>;
}
