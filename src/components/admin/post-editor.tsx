"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { bodyText } from "../../../convex/lib/blog";
import type { AdminPost, BlogFields } from "../../../convex/lib/blog";
import { Article } from "../blog/article";
import { BlogRequestError, blogRequest, uploadBlogImage } from "./blog-client";
import { RichEditor } from "./rich-editor";
import { BlogHeader } from "./blog-header";
import { PostEditorLoading } from "./post-editor-loading";
import { IconArticle, IconAlignLeft, IconPhoto, IconCalendar, IconSend2, IconEye, IconDeviceFloppy, IconSparkles, IconCheck, IconExternalLink } from "@tabler/icons-react";
import styles from "./post-editor.module.css";

function slugify(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100); }
export function PostEditor({ id }: { id: string }) {
  const [post, setPost] = useState<AdminPost | null>(null);
  const [fields, setFields] = useState<BlogFields | null>(null);
  const [authorImage, setAuthorImage] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const generation = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState("");
  const [conflict, setConflict] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const publishDialog = useRef<HTMLDialogElement>(null);
  const [publishedArticle, setPublishedArticle] = useState<{ slug: string; title: string; updated: boolean } | null>(null);
  useEffect(() => {
    const dialog = publishDialog.current;
    if (publishedArticle && dialog && !dialog.open) dialog.showModal();
  }, [publishedArticle]);
  const current = useRef<BlogFields | null>(null);
  const version = useRef(1);
  const fingerprint = useRef("");
  const blocked = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const manualSlug = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void blogRequest<AdminPost>(`/api/admin/blog/${id}`, { signal: controller.signal }).then(result => {
      setPost(result); setFields(result.draft); current.current = result.draft; setCover(result.coverUrl); setAuthorImage(result.authorImageUrl);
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

  useEffect(() => () => generation.current?.abort(), []);
  async function generateExcerpt() {
    if (!current.current || generating) return;
    const source = { title: current.current.title, body: current.current.body };
    const originalExcerpt = current.current.excerpt;
    const controller = new AbortController(); generation.current = controller;
    setGenerating(true); setError("");
    try {
      const result = await blogRequest<{ excerpt: string }>("/api/admin/blog/excerpt", { method: "POST", body: JSON.stringify(source), signal: controller.signal });
      if (JSON.stringify({ title: current.current!.title, body: current.current!.body }) !== JSON.stringify(source) || current.current!.excerpt !== originalExcerpt) throw new Error("The article changed during generation. Please generate the excerpt again.");
      update({ excerpt: result.excerpt });
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Couldn't generate an excerpt."); }
    finally { if (!controller.signal.aborted) setGenerating(false); }
  }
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
      if (action === "publish" && current.current) {
        const { slug, title } = current.current;
        setPublishedArticle({ slug, title, updated: post?.published ?? false });
      }
      setPost(previous => previous ? { ...previous, version: result.version, slug: current.current!.slug, published: action === "publish", unpublishedChanges: false, firstPublishedAt: action === "publish" ? previous.firstPublishedAt ?? Date.now() : previous.firstPublishedAt } : previous);
      setUnpublishOpen(false);
    } catch (failure) { if (failure instanceof BlogRequestError && failure.code === "CONFLICT") { blocked.current = true; setConflict(true); } setError(failure instanceof Error ? failure.message : "Couldn't update publication."); }
    finally { setBusy(false); }
  }
  async function upload(file?: File, author = false) {
    if (!file) return; setUploading(true); setError("");
    try { const asset = await uploadBlogImage(file); if (author) { update({ authorImageId: asset.storageId }); setAuthorImage(asset.url); } else { update({ coverId: asset.storageId }); setCover(asset.url); } }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Upload failed."); }
    finally { setUploading(false); }
  }
  const dirty = fields && JSON.stringify(fields) !== saved;
  if (!fields || !post) return <PostEditorLoading error={error} />;
  return <main className={styles.editor}>
    <BlogHeader />
    <div className={styles.editorInner}>
      <div className={styles.editorHeading}><div><Link href="/admin/blog" className={styles.back} onClick={event => { if (dirty && !window.confirm("You have unsaved changes. Leave this article?")) event.preventDefault(); }}>← Articles</Link><h1>{post.firstPublishedAt ? "Edit article" : "Your next story"}</h1><p>Changes remain private until you publish.</p></div><span className={`${styles.statusBadge} ${post.published ? styles.liveBadge : ""}`}>{post.published ? "Published" : "Draft"}</span></div>
      {error && <div className={styles.error} role="alert">{error}{conflict && <p>Your edits are still here. Copy them before refreshing this page.</p>}</div>}
      <div className={styles.layout}>
        <div className={styles.mainColumn} inert={busy}>
        {preview ? <section className={styles.preview}><p className={styles.previewNote}>Draft preview · Not published</p><Article fields={fields} coverUrl={cover} authorImageUrl={authorImage} /></section> : <>
          <section className={styles.card} aria-label="Article details">
            <div className={styles.cardHeading}><span className={styles.sectionIcon}><IconArticle size={19} stroke={1.5} /></span><div><h2>Article details</h2><p>The headline and summary readers will see.</p></div></div>
            <label>Title<input className={styles.title} placeholder="Give your story a title" maxLength={180} value={fields.title} onChange={event => { const title = event.target.value; update({ title, ...(!manualSlug.current && !post.firstPublishedAt && slugify(title) ? { slug: slugify(title) } : {}) }); }} /></label>
            <label>URL slug<div className={styles.slugInput}><span>/blog/</span><input aria-label="URL slug" value={fields.slug} disabled={!!post.firstPublishedAt} maxLength={100} onChange={event => { manualSlug.current = true; update({ slug: event.target.value }); }} /></div></label>
            {post.firstPublishedAt && <p className={styles.muted}>The URL stays fixed to preserve existing links.</p>}
            <div className={styles.excerptHeading}><label htmlFor="article-excerpt">Excerpt</label><button className={styles.generateExcerpt} disabled={generating || busy || (!fields.title.trim() && !bodyText(fields.body).trim())} onClick={() => void generateExcerpt()} title={bodyText(fields.body).trim() ? "Generate a summary from the article" : fields.title.trim() ? "Generate an excerpt from the title" : "Add a title or article content first"}><IconSparkles size={14} />{generating ? "Generating…" : "Generate with AI"}</button></div>
            <textarea id="article-excerpt" className={styles.excerptInput} placeholder="A short introduction for the blog listing…" maxLength={200} disabled={generating} value={fields.excerpt} onChange={event => update({ excerpt: event.target.value })} rows={3} />
            <div className={`${styles.fieldHint} ${fields.excerpt.length > 200 ? styles.excerptOverLimit : ""}`}><span>{fields.excerpt.length > 200 ? "Shorten this excerpt to 200 characters to save." : "A short summary, up to 200 characters."}</span><span>{fields.excerpt.length}/200</span></div>
          </section>
          <section className={styles.card} aria-label="Post editor"><div className={styles.cardHeading}><span className={styles.sectionIcon}><IconAlignLeft size={19} stroke={1.5} /></span><div><h2>Article content</h2><p>Make the story yours.</p></div></div><RichEditor content={fields.body} onChange={body => update({ body })} /></section>
          <section className={styles.card} aria-label="Cover image"><div className={styles.cardHeading}><span className={styles.sectionIcon}><IconPhoto size={19} stroke={1.5} /></span><div><h2>Cover image</h2><p>The first impression of your article.</p></div></div>
            {cover && <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.cover} src={cover} alt={fields.coverAlt} />
              <button className={styles.removeCover} onClick={() => { update({ coverId: null, coverAlt: "" }); setCover(null); }}>Remove cover</button>
            </>}
            <label className={styles.upload}><IconPhoto size={23} stroke={1.3} /><strong>{uploading ? "Uploading…" : cover ? "Replace cover image" : "Choose a cover image"}</strong><span>JPEG, PNG, WebP or GIF · Up to 5 MB</span><input disabled={uploading} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
            {cover && <label>Image description<input value={fields.coverAlt} maxLength={300} onChange={event => update({ coverAlt: event.target.value })} placeholder="Describe the image for readers" /></label>}
          </section>
        </>}
        </div>
        <aside className={styles.settings} aria-label="Post settings">
          <section className={styles.sideCard} inert={busy}><h2><IconCalendar size={17} stroke={1.5} />Publishing</h2>
            <div className={styles.authorPhotoRow}>
              {authorImage ? <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={authorImage} alt={fields.author || "Author"} width={48} height={48} />
              </> : <span className={styles.authorInitial}>{fields.author.trim().charAt(0) || "A"}</span>}
              <div><label className={styles.authorPhotoUpload}>{uploading ? "Uploading…" : authorImage ? "Change author photo" : "Add author photo"}<input aria-label="Upload author photo" type="file" disabled={uploading} accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { void upload(event.target.files?.[0], true); event.target.value = ""; }} /></label>{authorImage && <button className={styles.removeAuthorPhoto} onClick={() => { update({ authorImageId: null }); setAuthorImage(null); }}>Remove photo</button>}</div>
            </div>
            <label>Author<input value={fields.author} maxLength={120} onChange={event => update({ author: event.target.value })} /></label>
            <label>Category<input value={fields.category} placeholder="e.g. Business tips" maxLength={80} onChange={event => update({ category: event.target.value })} /></label>
            <div className={styles.date}><span>FIRST PUBLISHED</span><p>{post.firstPublishedAt ? new Date(post.firstPublishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" }) : "Not published yet"}<IconCalendar size={15} /></p></div>
            <p className={styles.muted}>New articles appear first on the blog.</p>
          </section>
          <section className={`${styles.sideCard} ${styles.actionCard}`} aria-label="Article actions">
            <button className={styles.primary} disabled={busy || uploading || conflict || generating} onClick={() => void publish("publish")}><IconSend2 size={17} />{busy ? "Updating…" : post.published ? "Publish changes" : "Publish article"}</button>
            <button onClick={() => setPreview(!preview)}><IconEye size={17} />{preview ? "Back to editor" : "Preview article"}</button>
            <button disabled={saving || busy || conflict || !dirty} onClick={() => void save().catch(() => {})}><IconDeviceFloppy size={17} />Save draft</button>
            <p className={styles.saveState} role="status"><span className={dirty ? styles.unsavedDot : styles.savedDot} />{saving ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}{post.published && (post.unpublishedChanges || dirty) ? " · Unpublished changes" : ""}</p>
            {post.published && <div className={styles.publication}><a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer">View live article ↗</a><button disabled={busy} onClick={() => setUnpublishOpen(true)}>Unpublish article</button>{unpublishOpen && <div><p>This removes the article from the public blog. Your draft will be kept.</p><button disabled={busy} onClick={() => void publish("unpublish")}>Confirm unpublish</button><button disabled={busy} onClick={() => setUnpublishOpen(false)}>Cancel</button></div>}</div>}
          </section>
        </aside>
      </div>
    </div>
    <dialog ref={publishDialog} className={styles.publishDialog} aria-labelledby="publish-success-title" aria-describedby="publish-success-description" onClose={() => setPublishedArticle(null)}>
      {publishedArticle && <>
        <span className={styles.publishCheck}><IconCheck size={25} aria-hidden="true" /></span>
        <h2 id="publish-success-title">{publishedArticle.updated ? "Changes published" : "Article published"}</h2>
        <p id="publish-success-description">“{publishedArticle.title}” is live on the Culio blog.</p>
        <div className={styles.publishDialogActions}>
          <form method="dialog"><button>Done</button></form>
          <a href={`/blog/${encodeURIComponent(publishedArticle.slug)}`} target="_blank" rel="noopener noreferrer">View live article <IconExternalLink size={15} aria-hidden="true" /></a>
        </div>
      </>}
    </dialog>
  </main>;
}
