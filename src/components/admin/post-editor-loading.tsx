"use client";
import Link from "next/link";
import { BlogHeader } from "./blog-header";
import styles from "./post-editor.module.css";

export function PostEditorLoading({ error }: { error?: string }) {
  return <main className={styles.editor}>
    <BlogHeader />
    <div className={styles.editorInner}>
      <div className={styles.editorHeading}>
        <div><Link href="/admin/blog" className={styles.back}>← Articles</Link><h1>{error ? "Article unavailable" : "Your next story"}</h1><p>{error ? "Your saved work hasn’t been changed." : "Changes remain private until you publish."}</p></div>
      </div>
      {error ? <section className={styles.loadError} role="alert"><span className={styles.sectionIcon}>!</span><h2>We couldn’t open this article</h2><p>{error}</p><div><button className={styles.primary} onClick={() => window.location.reload()}>Try again</button><Link href="/admin/blog">Back to articles</Link></div></section> : <>
        <p className={styles.srOnly} role="status">Loading article…</p>
        <div className={`${styles.layout} ${styles.loadingLayout}`} aria-hidden="true">
          <div className={styles.mainColumn}>
            <section className={styles.card}>
              <div className={styles.cardHeading}><span className={`${styles.skeleton} ${styles.skeletonIcon}`} /><div className={styles.skeletonHeading}><span className={`${styles.skeleton} ${styles.skeletonShort}`} /><span className={`${styles.skeleton} ${styles.skeletonCaption}`} /></div></div>
              <div className={styles.skeletonField}><span className={`${styles.skeleton} ${styles.skeletonLabel}`} /><span className={`${styles.skeleton} ${styles.skeletonInput}`} /></div>
              <div className={styles.skeletonField}><span className={`${styles.skeleton} ${styles.skeletonLabel}`} /><span className={`${styles.skeleton} ${styles.skeletonInput}`} /></div>
              <div className={styles.skeletonField}><span className={`${styles.skeleton} ${styles.skeletonLabel}`} /><span className={`${styles.skeleton} ${styles.skeletonTextarea}`} /></div>
            </section>
            <section className={styles.card}><span className={`${styles.skeleton} ${styles.skeletonShort}`} /><span className={`${styles.skeleton} ${styles.skeletonContent}`} /></section>
          </div>
          <aside className={styles.settings}>
            <section className={styles.sideCard}><span className={`${styles.skeleton} ${styles.skeletonShort}`} /><div className={styles.skeletonAuthor}><span className={`${styles.skeleton} ${styles.skeletonAvatar}`} /><span className={`${styles.skeleton} ${styles.skeletonCaption}`} /></div>{[0, 1, 2].map(key => <div key={key} className={styles.skeletonField}><span className={`${styles.skeleton} ${styles.skeletonLabel}`} /><span className={`${styles.skeleton} ${styles.skeletonInput}`} /></div>)}</section>
            <section className={styles.sideCard}><span className={`${styles.skeleton} ${styles.skeletonInput}`} /><span className={`${styles.skeleton} ${styles.skeletonInput}`} /></section>
          </aside>
        </div>
      </>}
    </div>
  </main>;
}
