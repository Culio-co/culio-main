"use client";
import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { IconArticle, IconUsers, IconSend2, IconCommand } from "@tabler/icons-react";
import styles from "./admin-workspace.module.css";
import { Customers } from "./customers";
import { marketingHref } from "@/lib/site-urls";
type Module = "customers" | null;
// Blog posts are written in Sanity Studio, served at /studio on culio.co (admin lives on app.culio.co).
const STUDIO_URL = marketingHref("/studio");
export function AdminWorkspace({ initialModule = null }: { initialModule?: Module }) {
  const [module, setModule] = useState<Module>(initialModule);
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    function restorePage() {
      setModule(window.location.pathname === "/admin/customers" ? "customers" : null);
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
  function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const text = command.trim(); if (!text) return;
    if (/\b(customers?|users?|accounts?)\b/i.test(text)) selectModule("customers");
    else if (/\b(blog|posts?|cms|studio|new|create|write|draft)\b/i.test(text)) { setMessage("Opening Sanity Studio…"); window.location.assign(STUDIO_URL); }
    else { setMessage('Try “open blog” or “show customers”.'); return; }
    setCommand("");
  }
  return <main className={`${styles.workspace} ${module ? styles.customersWorkspace : ""}`}>
    <header className={styles.header}><button className={styles.brand} onClick={() => selectModule(null)} aria-label="Culio Admin home"><Image src="/assets/culio-logo-icon.svg" alt="Culio" className="size-14" width={56} height={56} priority /></button>{module === "customers" && <h1>Customers</h1>}</header>
    <div className={`${styles.content} ${module ? `${styles.contentOpen} ${styles.contentWide}` : ""}`}>
      {!module && <nav className={styles.modules} aria-label="Admin modules"><a className={styles.moduleButton} href={STUDIO_URL}><span className={styles.moduleIcon}><IconArticle className="size-5" stroke={1.5} aria-hidden="true" /></span>Blog (Sanity Studio)</a><button className={styles.moduleButton} onClick={() => selectModule("customers")}><span className={styles.moduleIcon}><IconUsers className="size-5" stroke={1.5} aria-hidden="true" /></span>Customers</button></nav>}
      {module && <section className={styles.panel} aria-label="Customers"><Customers /></section>}
    </div>
    <footer className={styles.composerArea}><p className={styles.feedback} role="status">{message}</p><form className={styles.composer} onSubmit={submitCommand}><span className={styles.commandIcon} aria-hidden="true"><IconCommand className="size-5" stroke={1.5} /></span><input aria-label="Admin command" value={command} onChange={event => setCommand(event.target.value)} placeholder="Type here…" autoComplete="off" /><button className={styles.sendButton} type="submit" aria-label="Run command" disabled={!command.trim()}><IconSend2 className="size-4.75" stroke={1.7} aria-hidden="true" /></button></form></footer>
  </main>;
}
