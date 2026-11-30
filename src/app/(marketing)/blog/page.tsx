import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { IconArrowRight } from "@tabler/icons-react"
import { SlashSeparator } from "@/components/common/slash-separator"
import { PostByline } from "@/components/blog/post-byline"
import { getPosts } from "@/sanity/posts"
import { urlFor } from "@/sanity/image"

export const metadata: Metadata = {
    title: "Blog | Culio",
    description: "News, ideas, and practical advice on customer conversations and business automation from Culio.",
    alternates: { canonical: "https://culio.co/blog" },
}

export default async function BlogPage() {
    const [latest, ...posts] = await getPosts()
    return (
        <div className="w-full overflow-x-hidden">
            <SlashSeparator />
            <section className="screen-line-before screen-line-after mx-auto min-h-[60vh] w-full border-x border-dashed border-edge px-6 py-16 md:max-w-3xl md:px-8 lg:max-w-5xl lg:py-24 xl:max-w-6xl 2xl:max-w-260">
                <p className="mb-4 font-mono text-xs uppercase tracking-wider text-primary">The Culio Blog</p>
                <h1 className="text-4xl tracking-tighter md:text-6xl">Better conversations. Better business.</h1>
                <p className="mt-5 max-w-2xl text-muted-foreground">Ideas, updates, and practical advice on customer communication and automation.</p>
                {!latest && <div className="mt-12 border-t border-dashed border-edge pt-8">
                    <h2 className="text-xl font-medium tracking-tight">Our first posts are on the way.</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Check back soon for the latest from Culio.</p>
                </div>}
                {latest && <Link href={`/blog/${latest.slug}`} className="group mt-8 grid grid-cols-1 overflow-hidden rounded-2xl border border-dashed border-edge bg-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary md:mt-11 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                    <div className="self-center p-[clamp(24px,3.5vw,48px)] [overflow-wrap:anywhere]">
                        <p className="font-mono text-xs font-semibold uppercase tracking-[.08em] text-foreground">Latest article{latest.category && <span className="text-muted-foreground"> · {latest.category}</span>}</p>
                        <h2 className="my-3 text-[clamp(1.8rem,3vw,2.75rem)] font-[550] leading-[1.08] tracking-[-.045em]">{latest.title}</h2>
                        <p className="text-base leading-[1.65] text-muted-foreground">{latest.excerpt}</p>
                        <PostByline author={latest.author} publishedAt={latest.publishedAt} />
                        <span className="mt-6 inline-flex items-center gap-2.5 bg-primary px-3.5 py-2.5 font-mono text-xs font-semibold uppercase text-primary-foreground group-hover:bg-[color-mix(in_oklab,var(--primary)_90%,#000)]">Read article <IconArrowRight className="size-4" aria-hidden="true" /></span>
                    </div>
                    {/* The ::before box sets a 16:9 / 16:10 minimum height while letting the cell stretch with the text. */}
                    <div className="relative row-start-1 grid bg-muted before:aspect-video before:w-full md:row-auto md:before:aspect-[16/10]">
                        {latest.mainImage?.asset ? (
                            <Image
                                className="object-cover"
                                src={urlFor(latest.mainImage).width(1400).url()}
                                alt={latest.mainImage.alt ?? ""}
                                fill
                                priority
                                sizes="(min-width: 768px) 55vw, 100vw"
                            />
                        ) : (
                            <div className="absolute inset-0 grid place-items-center [background:repeating-linear-gradient(135deg,transparent_0_8px,var(--edge)_8px_9px),color-mix(in_oklab,var(--primary)_8%,var(--background))]" aria-hidden="true">
                                <Image src="/assets/culio-logo-icon.svg" alt="" className="size-23" width={92} height={92} />
                            </div>
                        )}
                    </div>
                </Link>}
                {posts.length > 0 && <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{posts.map(post => <Link className="group block border-t border-dashed border-edge pt-6" href={`/blog/${post.slug}`} key={post._id}>
                    {post.mainImage?.asset && <div className="relative mb-4 aspect-[16/10] overflow-hidden rounded-xl">
                        <Image
                            className="object-cover"
                            src={urlFor(post.mainImage).width(800).url()}
                            alt={post.mainImage.alt ?? ""}
                            fill
                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        />
                    </div>}
                    <p className="text-[.8125rem] uppercase tracking-[.08em] text-primary">{post.category || "Culio"}</p>
                    <h2 className="mt-2.5 mb-3.5 text-[1.375rem] font-medium leading-tight tracking-[-.04em] group-hover:text-primary">{post.title}</h2>
                    <p className="text-base leading-[1.65] text-muted-foreground">{post.excerpt}</p>
                    <PostByline author={post.author} publishedAt={post.publishedAt} />
                </Link>)}</div>}
            </section>
        </div>
    )
}
