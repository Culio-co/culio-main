import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { IconArticleFilled } from "@tabler/icons-react"
import { CategoryTabs } from "@/components/blog/category-tabs"
import { PostMeta } from "@/components/blog/post-byline"
import { MarketingDither } from "@/components/common/marketing-dither"
import { Eyebrow } from "@/components/marketing/section-kit"
import { cn } from "@/lib/utils"
import { getPosts } from "@/sanity/posts"
import { urlFor } from "@/sanity/image"
import type { PostSummary } from "@/sanity/types"

export const metadata: Metadata = {
    title: "Blog | Culio",
    description: "News, ideas, and practical advice on customer conversations and business automation from Culio.",
    alternates: { canonical: "https://culio.co/blog" },
}

type Props = { searchParams: Promise<{ category?: string | string[] }> }

const categorySlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

/** Shared frame width, matching the other marketing pages. */
const FRAME = "mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312"

function CoverImage({ post, priority, sizes }: { post: PostSummary; priority?: boolean; sizes: string }) {
    if (!post.mainImage?.asset) {
        return <div className="absolute inset-0 grid place-items-center [background:repeating-linear-gradient(135deg,transparent_0_8px,var(--edge)_8px_9px),color-mix(in_oklab,var(--primary)_8%,var(--background))]" aria-hidden="true">
            <Image src="/assets/culio-logo-icon.svg" alt="" className="size-16" width={64} height={64} />
        </div>
    }
    return <Image
        className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        src={urlFor(post.mainImage).width(1400).url()}
        alt={post.mainImage.alt ?? ""}
        fill
        priority={priority}
        sizes={sizes}
        {...(post.mainImage.lqip ? { placeholder: "blur" as const, blurDataURL: post.mainImage.lqip } : {})}
    />
}

export default async function BlogPage({ searchParams }: Props) {
    const all = await getPosts()
    const requested = (await searchParams).category
    const categories = [...new Set(all.flatMap(post => post.category ? [post.category] : []))]
    const active = categories.find(title => categorySlug(title) === requested) ?? null
    const posts = active ? all.filter(post => post.category === active) : all
    const [featured, ...rest] = posts

    // Each band runs edge to edge with a dashed rule under it; the frame's side rules
    // carry on down to the footer because the last band fills the rest of the screen.
    const band = "w-full border-b border-dashed border-border"
    return (
        <div className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-background">
            <div className={band}>
                <header className={cn(FRAME, "relative isolate overflow-hidden px-6 pt-20 pb-16 md:px-8 lg:pt-28 lg:pb-20")}>
                    {/* Same strength as the pricing page's halftone: 70% at its strongest, about 40% in dark mode. */}
                    <MarketingDither className="-z-10 left-[52%] text-primary opacity-70 mask-[linear-gradient(to_right,transparent,black_30%)] dark:opacity-40" />
                    <Eyebrow icon={IconArticleFilled} open>Blog</Eyebrow>
                    <h1 className="mt-4 text-4xl font-medium tracking-tighter md:text-5xl">Better conversations.<br />Better business.</h1>
                </header>
            </div>

            {categories.length > 0 && <nav aria-label="Blog categories" className={band}>
                <CategoryTabs
                    className={FRAME}
                    active={active ? categorySlug(active) : "all"}
                    tabs={[
                        { key: "all", label: "All posts", href: "/blog" },
                        ...categories.map(title => ({ key: categorySlug(title), label: title, href: `/blog?category=${categorySlug(title)}` })),
                    ]}
                />
            </nav>}

            <div className={band}><div className={cn(FRAME, "h-8")} aria-hidden="true" /></div>

            <div className="flex w-full flex-1 flex-col">
                <section aria-label="Articles" className={cn(FRAME, "flex-1")}>
                    {!featured && <div className="px-6 py-16 md:px-8">
                        <h2 className="text-xl font-medium tracking-tight">Our first posts are on the way.</h2>
                        <p className="mt-2 text-sm text-muted-foreground">Check back soon for the latest from Culio.</p>
                    </div>}

                    {featured && <Link
                        href={`/blog/${featured.slug}`}
                        className="group grid grid-cols-1 border-b border-dashed border-border focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:min-h-102 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] 2xl:min-h-128"
                    >
                        {/* Fills the row's full height, so the cover is cropped at the sides; keep cover art inside the middle ~80%. */}
                        <div className="relative aspect-video overflow-hidden border-b border-dashed border-border md:aspect-auto md:border-r md:border-b-0">
                            <CoverImage post={featured} priority sizes="(min-width: 768px) 60vw, 100vw" />
                        </div>
                        <div className="flex flex-col p-6 md:p-8">
                            <div className="my-auto">
                                {featured.category && <p className="mb-3 text-xs font-medium uppercase tracking-[.08em] text-primary">{featured.category}</p>}
                                <h2 className="text-2xl font-medium leading-[1.15] tracking-[-.03em] text-balance group-hover:text-primary">{featured.title}</h2>
                                {featured.excerpt && <p className="mt-4 line-clamp-3 text-[.9375rem] leading-relaxed text-muted-foreground">{featured.excerpt}</p>}
                            </div>
                            <PostMeta author={featured.author} publishedAt={featured.publishedAt} className="mt-8" />
                        </div>
                    </Link>}

                    {rest.length > 0 && <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                        {rest.map(post => <li key={post._id} className="border-b border-dashed border-border sm:border-r sm:even:border-r-0 lg:even:border-r lg:[&:nth-child(3n)]:border-r-0">
                            <Link href={`/blog/${post.slug}`} className="group flex h-full flex-col p-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:p-8">
                                {post.category && <p className="mb-2.5 text-xs font-medium uppercase tracking-[.08em] text-primary">{post.category}</p>}
                                <h2 className="text-xl font-medium leading-snug tracking-[-.025em] text-balance group-hover:text-primary md:text-[1.375rem]">{post.title}</h2>
                                {post.excerpt && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{post.excerpt}</p>}
                                <PostMeta author={post.author} publishedAt={post.publishedAt} className="mt-auto pt-8" />
                            </Link>
                        </li>)}
                    </ul>}
                </section>
            </div>
        </div>
    )
}
