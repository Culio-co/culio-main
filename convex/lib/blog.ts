import { ConvexError, v } from "convex/values";

export type RichNode = { type: string; text?: string; attrs?: Record<string, string | number | null>; marks?: { type: string; attrs?: Record<string, string | null> }[]; content?: RichNode[] };
export type BlogFields = { title: string; slug: string; excerpt: string; author: string; authorProfileImage?: string | null; authorImageId?: string | null; category: string; body: RichNode; coverId: string | null; coverAlt: string; seoTitle: string; seoDescription: string };
export type BlogSummary = { id: string; title: string; slug: string; category: string; author: string; published: boolean; unpublishedChanges: boolean; version: number; updatedAt: number; firstPublishedAt: number | null };
export type BlogListItem = BlogSummary & { thumbnailUrl: string | null; publishedDetails: { author: string; wordCount: number } | null };
export type AdminPost = BlogSummary & { draft: BlogFields; authorImageUrl: string | null; coverUrl: string | null };
export type PublicPost = BlogFields & { authorImageUrl: string | null; coverUrl: string | null; publishedAt: number; updatedAt: number };

export const blogFields = v.object({ title: v.string(), slug: v.string(), excerpt: v.string(), author: v.string(), authorProfileImage: v.optional(v.union(v.string(), v.null())), authorImageId: v.optional(v.union(v.string(), v.null())), category: v.string(), body: v.any(), coverId: v.union(v.string(), v.null()), coverAlt: v.string(), seoTitle: v.string(), seoDescription: v.string() });
export const emptyBody: RichNode = { type: "doc", content: [{ type: "paragraph" }] };
export function blogError(message: string, code = "VALIDATION"): never { throw new ConvexError({ code, message }); }
export function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/, ""); }
export function safeLink(value: string, image = false) {
  if (!image && /^\/(?!\/)/.test(value) && !/[\\\u0000-\u0020]/.test(value)) return true;
  try { return (image ? ["https:", "http:"] : ["https:", "http:", "mailto:"]).includes(new URL(value).protocol); } catch { return false; }
}

export function normalizeBody(value: unknown, publishing = false): RichNode {
  if (new TextEncoder().encode(JSON.stringify(value)).length > 300_000) blogError("Post content is too large. Keep it under 300 KB.");
  let nodes = 0;
  const allowed = new Set(["doc", "paragraph", "text", "heading", "blockquote", "bulletList", "orderedList", "listItem", "codeBlock", "hardBreak", "horizontalRule", "image", "table", "tableRow", "tableHeader", "tableCell"]);
  function visit(input: unknown, depth: number): RichNode {
    if (++nodes > 5000 || depth > 20) blogError("Post content is too complex.");
    if (!input || typeof input !== "object" || !("type" in input) || typeof input.type !== "string" || !allowed.has(input.type)) blogError("Unsupported content format.");
    const raw = input as Record<string, unknown>;
    const node: RichNode = { type: input.type };
    if (node.type === "text") {
      if (typeof raw.text !== "string") blogError("Invalid post text.");
      node.text = raw.text;
    }
    const attrs = raw.attrs && typeof raw.attrs === "object" ? raw.attrs as Record<string, unknown> : {};
    if (node.type === "heading") node.attrs = { level: attrs.level === 3 ? 3 : 2 };
    if (node.type === "orderedList") node.attrs = { start: typeof attrs.start === "number" && attrs.start > 0 && attrs.start < 10000 ? Math.floor(attrs.start) : 1 };
    if (node.type === "tableHeader" || node.type === "tableCell") {
      node.attrs = {};
      for (const key of ["colspan", "rowspan"]) {
        const span = attrs[key] ?? 1;
        if (typeof span !== "number" || !Number.isInteger(span) || span < 1 || span > 1000) blogError("Invalid table cell span.");
        node.attrs[key] = span;
      }
    }
    if (node.type === "image") {
      if (typeof attrs.src !== "string" || !safeLink(attrs.src, true)) blogError("Invalid image address.");
      const alt = typeof attrs.alt === "string" ? attrs.alt.slice(0, 300) : "";
      if (publishing && !alt.trim()) blogError("Add a description to every image before publishing.");
      node.attrs = { src: attrs.src, alt, title: typeof attrs.title === "string" ? attrs.title.slice(0, 300) : null };
    }
    if (raw.marks !== undefined) {
      if (!Array.isArray(raw.marks) || raw.marks.length > 8) blogError("Invalid text formatting.");
      node.marks = raw.marks.map(mark => {
        if (!mark || typeof mark !== "object" || !["bold", "italic", "strike", "code", "underline", "link"].includes(mark.type)) blogError("Unsupported text formatting.");
        if (mark.type === "link") {
          if (typeof mark.attrs?.href !== "string" || !safeLink(mark.attrs.href)) blogError("Use a valid web address or email link.");
          return { type: "link", attrs: { href: mark.attrs.href } };
        }
        return { type: mark.type };
      });
    }
    if (raw.content !== undefined) {
      if (!Array.isArray(raw.content)) blogError("Invalid post content.");
      node.content = raw.content.map(child => visit(child, depth + 1));
    }
    return node;
  }
  const result = visit(value, 0);
  if (result.type !== "doc") blogError("Invalid post document.");
  return result;
}

export function bodyText(node: RichNode): string { return [node.text ?? "", ...(node.content ?? []).map(bodyText)].join(" ").trim(); }
export function bodyImages(node: RichNode): string[] { return [...(node.type === "image" && typeof node.attrs?.src === "string" ? [node.attrs.src] : []), ...(node.content ?? []).flatMap(bodyImages)]; }
export function validateFields(data: BlogFields, publishing = false): BlogFields {
  const limits = { title: 180, slug: 100, excerpt: 200, author: 120, category: 80, coverAlt: 300, seoTitle: 180, seoDescription: 500 };
  for (const [key, max] of Object.entries(limits)) {
    const value = data[key as keyof typeof limits];
    if (value.length > max) blogError(`${key} must be ${max} characters or fewer.`);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) blogError("Use lowercase letters, numbers, and hyphens for the post URL.");
  const body = normalizeBody(data.body, publishing);
  if (publishing) {
    if (!data.title.trim()) blogError("Add a title before publishing.");
    if (!data.author.trim()) blogError("Add an author before publishing.");
    if (!data.excerpt.trim()) blogError("Add a short excerpt before publishing.");
    if (!bodyText(body)) blogError("Write some content before publishing.");
    if (data.coverId && !data.coverAlt.trim()) blogError("Add a description for the cover image.");
  }
  return { ...data, title: data.title.trim(), slug: data.slug.trim(), excerpt: data.excerpt.trim(), author: data.author.trim(), category: data.category.trim(), coverAlt: data.coverAlt.trim(), seoTitle: data.seoTitle.trim(), seoDescription: data.seoDescription.trim(), body };
}

function articleText(node: RichNode, separator: string): string {
  if (node.type === "text") return node.text ?? "";
  const children = (node.content ?? []).map(child => articleText(child, separator)).join("");
  return ["paragraph", "heading", "codeBlock", "hardBreak", "horizontalRule", "image"].includes(node.type)
    ? separator + children + separator
    : children;
}

export function countArticleWords(body: RichNode): number {
  return articleText(body, " ").match(/[\p{L}\p{N}\p{M}]+(?:[’'-][\p{L}\p{N}\p{M}]+)*/gu)?.length ?? 0;
}

export function countArticleCharacters(body: RichNode): number {
  return Array.from(articleText(body, "")).length;
}
