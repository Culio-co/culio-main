"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { IconLock, IconLoader2 } from "@tabler/icons-react";
import { authClient } from "@/lib/auth-client";
import styles from "./admin-login.module.css";

export function AdminLogin({ signedIn, initialNotice }: { signedIn: boolean; initialNotice: string }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(initialNotice);

  async function signIn() {
    if (pending) return;
    setPending(true);
    setNotice("");
    try {
      if (signedIn) {
        const result = await authClient.signOut();
        if (result.error) throw new Error("Sign out failed");
      }
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/admin",
        errorCallbackURL: "/admin/login?error=google",
      });
      if (result.error) {
        setNotice("We couldn't start Google sign-in. Please try again.");
        setPending(false);
      }
    } catch {
      setNotice("We couldn't connect. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.home} aria-label="Culio home">
          <Image src="/assets/culio-logo-icon.svg" alt="Culio" width={56} height={56} priority />
        </Link>
      </header>
      <div className={styles.center}>
        <section className={styles.card} aria-labelledby="admin-login-title">
          <span className={styles.eyebrow}><IconLock size={14} stroke={1.7} aria-hidden="true" />Private workspace</span>
          <Image className={styles.logo} src="/assets/culio-logo-icon.svg" alt="" width={88} height={88} priority />
          <h1 id="admin-login-title">Culio Admin</h1>
          <p className={styles.description}>Your content. Your customers.<br />Everything in one place.</p>
          <button type="button" onClick={signIn} disabled={pending} aria-busy={pending} className={styles.googleButton}>
            {pending ? <IconLoader2 className={styles.spinner} size={20} aria-hidden="true" /> : <FcGoogle size={20} aria-hidden="true" />}
            {pending ? "Connecting to Google…" : signedIn ? "Use another Google account" : "Continue with Google"}
          </button>
          {notice && <p className={styles.notice} role="alert">{notice}</p>}
          <p className={styles.accessNote}><IconLock size={14} stroke={1.6} aria-hidden="true" />For approved administrators only.</p>
        </section>
      </div>
      <footer className={styles.footer}>Culio’s internal workspace</footer>
    </main>
  );
}
