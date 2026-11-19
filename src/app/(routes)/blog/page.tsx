import type { Metadata } from "next"
import { SlashSeparator } from "@/components/common/slash-separator"
import Link from "next/link"
import { getPublishedPosts } from "@/lib/public-blog"
import styles from "@/components/blog/blog-index.module.css"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
    title: "Blog | Culio",
    description: "News, ideas, and practical advice on customer conversations and business automation from Culio.",
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
    const params = await searchParams
    const posts = await getPublishedPosts(params.cursor ?? null)
    return (
        <div className="w-full overflow-x-hidden">
            <SlashSeparator />
            <section className="screen-line-before screen-line-after mx-auto min-h-[60vh] w-full border-x border-edge px-6 py-16 md:max-w-3xl md:px-8 lg:max-w-5xl lg:py-24 xl:max-w-6xl 2xl:max-w-7xl">
                <p className="mb-4 font-mono text-xs uppercase tracking-wider text-primary">The Culio Blog</p>
                <h1 className="text-4xl tracking-tighter md:text-6xl">Better conversations. Better business.</h1>
                <p className="mt-5 max-w-2xl text-muted-foreground">Ideas, updates, and practical advice on customer communication and automation.</p>
                {posts.page.length === 0 && <div className="mt-12 border-t border-edge pt-8">
                    <h2 className="text-xl font-medium tracking-tight">Our first posts are on the way.</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Check back soon for the latest from Culio.</p>
                </div>}
                <div className={styles.grid}>{posts.page.map(post => <Link className={styles.card} href={`/blog/${post.slug}`} key={post.slug}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {post.coverUrl && <img src={post.coverUrl} alt={post.coverAlt} loading="lazy" />}
                    <div className={styles.cardBody}>
                      <p className={styles.category}>{post.category || "Culio"}</p>
                      <h2>{post.title}</h2><p className={styles.excerpt}>{post.excerpt}</p>
                      <div className={styles.meta}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {post.authorImageUrl && <img className={styles.authorAvatar} src={post.authorImageUrl} alt="" width={28} height={28} loading="lazy" />}
                        <span>{post.author} · {new Date(post.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" })}</span></div>
                    </div>
                </Link>)}</div>
                {!posts.isDone && <Link className={styles.older} href={`/blog?cursor=${encodeURIComponent(posts.continueCursor)}`}>Older posts</Link>}
                {params.cursor && <Link className={styles.older} href="/blog">Latest posts</Link>}
            </section>
        </div>
    )
}
