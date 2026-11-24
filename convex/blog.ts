import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, type QueryCtx, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { authComponent } from "./auth";
import { isApprovedAdmin } from "../src/lib/admin-access";
import { blogError, blogFields, bodyImages, countArticleWords, emptyBody, slugify, validateFields, type AdminPost, type BlogFields, type BlogSummary, type BlogListItem, type PublicPost } from "./lib/blog";

async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!isApprovedAdmin(user ?? null, process.env.CULIO_ADMIN_EMAILS)) blogError("Admin access is required.", "FORBIDDEN");
  return user!;
}
async function findPost(ctx: QueryCtx | MutationCtx, id: string) {
  const normalized = ctx.db.normalizeId("blogPosts", id);
  const post = normalized ? await ctx.db.get(normalized) : null;
  if (!post) blogError("This post no longer exists.", "NOT_FOUND");
  return post;
}
function checkVersion(post: Doc<"blogPosts">, version: number) {
  if (post.version !== version) blogError("Another editor changed this post. Copy your edits before reloading the latest version.", "CONFLICT");
}
function summary(post: Doc<"blogPosts">): BlogSummary {
  return { id: post._id, title: post.draft.title, slug: post.slug, category: post.draft.category, author: post.draft.author,
    published: post.published, unpublishedChanges: post.published && post.version !== post.publishedVersion,
    version: post.version, updatedAt: post.updatedAt, firstPublishedAt: post.firstPublishedAt ?? null };
}
async function coverUrl(ctx: QueryCtx | MutationCtx, id: string | null | undefined) {
  const normalized = id ? ctx.db.system.normalizeId("_storage", id) : null;
  return normalized ? await ctx.storage.getUrl(normalized) : null;
}
function googleByline(user: { name: string; image?: string | null }) {
  const image = user.image ? URL.parse(user.image) : null;
  return {
    author: user.name.trim().slice(0, 120) || "Culio",
    authorProfileImage: image?.protocol === "https:" && image.hostname.endsWith(".googleusercontent.com") ? image.href : null,
  };
}

async function authorPhoto(ctx: QueryCtx, fields: BlogFields) {
  return fields.authorProfileImage ?? await coverUrl(ctx, fields.authorImageId);
}

