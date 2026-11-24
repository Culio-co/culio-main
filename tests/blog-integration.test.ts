/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import authSchema from "../convex/betterAuth/schema";
import { api, components } from "../convex/_generated/api";
import type { BlogFields } from "../convex/lib/blog";
const modules = import.meta.glob(["../convex/**/*.ts", "!../convex/betterAuth/**"]);
const authModules = import.meta.glob("../convex/betterAuth/**/*.ts");
beforeEach(() => vi.stubEnv("CULIO_ADMIN_EMAILS", "admin@example.com"));
afterEach(() => vi.unstubAllEnvs());
const paginationOpts = { cursor: null, numItems: 20 };
const fields: BlogFields = { title: "A useful story", slug: "a-useful-story", excerpt: "A short introduction.", author: "Culio team", category: "Business", coverId: null, coverAlt: "", seoTitle: "", seoDescription: "", body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Original story" }] }] } };
async function setup() {
  const t = convexTest(schema, modules); t.registerComponent("betterAuth", authSchema, authModules);
  async function user(email: string, verified = true) {
    const record = await t.mutation(components.betterAuth.adapter.create, { input: { model: "user", data: { name: "Editor", image: "https://lh3.googleusercontent.com/editor-photo", email, emailVerified: verified, createdAt: Date.now(), updatedAt: Date.now() } } });
    const session = await t.mutation(components.betterAuth.adapter.create, { input: { model: "session", data: { userId: record._id, token: email, expiresAt: Date.now() + 60000, createdAt: Date.now(), updatedAt: Date.now() } } });
    return t.withIdentity({ subject: record._id, sessionId: session._id });
  }
  const admin = await user("admin@example.com");
  const { id } = await admin.mutation(api.blog.create, {});
  return { t, admin, id, user };
}

test("drafts and mutations require an approved verified admin", async () => {
  const { t, admin, id, user } = await setup();
  const customer = await user("customer@example.com"); const unverified = await user("unverified@example.com", false);
  vi.stubEnv("CULIO_ADMIN_EMAILS", "admin@example.com,unverified@example.com");
  for (const client of [t, customer, unverified]) {
    await expect(client.query(api.blog.list, { status: "all", paginationOpts })).rejects.toThrow(/Admin access/);
    await expect(client.query(api.blog.get, { id })).rejects.toThrow(/Admin access/);
    await expect(client.query(api.blog.countPage, { paginationOpts })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.create, {})).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.save, { id, expectedVersion: 1, fields })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.publish, { id, expectedVersion: 1 })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.unpublish, { id, expectedVersion: 1 })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.remove, { id, expectedVersion: 1 })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.uploadUrl, {})).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.reserveExcerpt, {})).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.blog.reserveCoverGeneration, {})).rejects.toThrow(/Admin access/);
  }
  expect((await admin.query(api.blog.list, { status: "all", paginationOpts })).page).toHaveLength(1);
});

test("draft edits stay private until publication and republication; unpublish removes all public access", async () => {
  const { t, admin, id } = await setup();
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields });
  expect(await t.query(api.blog.publishedPost, { slug: fields.slug })).toBeNull();
  expect((await t.query(api.blog.publishedList, { paginationOpts })).page).toEqual([]);
  const published = await admin.mutation(api.blog.publish, { id, expectedVersion: saved.version });
  const first = await t.query(api.blog.publishedPost, { slug: fields.slug });
  expect(first?.title).toBe(fields.title);
  const edit = await admin.mutation(api.blog.save, { id, expectedVersion: published.version, fields: { ...fields, title: "Private edited title" } });
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.title).toBe(fields.title);
  expect((await admin.query(api.blog.get, { id })).unpublishedChanges).toBe(true);
  expect((await t.query(api.blog.publishedList, { paginationOpts })).page[0].title).toBe(fields.title);
  const republished = await admin.mutation(api.blog.publish, { id, expectedVersion: edit.version });
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.title).toBe("Private edited title");
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.publishedAt).toBe(first?.publishedAt);
  expect((await t.query(api.blog.publishedUrls, { paginationOpts })).page).toHaveLength(1);
  await expect(admin.mutation(api.blog.remove, { id, expectedVersion: republished.version })).rejects.toThrow(/Unpublish/);
  const unpublished = await admin.mutation(api.blog.unpublish, { id, expectedVersion: republished.version });
  expect(await t.query(api.blog.publishedPost, { slug: fields.slug })).toBeNull();
  expect((await t.query(api.blog.publishedList, { paginationOpts })).page).toEqual([]);
  expect((await t.query(api.blog.publishedUrls, { paginationOpts })).page).toEqual([]);
  await admin.mutation(api.blog.remove, { id, expectedVersion: unpublished.version });
  await expect(admin.query(api.blog.get, { id })).rejects.toThrow(/no longer exists/);
});

test("concurrent writes cannot overwrite newer edits and published slugs stay stable", async () => {
  const { admin, id } = await setup();
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields });
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, title: "Stale" } })).rejects.toThrow(/Another editor/);
  await expect(admin.mutation(api.blog.publish, { id, expectedVersion: 1 })).rejects.toThrow(/Another editor/);
  const second = await admin.mutation(api.blog.create, {});
  await expect(admin.mutation(api.blog.save, { id: second.id, expectedVersion: 1, fields })).rejects.toThrow(/already uses/);
  const published = await admin.mutation(api.blog.publish, { id, expectedVersion: saved.version });
  const unpublished = await admin.mutation(api.blog.unpublish, { id, expectedVersion: published.version });
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: unpublished.version, fields: { ...fields, slug: "changed" } })).rejects.toThrow(/URL is locked/);
});

