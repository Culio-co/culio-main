"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { IconExternalLink, IconLogout } from "@tabler/icons-react";
import { authClient } from "@/lib/auth-client";
import styles from "./blog-header.module.css";

export function BlogHeader({ onHome }: { onHome?: () => void }) {
  const { data } = authClient.useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const brand = <><Image src="/assets/culio-logo-icon.svg" alt="" width={36} height={36} /><span><strong>Culio</strong><small>CONTENT MANAGEMENT</small></span></>;
  async function signOut() {
    setPending(true); setError("");
    try { const result = await authClient.signOut(); if (result.error) throw new Error(); window.location.assign("/admin/login"); }
    catch { setError("Couldn't sign out. Please try again."); setPending(false); }
  }
  return <header className={styles.header}><div className={styles.inner}>
    {onHome ? <button className={styles.brand} aria-label="Culio Admin home" onClick={onHome}>{brand}</button> : <Link className={styles.brand} href="/admin" aria-label="Culio Admin home">{brand}</Link>}
    <div className={styles.tools}><a href="/blog" target="_blank" rel="noopener noreferrer">View blog <IconExternalLink size={14} /></a><div className={styles.account}><strong>Admin</strong><span>{data?.user.email || "Private workspace"}</span></div><button className={styles.signOut} onClick={signOut} disabled={pending}><IconLogout size={16} />{pending ? "Signing out…" : "Sign out"}</button></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </div></header>;
}
