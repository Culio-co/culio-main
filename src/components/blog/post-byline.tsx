import { ProfileAvatar } from "@/components/ui/avatar";
import { urlFor } from "@/sanity/image";
import type { PostAuthor } from "@/sanity/types";
import { cn } from "@/lib/utils";

export function formatPostDate(iso: string, month: "short" | "long" = "short") {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month, year: "numeric", timeZone: "Africa/Accra" });
}

function authorPhoto(author: PostAuthor | null, px: number) {
  return author?.image?.asset ? urlFor(author.image).width(px * 2).height(px * 2).fit("crop").url() : undefined;
}

/** Author photo and name. */
export function PostAuthorChip({ author, size = "sm", className }: { author: PostAuthor | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const px = size === "lg" ? 48 : size === "md" ? 24 : 20;
  const name = author?.name ?? "Culio";
  return <span className={cn("flex min-w-0 items-center gap-2", className)}>
    <ProfileAvatar seed={name} src={authorPhoto(author, px)} className={size === "lg" ? "size-12" : size === "md" ? "size-6" : "size-5"} aria-hidden="true" />
    <span className="truncate">{name}</span>
  </span>;
}

/** Card footer: author on the left, publish date on the right. */
export function PostMeta({ author, publishedAt, className }: { author: PostAuthor | null; publishedAt: string; className?: string }) {
  return <div className={cn("flex items-center justify-between gap-4 text-[.8125rem] text-muted-foreground", className)}>
    <PostAuthorChip author={author} />
    <time dateTime={publishedAt} className="shrink-0 tabular-nums">{formatPostDate(publishedAt)}</time>
  </div>;
}

/** Centred author and date line for the article header. */
export function PostByline({ author, publishedAt, className }: { author: PostAuthor | null; publishedAt: string; className?: string }) {
  return <div className={cn("flex items-center justify-center gap-2.5 text-sm text-muted-foreground", className)}>
    <PostAuthorChip author={author} size="md" />
    <span aria-hidden="true">·</span>
    <time dateTime={publishedAt} className="shrink-0">{formatPostDate(publishedAt, "long")}</time>
  </div>;
}