test("publishing validates content and rejects unsafe links and unregistered images", async () => {
  const { admin, id } = await setup();
  await expect(admin.mutation(api.blog.publish, { id, expectedVersion: 1 })).rejects.toThrow(/title/);
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Click", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }] } } })).rejects.toThrow(/valid web address/);
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, body: { type: "doc", content: [{ type: "image", attrs: { src: "https://example.com/unregistered.jpg", alt: "Image" } }] } } })).rejects.toThrow(/Upload images/);
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, body: { type: "doc", content: [{ type: "script" }] } } })).rejects.toThrow(/Unsupported/);
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, excerpt: "" } });
  await expect(admin.mutation(api.blog.publish, { id, expectedVersion: saved.version })).rejects.toThrow(/excerpt/);
});

test("cover descriptions are enforced and draft writes cannot override the Google byline", async () => {
  const { t, admin, id } = await setup();
  const bad = await t.run(ctx => ctx.storage.store(new Blob(["not an image"], { type: "text/html" })));
  await expect(admin.mutation(api.blog.registerImage, { storageId: bad })).rejects.toThrow(/JPEG/);
  const storageId = await t.run(ctx => ctx.storage.store(new Blob([new Uint8Array([137,80,78,71])], { type: "image/png" })));
  const asset = await admin.mutation(api.blog.registerImage, { storageId });
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, coverId: asset.storageId } });
  await expect(admin.mutation(api.blog.publish, { id, expectedVersion: saved.version })).rejects.toThrow(/cover image/);
  const withAlt = await admin.mutation(api.blog.save, { id, expectedVersion: saved.version, fields: { ...fields, coverId: asset.storageId, coverAlt: "A useful illustration", authorImageId: asset.storageId } });
  const published = await admin.mutation(api.blog.publish, { id, expectedVersion: withAlt.version });
  const live = await t.query(api.blog.publishedPost, { slug: fields.slug });
  expect(live?.coverUrl).toBe(asset.url);
  expect(live?.author).toBe("Editor");
  expect(live?.authorImageUrl).toBe("https://lh3.googleusercontent.com/editor-photo");
  const changed = await admin.mutation(api.blog.save, { id, expectedVersion: published.version, fields });
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.authorImageUrl).toBe("https://lh3.googleusercontent.com/editor-photo");
  await admin.mutation(api.blog.publish, { id, expectedVersion: changed.version });
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.authorImageUrl).toBe("https://lh3.googleusercontent.com/editor-photo");
});

test("browser draft import is private and safe to retry", async () => {
  const { t, admin } = await setup();
  const args = { legacyId: "old-browser-id", title: "Old draft", body: "First paragraph\n\nSecond paragraph" };
  const first = await admin.mutation(api.blog.importDraft, args);
  expect(await admin.mutation(api.blog.importDraft, args)).toEqual(first);
  const imported = await admin.query(api.blog.get, first);
  expect(imported.draft.body.content).toHaveLength(2);
  expect(await t.query(api.blog.publishedPost, { slug: imported.slug })).toBeNull();
});


test("article totals paginate across all posts and count published snapshots", async () => {
  const { admin, id } = await setup();
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields });
  await admin.mutation(api.blog.publish, { id, expectedVersion: saved.version });
  for (let index = 0; index < 22; index++) await admin.mutation(api.blog.create, { title: `Draft ${index}` });
  const first = await admin.query(api.blog.countPage, { paginationOpts });
  const second = await admin.query(api.blog.countPage, { paginationOpts: { cursor: first.continueCursor, numItems: 20 } });
  expect(first.isDone).toBe(false); expect(second.isDone).toBe(true);
  expect(first.total + second.total).toBe(23);
  expect(first.published + second.published).toBe(1);
});


test("excerpts enforce 200 characters in database writes", async () => {
  const { admin, id } = await setup();
  await expect(admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, excerpt: "x".repeat(201) } })).rejects.toThrow(/200 characters/);
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, excerpt: "x".repeat(200) } });
  expect(saved.version).toBe(2);
  expect((await admin.query(api.blog.get, { id })).draft.excerpt).toHaveLength(200);
});

test("AI generation allowance is limited per verified administrator", async () => {
  const { admin } = await setup();
  for (let index = 0; index < 3; index++) expect(await admin.mutation(api.blog.reserveExcerpt, {})).toEqual({ allowed: true });
  await expect(admin.mutation(api.blog.reserveExcerpt, {})).rejects.toThrow(/generation limit/);
});

test("comparison tables preserve headers, body cells and spans through publication", async () => {
  const { t, admin, id } = await setup();
  const cell = (type: string, text: string, colspan = 1) => ({
    type, attrs: { colspan, rowspan: 1 },
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
  const body = { type: "doc", content: [{ type: "table", content: [
    { type: "tableRow", content: [cell("tableHeader", "Plan"), cell("tableHeader", "Price")] },
    { type: "tableRow", content: [cell("tableCell", "Starter"), cell("tableCell", "Free")] },
    { type: "tableRow", content: [cell("tableCell", "Contact us for team pricing", 2)] },
  ] }] };
  const saved = await admin.mutation(api.blog.save, { id, expectedVersion: 1, fields: { ...fields, body } });
  expect((await admin.query(api.blog.get, { id })).draft.body).toEqual(body);
  await admin.mutation(api.blog.publish, { id, expectedVersion: saved.version });
  expect((await t.query(api.blog.publishedPost, { slug: fields.slug }))?.body).toEqual(body);
});


test("cover generation limits concurrent batches without consuming excerpt allowance", async () => {
  const { admin } = await setup();
  await admin.mutation(api.blog.reserveCoverGeneration, {});
  await expect(admin.mutation(api.blog.reserveCoverGeneration, {})).rejects.toThrow(/one set per minute/);
  await expect(admin.mutation(api.blog.reserveExcerpt, {})).resolves.toEqual({ allowed: true });
});
