import { createImageUrlBuilder, type SanityImageSource } from "@sanity/image-url";
import { dataset, projectId } from "./env";

const builder = createImageUrlBuilder({ projectId: projectId || "unconfigured", dataset });

/** Builds a Sanity CDN URL for an image, respecting the editor's crop and hotspot. */
export function urlFor(source: SanityImageSource) {
  return builder.image(source).auto("format").fit("max");
}
