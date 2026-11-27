import { ProfileAvatar } from "@/components/ui/avatar";
import { urlFor } from "@/sanity/image";
import type { PostAuthor } from "@/sanity/types";
import { cn } from "@/lib/utils";

export function formatPostDate(iso: string, month: "short" | "long" = "short") {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month, year: "numeric", timeZone: "Africa/Accra" });
}

/** Author photo, name, and publish date. */
export function PostByline({ author, publishedAt, size = "sm", className }: { author: PostAuthor | null; publishedAt: string; size?: "sm" | "lg"; className?: string }) {
  const avatar = size === "lg" ? 40 : 28;
  const name = author?.name ?? "Culio";
  const photo = author?.image?.asset ? urlFor(author.image).width(avatar * 2).height(avatar * 2).fit("crop").url() : undefined;
  return <div className={cn("flex items-center", size === "lg" ? "gap-3 text-sm" : "mt-4.5 gap-2.5 text-[.8125rem]", className)}>
    <ProfileAvatar seed={name} src={photo} className={size === "lg" ? "size-10" : "size-7"} aria-hidden="true" />
    <span className="text-muted-foreground">
      {name} · <time dateTime={publishedAt}>{formatPostDate(publishedAt, size === "lg" ? "long" : "short")}</time>
    </span>
  </div>;
}
