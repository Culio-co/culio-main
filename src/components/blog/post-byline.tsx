import Image from "next/image";
import { urlFor } from "@/sanity/image";
import type { PostAuthor } from "@/sanity/types";
import { cn } from "@/lib/utils";

export function formatPostDate(iso: string, month: "short" | "long" = "short") {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month, year: "numeric", timeZone: "Africa/Accra" });
}

/** Author photo, name, and publish date. */
export function PostByline({ author, publishedAt, size = "sm", className }: { author: PostAuthor | null; publishedAt: string; size?: "sm" | "lg"; className?: string }) {
  const avatar = size === "lg" ? 40 : 28;
  return <div className={cn("flex items-center", size === "lg" ? "gap-3 text-sm" : "mt-4.5 gap-2.5 text-[.8125rem]", className)}>
    {author?.image?.asset && <Image
      className="shrink-0 rounded-full object-cover"
      src={urlFor(author.image).width(avatar * 2).height(avatar * 2).fit("crop").url()}
      alt={size === "lg" ? author.name : ""}
      width={avatar}
      height={avatar}
    />}
    <span className="text-muted-foreground">
      {author?.name ?? "Culio"} · <time dateTime={publishedAt}>{formatPostDate(publishedAt, size === "lg" ? "long" : "short")}</time>
    </span>
  </div>;
}
