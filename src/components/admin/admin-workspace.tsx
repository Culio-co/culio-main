"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { IconArticle, IconUsers, IconPlus, IconSend2, IconX, IconSearch, IconFileText, IconCommand } from "@tabler/icons-react";
import styles from "./admin-workspace.module.css";
import { Customers } from "./customers";

type Module = "blog" | "customers" | null;
type Draft = { id: string; title: string; body: string; updatedAt: string };
const storageKey = "culio-admin-preview-drafts-v1";

export function AdminWorkspace({ initialModule = null }: { initialModule?: Module }) {
  const [module, setModule] = useState<Module>(initialModule);
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");
  const loaded = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const loadDrafts = useCallback(() => {
    if (loaded.current) return;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(stored)) setDrafts(stored.filter((item): item is Draft =>
        !!item && typeof item.id === "string" && typeof item.title === "string" &&
        typeof item.body === "string" && typeof item.updatedAt === "string"));
    } catch { /* Start with an empty preview if local storage is unavailable. */ }
    loaded.current = true;
  }, []);

  useEffect(() => {
    function restorePage() {
      dialogRef.current?.close();
      setEditing(null);
      const path = window.location.pathname;
      setModule(path === "/admin/customers" ? "customers" : path === "/admin/blog" ? "blog" : null);
      setQuery("");
      setMessage("");
    }
    window.addEventListener("popstate", restorePage);
    return () => window.removeEventListener("popstate", restorePage);
  }, []);

  useEffect(() => {
    // Read browser-only drafts after hydration when opening the blog directly.
    if (initialModule !== "blog") return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) loadDrafts(); });
    return () => { cancelled = true; };
  }, [initialModule, loadDrafts]);

  function selectModule(next: Module) {
    loadDrafts();
    const path = next ? `/admin/${next}` : "/admin";
    if (window.location.pathname !== path) window.history.pushState(null, "", path);
    setModule(next);
    setQuery("");
    setMessage("");
  }

  function openDraft(draft?: Draft) {
    loadDrafts();
    selectModule("blog");
    setEditing(draft ?? { id: crypto.randomUUID(), title: "", body: "", updatedAt: new Date().toISOString() });
    dialogRef.current?.showModal();
  }

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !editing.title.trim()) return;
    const saved = { ...editing, title: editing.title.trim(), updatedAt: new Date().toISOString() };
    const next = [saved, ...drafts.filter(draft => draft.id !== saved.id)];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setDrafts(next);
      dialogRef.current?.close();
      setEditing(null);
      setMessage("Draft saved in this browser.");
    } catch { setMessage("Couldn't save in this browser. Your draft is still open; copy it before closing."); }
  }

  function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = command.trim();
    if (!text) return;
    if (/\b(customers?|users?|accounts?)\b/i.test(text)) selectModule("customers");
    else if (/\b(new|create|write|draft)\b/i.test(text)) {
      openDraft();
      setMessage("");
    } else if (/\b(blog|posts?|cms)\b/i.test(text)) selectModule("blog");
    else {
      setMessage('Try “open blog”, “new draft”, or “show customers”.');
      return;
    }
    setCommand("");
  }

  const filtered = drafts.filter(draft => draft.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <main className={`${styles.workspace} ${module === "customers" ? styles.customersWorkspace : ""}`}>
      <header className={styles.header}>
        <button className={styles.brand} onClick={() => selectModule(null)} aria-label="Culio Admin home">
          <Image src="/assets/culio-logo-icon.svg" alt="Culio" width={56} height={56} priority />
        </button>
      </header>

      <div className={`${styles.content} ${module ? styles.contentOpen : ""} ${module === "customers" ? styles.contentWide : ""}`}>
        {!module && <nav className={styles.modules} aria-label="Admin modules">
          <button className={styles.moduleButton} onClick={() => selectModule("blog")}>
            <span className={styles.moduleIcon}><IconArticle size={20} stroke={1.5} aria-hidden="true" /></span>Blog CMS
          </button>
          <button className={styles.moduleButton} onClick={() => selectModule("customers")}>
            <span className={styles.moduleIcon}><IconUsers size={20} stroke={1.5} aria-hidden="true" /></span>Customers
          </button>
        </nav>}

        {module && <section className={styles.panel} aria-label={module === "blog" ? "Blog CMS" : "Customers"}>
          <div className={styles.panelHeader}>
            <div><h1>{module === "blog" ? "Blog CMS" : "Customers"}</h1>{module === "blog" && <p>A place for your next idea.</p>}</div>
            {module === "blog" && <button className={styles.primaryButton} onClick={() => openDraft()}><IconPlus size={17} aria-hidden="true" />New draft</button>}
          </div>
          {module === "customers" ? <Customers /> : drafts.length > 0 ? <>
            <label className={styles.search}><IconSearch size={18} aria-hidden="true" /><input aria-label="Search drafts" placeholder="Search drafts…" value={query} onChange={event => setQuery(event.target.value)} /></label>
            <div className={styles.draftList}>{filtered.map(draft => <button key={draft.id} className={styles.draftRow} onClick={() => openDraft(draft)}><IconFileText size={19} aria-hidden="true" /><span>{draft.title}</span><span className={styles.draftStatus}>Draft</span></button>)}{filtered.length === 0 && <p className={styles.emptySearch}>No drafts match your search.</p>}</div>
            <p className={styles.storageNote}>Preview drafts are saved in this browser only.</p>
          </> : <div className={styles.empty}>
            {module === "blog" ? <IconArticle size={28} stroke={1.2} aria-hidden="true" /> : <IconUsers size={28} stroke={1.2} aria-hidden="true" />}
            <h2>{module === "blog" ? "It starts with a draft." : "Your customers will live here."}</h2>
            <p>{module === "blog" ? "Write something worth sharing." : "Connect Culio’s customer data to browse and search accounts."}</p>
            {module === "blog" && <button className={styles.textButton} onClick={() => openDraft()}>Create your first draft</button>}
          </div>}
        </section>}
      </div>

      <footer className={styles.composerArea}>
        <p className={styles.feedback} role="status">{message}</p>
        <form className={styles.composer} onSubmit={submitCommand}>
          <span className={styles.commandIcon} aria-hidden="true"><IconCommand size={20} stroke={1.5} /></span>
          <input aria-label="Admin command" value={command} onChange={event => setCommand(event.target.value)} placeholder="Type here…" autoComplete="off" />
          <button className={styles.sendButton} type="submit" aria-label="Run command" disabled={!command.trim()}><IconSend2 size={19} stroke={1.7} aria-hidden="true" /></button>
        </form>
      </footer>

      <dialog ref={dialogRef} className={styles.dialog} onClose={() => setEditing(null)} onClick={event => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}>
        {editing && <form onSubmit={saveDraft}>
          <div className={styles.editorHeader}><span>Blog / Draft</span><button type="button" className={styles.closeButton} aria-label="Close draft editor" onClick={() => dialogRef.current?.close()}><IconX size={20} /></button></div>
          <input className={styles.titleInput} aria-label="Post title" placeholder="Give your idea a title" value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} required autoFocus />
          <textarea className={styles.bodyInput} aria-label="Post content" placeholder="Start writing…" value={editing.body} onChange={event => setEditing({ ...editing, body: event.target.value })} />
          <div className={styles.editorFooter}><span>Saved locally in this preview</span><button className={styles.primaryButton} type="submit" disabled={!editing.title.trim()}>Save draft</button></div>
          {message.startsWith("Couldn't save") && <p role="alert" className={styles.saveError}>{message}</p>}
        </form>}
      </dialog>
    </main>
  );
}
