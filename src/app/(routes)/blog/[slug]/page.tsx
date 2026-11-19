import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { CULIO_BOOKING_URL } from "@/constants";;
import { getPublishedPost } from "@/lib/public-blog";
import { Article, articleHeadings } from "@/components/blog/article";

import styles from "@/components/blog/article.module.css";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getPublishedPost((await params).slug);
  if (!post) return { title: "Post not found | Culio", robots: { index: false } };
  return {
    title: `${post.seoTitle || post.title} | Culio`, description: post.seoDescription || post.excerpt,
    alternates: { canonical: `https://culio.co/blog/${post.slug}` },
    openGraph: { type: "article", title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt,
      url: `https://culio.co/blog/${post.slug}`, publishedTime: new Date(post.publishedAt).toISOString(), modifiedTime: new Date(post.updatedAt).toISOString(), authors: [post.author], ...(post.coverUrl ? { images: [{ url: post.coverUrl, alt: post.coverAlt }] } : {}) },
    twitter: { card: "summary_large_image", title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, ...(post.coverUrl ? { images: [post.coverUrl] } : {}) },
  };
}
export default async function BlogArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPublishedPost((await params).slug); if (!post) notFound();
  const schema = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.excerpt,
    author: { "@type": "Person", name: post.author }, publisher: { "@type": "Organization", name: "Culio" },
    datePublished: new Date(post.publishedAt).toISOString(), dateModified: new Date(post.updatedAt).toISOString(),
    mainEntityOfPage: `https://culio.co/blog/${post.slug}`, ...(post.coverUrl ? { image: post.coverUrl } : {}) };
  const headings = articleHeadings(post.body);
  return <div className={styles.articlePage}>
    <Link href="/blog" className="text-sm text-muted-foreground hover:text-primary">The Culio Blog</Link>
    <Article fields={post} coverUrl={post.coverUrl} authorImageUrl={post.authorImageUrl} date={post.publishedAt} renderBody={body => <div className={styles.articleLayout}>
      {body}
      <aside className={styles.readerSidebar} aria-label="Article resources">
        {headings.length > 0 && <nav className={styles.contents} aria-labelledby="article-contents-title">
          <h2 id="article-contents-title">On this page</h2>
          <ul>{headings.map(heading => <li key={heading.id} className={heading.subheading ? styles.subheading : undefined}><a href={`#${heading.id}`}>{heading.title}</a></li>)}</ul>
        </nav>}
        <section className={styles.readerCta}>
          <h2>Keep up with customer enquiries</h2>
          <p>See how Culio helps your business answer questions and turn conversations into bookings.</p>
          <a href={CULIO_BOOKING_URL}>Book a demo <span aria-hidden="true">↗</span></a>
        </section>
      </aside>
    </div>} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
  </div>;
}