async function checkAssets(ctx: QueryCtx | MutationCtx, fields: BlogFields) {
  for (const imageId of [fields.coverId, fields.authorImageId]) {
    if (!imageId) continue;
    const id = ctx.db.system.normalizeId("_storage", imageId);
    if (!id || !await ctx.db.query("blogAssets").withIndex("by_storage", q => q.eq("storageId", id)).unique() || !await ctx.storage.getUrl(id)) blogError("Upload a valid blog image.");
  }
  for (const url of new Set(bodyImages(fields.body))) {
    const asset = await ctx.db.query("blogAssets").withIndex("by_url", q => q.eq("url", url)).unique();
    if (!asset || !await ctx.storage.getUrl(asset.storageId)) blogError("Upload images through the editor before using them in a post.");
  }
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator, status: v.union(v.literal("all"), v.literal("draft"), v.literal("published")) },
  handler: async (ctx, args): Promise<{ page: BlogListItem[]; isDone: boolean; continueCursor: string }> => {
    await requireAdmin(ctx);
    const cursor = args.status === "all" ? ctx.db.query("blogPosts").withIndex("by_updated")
      : ctx.db.query("blogPosts").withIndex("by_published", q => q.eq("published", args.status === "published"));
    const result = await cursor.order("desc").paginate({ cursor: args.paginationOpts.cursor, numItems: Math.min(20, Math.max(1, args.paginationOpts.numItems)) });
    const page = await Promise.all(result.page.map(async post => {
      const published = post.published ? post.publishedSnapshot : undefined;
      return {
        ...summary(post),
        thumbnailUrl: await coverUrl(ctx, (published ?? post.draft).coverId),
        publishedDetails: published ? { author: published.author, wordCount: countArticleWords(published.body) } : null,
      };
    }));
    return { page, isDone: result.isDone, continueCursor: result.continueCursor };
  },
});
export const get = query({
  args: { id: v.string() },
  handler: async (ctx, { id }): Promise<AdminPost> => {
    await requireAdmin(ctx); const post = await findPost(ctx, id);
    return { ...summary(post), draft: post.draft, authorImageUrl: await authorPhoto(ctx, post.draft), coverUrl: await coverUrl(ctx, post.draft.coverId) };
  },
});
export const countPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }): Promise<{ total: number; published: number; isDone: boolean; continueCursor: string }> => {
    await requireAdmin(ctx);
    const result = await ctx.db.query("blogPosts").paginate({ cursor: paginationOpts.cursor, numItems: 20 });
    return { total: result.page.length, published: result.page.filter(post => post.published).length, isDone: result.isDone, continueCursor: result.continueCursor };
  },
});
export const reserveExcerpt = mutation({
  args: {},
  handler: async ctx => {
    const user = await requireAdmin(ctx); const now = Date.now();
    const usage = await ctx.db.query("blogAiUsage").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    const requests = (usage?.requests ?? []).filter(time => time > now - 86400000);
    if (requests.length >= 30 || requests.filter(time => time > now - 60000).length >= 3) blogError("You’ve reached the generation limit. Please try again later.", "RATE_LIMITED");
    requests.push(now);
    if (usage) await ctx.db.patch(usage._id, { requests });
    else await ctx.db.insert("blogAiUsage", { userId: user._id, requests });
    return { allowed: true };
  },
});
export const reserveCoverGeneration = mutation({
  args: {},
  handler: async ctx => {
    const user = await requireAdmin(ctx);
    const now = Date.now();
    const usage = await ctx.db.query("blogAiUsage").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    const coverRequests = (usage?.coverRequests ?? []).filter(time => time > now - 86400000);
    if (coverRequests.length >= 10 || coverRequests.some(time => time > now - 60000)) {
      blogError("You can generate one set per minute and up to 10 sets per day.", "RATE_LIMITED");
    }
    coverRequests.push(now);
    if (usage) await ctx.db.patch(usage._id, { coverRequests });
    else await ctx.db.insert("blogAiUsage", { userId: user._id, requests: [], coverRequests });
  },
});
export const create = mutation({
  args: { title: v.optional(v.string()) },
  handler: async (ctx, { title }): Promise<{ id: string }> => {
    const user = await requireAdmin(ctx); const now = Date.now();
    const draft: BlogFields = { title: (title ?? "").slice(0, 180), slug: "", excerpt: "", ...googleByline(user), category: "", body: emptyBody, coverId: null, coverAlt: "", seoTitle: "", seoDescription: "" };
    const id = await ctx.db.insert("blogPosts", { slug: "", draft, published: false, version: 1, createdAt: now, updatedAt: now, createdBy: user._id, updatedBy: user._id });
    const slug = `draft-${slugify(id)}`;
    await ctx.db.patch(id, { slug, draft: { ...draft, slug } });
    return { id };
  },
});
export const importDraft = mutation({
  args: { legacyId: v.string(), title: v.string(), body: v.string() },
  handler: async (ctx, args): Promise<{ id: string }> => {
    const user = await requireAdmin(ctx);
    if (!args.legacyId || args.legacyId.length > 100 || args.title.length > 180 || args.body.length > 100000) blogError("This browser draft is too large to import.");
    const legacyKey = `${user._id}:${args.legacyId}`;
    const existing = await ctx.db.query("blogPosts").withIndex("by_legacy", q => q.eq("legacyKey", legacyKey)).unique();
    if (existing) return { id: existing._id };
    const now = Date.now();
    const draft: BlogFields = { title: args.title, slug: "imported-draft", excerpt: "", ...googleByline(user), category: "", body: { type: "doc", content: args.body.split(/\n\n+/).map(text => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) })) }, coverId: null, coverAlt: "", seoTitle: "", seoDescription: "" };
    const normalized = validateFields(draft);
    const id = await ctx.db.insert("blogPosts", { slug: "", draft: normalized, published: false, version: 1, createdAt: now, updatedAt: now, createdBy: user._id, updatedBy: user._id, legacyKey });
    const slug = `draft-${slugify(id)}`;
    await ctx.db.patch(id, { slug, draft: { ...normalized, slug } });
    return { id };
  },
});
export const save = mutation({
  args: { id: v.string(), expectedVersion: v.number(), fields: blogFields },
  handler: async (ctx, { id, expectedVersion, fields }): Promise<{ version: number; updatedAt: number }> => {
    const user = await requireAdmin(ctx); const post = await findPost(ctx, id); checkVersion(post, expectedVersion);
    const draft = validateFields({
      ...fields,
      author: post.draft.author,
      authorImageId: post.draft.authorImageId ?? null,
      authorProfileImage: post.draft.authorProfileImage ?? null,
    });
    if (post.firstPublishedAt !== undefined && draft.slug !== post.slug) blogError("The URL is locked after the first publication to preserve existing links.");
    const duplicate = await ctx.db.query("blogPosts").withIndex("by_slug", q => q.eq("slug", draft.slug)).unique();
    if (duplicate && duplicate._id !== post._id) blogError("Another post already uses this URL.");
    await checkAssets(ctx, draft);
    const version = post.version + 1; const updatedAt = Date.now();
    await ctx.db.patch(post._id, { slug: draft.slug, draft, version, updatedAt, updatedBy: user._id });
    return { version, updatedAt };
  },
});
export const publish = mutation({
  args: { id: v.string(), expectedVersion: v.number() },
  handler: async (ctx, args): Promise<{ published: true; version: number }> => {
    const user = await requireAdmin(ctx); const post = await findPost(ctx, args.id); checkVersion(post, args.expectedVersion);
    const snapshot = validateFields(post.draft, true); await checkAssets(ctx, snapshot); const now = Date.now();
    const version = post.version + 1;
    await ctx.db.patch(post._id, { published: true, publishedSnapshot: snapshot, version, publishedVersion: version, firstPublishedAt: post.firstPublishedAt ?? now, publishedAt: now, updatedAt: now, updatedBy: user._id });
    return { published: true, version };
  },
});
export const unpublish = mutation({
  args: { id: v.string(), expectedVersion: v.number() },
  handler: async (ctx, args): Promise<{ published: false; version: number }> => {
    await requireAdmin(ctx); const post = await findPost(ctx, args.id); checkVersion(post, args.expectedVersion);
    const version = post.version + 1;
    await ctx.db.patch(post._id, { published: false, version, updatedAt: Date.now() }); return { published: false, version };
  },
});
export const remove = mutation({
  args: { id: v.string(), expectedVersion: v.number() },
  handler: async (ctx, args): Promise<{ deleted: true }> => {
    await requireAdmin(ctx); const post = await findPost(ctx, args.id); checkVersion(post, args.expectedVersion);
    if (post.published) blogError("Unpublish this post before deleting it.", "DELETE_BLOCKED");
    await ctx.db.delete(post._id); return { deleted: true };
  },
});
export const uploadUrl = mutation({ args: {}, handler: async ctx => { await requireAdmin(ctx); return ctx.storage.generateUploadUrl(); } });
export const registerImage = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{ storageId: string; url: string }> => {
    const user = await requireAdmin(ctx); const metadata = await ctx.db.system.get(storageId);
    if (!metadata || metadata.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(metadata.contentType ?? "")) blogError("Use a JPEG, PNG, WebP, or GIF image under 5 MB.");
    const url = await ctx.storage.getUrl(storageId); if (!url) blogError("The image upload could not be found.");
    const existing = await ctx.db.query("blogAssets").withIndex("by_storage", q => q.eq("storageId", storageId)).unique();
    if (!existing) await ctx.db.insert("blogAssets", { storageId, url, uploadedBy: user._id, createdAt: Date.now() });
    return { storageId, url };
  },
});
export const publishedList = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }): Promise<{ page: Omit<PublicPost, "body">[]; isDone: boolean; continueCursor: string }> => {
    const result = await ctx.db.query("blogPosts").withIndex("by_published", q => q.eq("published", true)).order("desc").paginate({ cursor: paginationOpts.cursor, numItems: Math.min(20, Math.max(1, paginationOpts.numItems)) });
    const page = await Promise.all(result.page.map(async post => {
      const snapshot = post.publishedSnapshot!;
      const { body: _body, ...fields } = snapshot;
      void _body;
      return { ...fields, authorImageUrl: await authorPhoto(ctx, snapshot), coverUrl: await coverUrl(ctx, snapshot.coverId), publishedAt: post.firstPublishedAt!, updatedAt: post.publishedAt! };
    }));
    return { page, isDone: result.isDone, continueCursor: result.continueCursor };
  },
});
export const publishedPost = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<PublicPost | null> => {
    const post = await ctx.db.query("blogPosts").withIndex("by_slug", q => q.eq("slug", slug)).unique();
    if (!post?.published || !post.publishedSnapshot) return null;
    return { ...post.publishedSnapshot, authorImageUrl: await authorPhoto(ctx, post.publishedSnapshot), coverUrl: await coverUrl(ctx, post.publishedSnapshot.coverId), publishedAt: post.firstPublishedAt!, updatedAt: post.publishedAt! };
  },
});
export const publishedUrls = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db.query("blogPosts").withIndex("by_published", q => q.eq("published", true)).paginate({ cursor: paginationOpts.cursor, numItems: 20 });
    return { page: result.page.map(post => ({ slug: post.slug, updatedAt: post.publishedAt! })), isDone: result.isDone, continueCursor: result.continueCursor };
  },
});
