"use client";
import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { IconArticle, IconUsers, IconSend2, IconCommand } from "@tabler/icons-react";
import styles from "./admin-workspace.module.css";
import { Customers } from "./customers";
import { BlogCMS } from "./blog-cms";
import { blogRequest } from "./blog-client";
import { BlogHeader } from "./blog-header";
type Module = "blog" | "customers" | null;
export function AdminWorkspace({ initialModule = null }: { initialModule?: Module }) {
  const router = useRouter();
  const [module, setModule] = useState<Module>(initialModule);
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    function restorePage() {
      const path = window.location.pathname;
      setModule(path === "/admin/customers" ? "customers" : path === "/admin/blog" ? "blog" : null);
      setMessage("");
    }
    window.addEventListener("popstate", restorePage);
    return () => window.removeEventListener("popstate", restorePage);
  }, []);
  function selectModule(next: Module) {
    const path = next ? `/admin/${next}` : "/admin";
    if (window.location.pathname !== path) window.history.pushState(null, "", path);
    setModule(next); setMessage("");
  }
  async function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const text = command.trim(); if (!text || busy) return;
    if (/\b(customers?|users?|accounts?)\b/i.test(text)) selectModule("customers");
    else if (/\b(new|create|write|draft)\b/i.test(text)) {
      setBusy(true); setMessage("Opening a new post…");
      try { const result = await blogRequest<{ id: string }>("/api/admin/blog", { method: "POST", body: "{}" }); router.push(`/admin/blog/${result.id}`); }
      catch (failure) { setMessage(failure instanceof Error ? failure.message : "Couldn't create a post."); }
      finally { setBusy(false); }
    } else if (/\b(blog|posts?|cms)\b/i.test(text)) selectModule("blog");
    else { setMessage('Try “open blog”, “new draft”, or “show customers”.'); return; }
    setCommand("");
  }
  return <main className={`${styles.workspace} ${module ? styles.customersWorkspace : ""} ${module === "blog" ? styles.blogWorkspace : ""}`}>
    {module === "blog" ? <BlogHeader onHome={() => selectModule(null)} /> : <header className={styles.header}><button className={styles.brand} onClick={() => selectModule(null)} aria-label="Culio Admin home"><Image src="/assets/culio-logo-icon.svg" alt="Culio" width={56} height={56} priority /></button>{module === "customers" && <h1>Customers</h1>}</header>}
    <div className={`${styles.content} ${module ? `${styles.contentOpen} ${styles.contentWide}` : ""}`}>
      {!module && <nav className={styles.modules} aria-label="Admin modules"><button className={styles.moduleButton} onClick={() => selectModule("blog")}><span className={styles.moduleIcon}><IconArticle size={20} stroke={1.5} aria-hidden="true" /></span>Blog CMS</button><button className={styles.moduleButton} onClick={() => selectModule("customers")}><span className={styles.moduleIcon}><IconUsers size={20} stroke={1.5} aria-hidden="true" /></span>Customers</button></nav>}
      {module && <section className={styles.panel} aria-label={module === "blog" ? "Blog CMS" : "Customers"}>{module === "customers" ? <Customers /> : <BlogCMS />}</section>}
    </div>
    <footer className={styles.composerArea}><p className={styles.feedback} role="status">{message}</p><form className={styles.composer} onSubmit={submitCommand}><span className={styles.commandIcon} aria-hidden="true"><IconCommand size={20} stroke={1.5} /></span><input aria-label="Admin command" value={command} onChange={event => setCommand(event.target.value)} placeholder="Type here…" autoComplete="off" /><button className={styles.sendButton} type="submit" aria-label="Run command" disabled={!command.trim() || busy}><IconSend2 size={19} stroke={1.7} aria-hidden="true" /></button></form></footer>
  </main>;
}
