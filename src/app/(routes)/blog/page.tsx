import type { Metadata } from "next"
import Image from "next/image"
import { IconArrowRight } from "@tabler/icons-react"
import { SlashSeparator } from "@/components/common/slash-separator"
import Link from "next/link"
import { getPublishedPosts } from "@/lib/public-blog"
import styles from "@/components/blog/blog-index.module.css"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
    title: "Blog | Culio",
    description: "News, ideas, and practical advice on customer conversations and business automation from Culio.",
}

type BlogListPost = Awaited<ReturnType<typeof getPublishedPosts>>[number]

function PostByline({ post }: { post: BlogListPost }) {
    const published = new Date(post.publishedAt)
    const date = published.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" })
    return <div className={styles.meta}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {post.authorImageUrl && <img className={styles.authorAvatar} src={post.authorImageUrl} alt="" width={28} height={28} loading="lazy" />}
        <span>{post.author} · <time dateTime={published.toISOString()}>{date}</time></span>
    </div>
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
    const preview = process.env.NODE_ENV === "development" && (await searchParams).preview === "featured"
    const sample: BlogListPost = {
        title: "Introducing Culio Chat Agents",
        slug: "introducing-culio-chat-agents",
        excerpt: "See how businesses can answer customer questions faster and turn more conversations into sales.",
        author: "Culio",
        category: "Product updates",
        coverId: null,
        coverUrl: "/assets/hero-dither.webp",
        coverAlt: "Illustration in Culio’s halftone style",
        authorImageUrl: null,
        seoTitle: "",
        seoDescription: "",
        publishedAt: Date.UTC(2026, 10, 24),
        updatedAt: Date.UTC(2026, 10, 24),
    }
    const [latest, ...posts] = preview ? [sample] : await getPublishedPosts()
    return (
        <div className="w-full overflow-x-hidden">
            <SlashSeparator />
            <section className="screen-line-before screen-line-after mx-auto min-h-[60vh] w-full border-x border-edge px-6 py-16 md:max-w-3xl md:px-8 lg:max-w-5xl lg:py-24 xl:max-w-6xl 2xl:max-w-7xl">
                <p className="mb-4 font-mono text-xs uppercase tracking-wider text-primary">The Culio Blog</p>
                <h1 className="text-4xl tracking-tighter md:text-6xl">Better conversations. Better business.</h1>
                <p className="mt-5 max-w-2xl text-muted-foreground">Ideas, updates, and practical advice on customer communication and automation.</p>
                {!latest && <div className="mt-12 border-t border-edge pt-8">
                    <h2 className="text-xl font-medium tracking-tight">Our first posts are on the way.</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Check back soon for the latest from Culio.</p>
                </div>}
                {latest && <Link href={`/blog/${latest.slug}`} className={styles.featured}>
                    <div className={styles.featuredBody}>
                        <p className={styles.featuredLabel}>Latest article{latest.category && <span> · {latest.category}</span>}</p>
                        <h2>{latest.title}</h2>
                        <p className={styles.excerpt}>{latest.excerpt}</p>
                        <PostByline post={latest} />
                        <span className={styles.readArticle}>Read article <IconArrowRight size={16} aria-hidden="true" /></span>
                    </div>
                    <div className={styles.featuredMedia}>
                        {latest.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img className={styles.featuredCover} src={latest.coverUrl} alt={latest.coverAlt} fetchPriority="high" />
                        ) : (
                            <div className={styles.featuredFallback} aria-hidden="true">
                                <Image src="/assets/culio-logo-icon.svg" alt="" width={92} height={92} />
                            </div>
                        )}
                    </div>
                </Link>}
                {posts.length > 0 && <div className={styles.grid}>{posts.map(post => <Link className={styles.card} href={`/blog/${post.slug}`} key={post.slug}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {post.coverUrl && <img src={post.coverUrl} alt={post.coverAlt} loading="lazy" />}
                    <div className={styles.cardBody}>
                      <p className={styles.category}>{post.category || "Culio"}</p>
                      <h2>{post.title}</h2><p className={styles.excerpt}>{post.excerpt}</p>
                      <PostByline post={post} />
                    </div>
                </Link>)}</div>}
            </section>
        </div>
    )
}
