"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AdminPost, BlogFields } from "../../../convex/lib/blog";
import { Article } from "../blog/article";
import { BlogRequestError, blogRequest, uploadBlogImage } from "./blog-client";
import { RichEditor } from "./rich-editor";
import styles from "./post-editor.module.css";

function slugify(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100); }
export function PostEditor({ id }: { id: string }) {
  const [post, setPost] = useState<AdminPost | null>(null);
  const [fields, setFields] = useState<BlogFields | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState("");
  const [conflict, setConflict] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const current = useRef<BlogFields | null>(null);
  const version = useRef(1);
  const fingerprint = useRef("");
  const blocked = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const manualSlug = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void blogRequest<AdminPost>(`/api/admin/blog/${id}`, { signal: controller.signal }).then(result => {
      setPost(result); setFields(result.draft); current.current = result.draft; setCover(result.coverUrl);
      version.current = result.version; fingerprint.current = JSON.stringify(result.draft); setSaved(fingerprint.current);
      manualSlug.current = !result.draft.slug.startsWith("draft-");
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [id]);

  const save = useCallback(() => {
    const operation = chain.current.catch(() => {}).then(async () => {
      if (!current.current || blocked.current) { if (blocked.current) throw new Error("Copy your edits before reloading the latest version."); return; }
      const snapshot = current.current; const encoded = JSON.stringify(snapshot);
      if (encoded === fingerprint.current) return;
      setSaving(true);
      try {
        const result = await blogRequest<{ version: number; updatedAt: number }>(`/api/admin/blog/${id}`, { method: "PUT", body: JSON.stringify({ fields: snapshot, expectedVersion: version.current }) });
        version.current = result.version; fingerprint.current = encoded; setSaved(encoded); setError("");
        setPost(previous => previous ? { ...previous, version: result.version, updatedAt: result.updatedAt, unpublishedChanges: previous.published } : previous);
      } catch (failure) {
        if (failure instanceof BlogRequestError && failure.code === "CONFLICT") { blocked.current = true; setConflict(true); }
        setError(failure instanceof Error ? failure.message : "Couldn't save this post."); throw failure;
      } finally { setSaving(false); }
    });
    chain.current = operation; return operation;
  }, [id]);

  useEffect(() => {
    if (!fields || JSON.stringify(fields) === saved || conflict || busy || uploading) return;
    const timer = setTimeout(() => { void save().catch(() => {}); }, 1200);
    return () => clearTimeout(timer);
  }, [fields, saved, conflict, busy, uploading, save]);
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) { if (current.current && JSON.stringify(current.current) !== fingerprint.current) { event.preventDefault(); event.returnValue = ""; } }
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function update(patch: Partial<BlogFields>) {
    if (!current.current) return;
    const next = { ...current.current, ...patch }; current.current = next; setFields(next);
  }
  async function publish(action: "publish" | "unpublish") {
    if (busy || uploading) return; setBusy(true); setError("");
    try {
      await save();
      const result = await blogRequest<{ version: number }>(`/api/admin/blog/${id}`, { method: "POST", body: JSON.stringify({ action, expectedVersion: version.current }) });
      version.current = result.version;
      setPost(previous => previous ? { ...previous, version: result.version, slug: current.current!.slug, published: action === "publish", unpublishedChanges: false, firstPublishedAt: action === "publish" ? previous.firstPublishedAt ?? Date.now() : previous.firstPublishedAt } : previous);
      setUnpublishOpen(false);
    } catch (failure) { if (failure instanceof BlogRequestError && failure.code === "CONFLICT") { blocked.current = true; setConflict(true); } setError(failure instanceof Error ? failure.message : "Couldn't update publication."); }
    finally { setBusy(false); }
  }
  async function upload(file?: File) {
    if (!file) return; setUploading(true); setError("");
    try { const asset = await uploadBlogImage(file); update({ coverId: asset.storageId }); setCover(asset.url); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Upload failed."); }
    finally { setUploading(false); }
  }
  const dirty = fields && JSON.stringify(fields) !== saved;
  if (!fields || !post) return <main className={styles.editor}><Link href="/admin/blog">← Blog CMS</Link><p role={error ? "alert" : "status"}>{error || "Loading post…"}</p></main>;
  return <main className={styles.editor}>
    <header className={styles.header}>
      <Link href="/admin/blog" onClick={event => { if (dirty && !window.confirm("You have unsaved changes. Leave this post?")) event.preventDefault(); }}>← Blog CMS</Link>
      <span className={styles.status} role="status">{saving ? "Saving…" : dirty ? "Unsaved changes" : "Saved"} · {post.published ? post.unpublishedChanges || dirty ? "Unpublished changes" : "Published" : "Draft"}</span>
      <div className={styles.actions}><button onClick={() => setPreview(!preview)}>{preview ? "Edit post" : "Preview"}</button><button disabled={saving || busy || conflict || !dirty} onClick={() => void save().catch(() => {})}>Save draft</button><button className={styles.primary} disabled={busy || uploading || conflict} onClick={() => void publish("publish")}>{busy ? "Updating…" : post.published ? "Publish changes" : "Publish"}</button></div>
    </header>
    {error && <div className={styles.error} role="alert">{error}{conflict && <p>Your edits are still here. Copy them before refreshing this page.</p>}</div>}
    {preview ? <div className={styles.preview}><p className={styles.previewNote}>Draft preview · Not published</p><Article fields={fields} coverUrl={cover} /></div> : <div className={styles.layout} inert={busy}>
      <section className={styles.writing} aria-label="Post editor"><label className={styles.titleLabel}>Title<input className={styles.title} placeholder="Give your story a title" maxLength={180} value={fields.title} onChange={event => { const title = event.target.value; update({ title, ...(!manualSlug.current && !post.firstPublishedAt && slugify(title) ? { slug: slugify(title) } : {}) }); }} /></label><label className={styles.excerpt}>Excerpt<textarea placeholder="A short introduction for the blog listing…" maxLength={500} value={fields.excerpt} onChange={event => update({ excerpt: event.target.value })} rows={2} /></label><RichEditor content={fields.body} onChange={body => update({ body })} /></section>
      <aside className={styles.settings} aria-label="Post settings">
        <h2>Post settings</h2>
        <label>Author<input value={fields.author} maxLength={120} onChange={event => update({ author: event.target.value })} /></label>
        <label>Category<input value={fields.category} placeholder="e.g. Business tips" maxLength={80} onChange={event => update({ category: event.target.value })} /></label>
        <label>URL slug<input value={fields.slug} disabled={!!post.firstPublishedAt} maxLength={100} onChange={event => { manualSlug.current = true; update({ slug: event.target.value }); }} /></label><p className={styles.muted}>/blog/{fields.slug}{post.firstPublishedAt ? " · URL locked after publication" : ""}</p>
        <h2>Cover image</h2>{cover && <>
{/* eslint-disable-next-line @next/next/no-img-element */}
<img className={styles.cover} src={cover} alt={fields.coverAlt} /><button onClick={() => { update({ coverId: null, coverAlt: "" }); setCover(null); }}>Remove cover</button></>}
        <label className={styles.upload}>{uploading ? "Uploading…" : cover ? "Replace cover" : "Upload cover"}<input disabled={uploading} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label><p className={styles.muted}>JPEG, PNG, WebP or GIF. Up to 5 MB.</p>
        {cover && <label>Cover image description<input value={fields.coverAlt} maxLength={300} onChange={event => update({ coverAlt: event.target.value })} placeholder="Describe the image for readers" /></label>}
        <h2>Search appearance</h2><label>SEO title<input value={fields.seoTitle} maxLength={180} placeholder={fields.title || "Uses the post title"} onChange={event => update({ seoTitle: event.target.value })} /></label><label>SEO description<textarea value={fields.seoDescription} maxLength={500} placeholder="Uses the excerpt when empty" rows={3} onChange={event => update({ seoDescription: event.target.value })} /></label>
        {post.published && <div className={styles.publication}><a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer">View live post ↗</a><button disabled={busy} onClick={() => setUnpublishOpen(true)}>Unpublish post</button>{unpublishOpen && <div><p>This removes the post from the public blog. Your draft will be kept.</p><button disabled={busy} onClick={() => void publish("unpublish")}>Confirm unpublish</button><button disabled={busy} onClick={() => setUnpublishOpen(false)}>Cancel</button></div>}</div>}
      </aside>
    </div>}
  </main>;
}
