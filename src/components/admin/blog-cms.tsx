"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArticle, IconPlus, IconSearch, IconTrash, IconRefresh, IconX } from "@tabler/icons-react";
import type { BlogSummary } from "../../../convex/lib/blog";
import { blogRequest } from "./blog-client";
import styles from "./blog-cms.module.css";
type BrowserDraft = { id: string; title: string; body: string };
const legacyKey = "culio-admin-preview-drafts-v1";

export function BlogCMS() {
  const router = useRouter();
  const [posts, setPosts] = useState<BlogSummary[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<BlogSummary | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [legacy, setLegacy] = useState<BrowserDraft[]>([]);
  useEffect(() => {
    try {
      const drafts: unknown = JSON.parse(localStorage.getItem(legacyKey) || "[]");
      if (Array.isArray(drafts)) queueMicrotask(() => setLegacy(drafts.filter((item): item is BrowserDraft => !!item && typeof item.id === "string" && typeof item.title === "string" && typeof item.body === "string")));
    } catch { /* Browser drafts remain untouched if storage cannot be read. */ }
  }, []);
  async function importDrafts() {
    setBusy(true); setError("");
    try {
      for (const draft of legacy) await blogRequest("/api/admin/blog", { method: "POST", body: JSON.stringify({ action: "import", legacyId: draft.id, title: draft.title, body: draft.body }) });
      localStorage.removeItem(legacyKey); setLegacy([]); reload();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn't import browser drafts."); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ status: filter }); if (cursor) params.set("cursor", cursor);
        const result = await blogRequest<{ page: BlogSummary[]; isDone: boolean; continueCursor: string }>(`/api/admin/blog?${params}`, { signal: controller.signal });
        setPosts(previous => cursor ? [...new Map([...previous, ...result.page].map(post => [post.id, post])).values()] : result.page);
        setNext(result.isDone ? null : result.continueCursor); setError("");
      } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Couldn't load posts."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [filter, cursor, revision]);

  function reload(status = filter) { setLoading(true); setPosts([]); setNext(null); setCursor(null); setFilter(status); setRevision(value => value + 1); }
  async function create() {
    if (busy) return; setBusy(true); setError("");
    try { const result = await blogRequest<{ id: string }>("/api/admin/blog", { method: "POST", body: "{}" }); router.push(`/admin/blog/${result.id}`); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn't create a post."); setBusy(false); }
  }
  async function remove() {
    if (!deleting || busy) return; setBusy(true); setError("");
    try {
      await blogRequest(`/api/admin/blog/${deleting.id}`, { method: "DELETE", body: JSON.stringify({ expectedVersion: deleting.version }) });
      dialog.current?.close(); setDeleting(null); reload();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn't delete this draft."); }
    finally { setBusy(false); }
  }
  const visible = posts.filter(post => [post.title, post.category, post.author].some(text => text.toLowerCase().includes(search.toLowerCase())));
  return <div className={styles.cms}>
    <div className={styles.heading}><div><h1>Blog CMS</h1><p>Write, refine, and share what’s next.</p></div><button className={styles.primary} onClick={create} disabled={busy}><IconPlus size={18} aria-hidden="true" />{busy ? "Opening…" : "New post"}</button></div>
    <div className={styles.toolbar}>
      <div className={styles.tabs} aria-label="Post status">{["all", "draft", "published"].map(status => <button key={status} className={filter === status ? styles.active : ""} aria-pressed={filter === status} onClick={() => reload(status)}>{status === "all" ? "All posts" : status === "draft" ? "Drafts" : "Published"}</button>)}</div>
      <label className={styles.search}><IconSearch size={17} aria-hidden="true" /><input aria-label="Search loaded posts" placeholder="Search posts…" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button className={styles.quiet} onClick={() => reload()} disabled={loading} aria-label="Refresh posts"><IconRefresh size={17} /></button>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {legacy.length > 0 && <div className={styles.note}>{legacy.length} draft{legacy.length === 1 ? "" : "s"} found in this browser. <button className={styles.quiet} disabled={busy} onClick={importDrafts}>Import drafts</button></div>}
    <div className={styles.list}>
      {visible.map(post => <div key={post.id} className={styles.row}>
        <Link href={`/admin/blog/${post.id}`} className={styles.postLink}><span className={styles.postIcon}><IconArticle size={20} stroke={1.4} /></span><span><strong>{post.title || "Untitled post"}</strong><small>{post.category || "Uncategorized"} · {post.author || "No author"}</small></span></Link>
        <div className={styles.rowMeta}><span className={`${styles.badge} ${post.published ? styles.published : ""}`}>{post.published ? post.unpublishedChanges ? "Unpublished changes" : "Published" : "Draft"}</span><time dateTime={new Date(post.updatedAt).toISOString()}>{new Date(post.updatedAt).toLocaleDateString("en-GB", { month: "short", day: "numeric", timeZone: "Africa/Accra" })}</time>
        {!post.published && <button className={styles.quiet} aria-label={`Delete ${post.title || "untitled draft"}`} onClick={() => { setDeleting(post); dialog.current?.showModal(); }}><IconTrash size={16} /></button>}</div>
      </div>)}
      {!loading && visible.length === 0 && <div className={styles.empty}><IconArticle size={34} stroke={1.2} /><h2>{posts.length ? "No matching posts" : filter === "published" ? "Nothing published yet" : "Your next story starts here"}</h2><p>{posts.length ? "Try another search." : "Create a draft, make it yours, and publish when it’s ready."}</p>{!posts.length && <button className={styles.quiet} onClick={create} disabled={busy}>Create a post</button>}</div>}
      {loading && <p className={styles.loading} role="status">Loading posts…</p>}
      {next && <button className={styles.quiet} disabled={loading} onClick={() => { setLoading(true); setCursor(next); }}>Load more posts</button>}
    </div>
    {next && search && <p className={styles.note}>Search includes loaded posts. Load more to include older posts.</p>}
    <dialog ref={dialog} className={styles.dialog} onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setDeleting(null)}>
      <div className={styles.dialogTop}><h2>Delete this draft?</h2><button className={styles.quiet} disabled={busy} aria-label="Close deletion confirmation" onClick={() => dialog.current?.close()}><IconX size={18} /></button></div>
      <p>“{deleting?.title || "Untitled post"}” will be permanently deleted. This cannot be undone.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.dialogButtons}><button className={styles.quiet} disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button><button className={styles.danger} disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete draft"}</button></div>
    </dialog>
  </div>;
}
