import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowLeft, IconSquareArrowRightFilled } from "@tabler/icons-react";
import { ArticleBody, articleHeadings } from "@/components/blog/article-body";
import { ArticleRails } from "@/components/blog/article-rails";
import { ArticleToc } from "@/components/blog/article-toc";
import { PostByline } from "@/components/blog/post-byline";
import { Eyebrow } from "@/components/marketing/section-kit";
import { Button } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { cn } from "@/lib/utils";
import { urlFor } from "@/sanity/image";
import { getPost } from "@/sanity/posts";
import { GetStarted } from "@/sections/get-started";
import { TRIAL_DAYS } from "../../../../../convex/lib/plans";

type Props = { params: Promise<{ slug: string }> };

// Rendered per request: the (routes) layout reads request data, so prerendering
// with generateStaticParams fails at runtime (DYNAMIC_SERVER_USAGE) whenever a
// slug wasn't known at build time. Sanity responses are still cached by
// sanityFetch and refreshed by the publish webhook.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return { title: "Post not found | Culio", robots: { index: false } };
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.excerpt;
  const url = `https://culio.co/blog/${post.slug}`;
  const image = post.mainImage?.asset ? { url: urlFor(post.mainImage).width(1200).height(630).fit("crop").url(), alt: post.mainImage.alt ?? "" } : null;
  return {
    title: `${title} | Culio`, description,
    alternates: { canonical: url },
    openGraph: { type: "article", title, description, url, publishedTime: post.publishedAt, modifiedTime: post.updatedAt, authors: post.author ? [post.author.name] : undefined, ...(image ? { images: [image] } : {}) },
    twitter: { card: "summary_large_image", title, description, ...(image ? { images: [image.url] } : {}) },
  };
}

/** Shared frame width, matching the blog index and other marketing pages. */
const FRAME = "mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312";

/** Stops a title breaking inside words like "No-Shows", which would leave "No-" dangling at a line end. */
function keepHyphenatedWordsTogether(title: string) {
  return title.split(/(\S+-\S+)/).map((part, index) => index % 2 ? <span key={index} className="whitespace-nowrap">{part}</span> : part);
}

/** Small squares on the corners of the cover frame. */
function CornerMarks() {
  const mark = "absolute size-1.5 border border-border bg-background";
  return <span aria-hidden="true">
    <span className={cn(mark, "-top-[3.5px] -left-[3.5px]")} />
    <span className={cn(mark, "-top-[3.5px] -right-[3.5px]")} />
    <span className={cn(mark, "-bottom-[3.5px] -left-[3.5px]")} />
    <span className={cn(mark, "-right-[3.5px] -bottom-[3.5px]")} />
  </span>;
}

export default async function BlogArticlePage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const coverUrl = post.mainImage?.asset ? urlFor(post.mainImage).width(1600).url() : null;
  const schema = {
    "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.excerpt,
    author: { "@type": "Person", name: post.author?.name ?? "Culio" }, publisher: { "@type": "Organization", name: "Culio" },
    datePublished: post.publishedAt, dateModified: post.updatedAt,
    mainEntityOfPage: `https://culio.co/blog/${post.slug}`, ...(coverUrl ? { image: coverUrl } : {}),
  };
  const body = post.body ?? [];
  const headings = articleHeadings(body);

  return <div className="w-full overflow-x-clip">
    <article className="select-text">
      <header className={cn(FRAME, "px-6 pt-14 pb-12 text-center md:px-8 lg:pt-20")}>
        <Link href="/blog" className="group inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <IconArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />Back to blogs
        </Link>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-medium tracking-tighter text-balance [overflow-wrap:anywhere] md:text-5xl lg:max-w-2xl">{keepHyphenatedWordsTogether(post.title)}</h1>
        <PostByline author={post.author} publishedAt={post.publishedAt} className="mt-6" />
      </header>

      {coverUrl && post.mainImage && <div className={cn(FRAME, "px-4 md:px-8")}>
        <div className="relative mx-auto max-w-4xl border border-dashed border-border bg-muted/40 p-3 md:p-5">
          <CornerMarks />
          <div className="relative aspect-video overflow-hidden rounded-md">
            <Image
              className="object-cover"
              src={coverUrl}
              alt={post.mainImage.alt ?? ""}
              fill
              priority
              sizes="(min-width: 1024px) 896px, 100vw"
              {...(post.mainImage.lqip ? { placeholder: "blur" as const, blurDataURL: post.mainImage.lqip } : {})}
            />
          </div>
        </div>
      </div>}

      <div className={cn(FRAME, "px-6 pt-12 pb-20 md:px-8")}>
        <div id="article-body" className="mx-auto w-full min-w-0 max-w-[40rem]">
          {post.excerpt && <p className="mb-2 text-lg leading-relaxed text-muted-foreground">{post.excerpt}</p>}
          <ArticleBody body={body} />
        </div>
      </div>

      {/* Contents and sign-up cards float over the frame's side lines on wide screens, once the reader reaches the body. */}
      <ArticleRails
        bodyId="article-body"
        left={headings.length > 0 ? <aside aria-label="Table of contents"><ArticleToc headings={headings} /></aside> : undefined}
        right={<aside aria-label="Get started with Culio" className="rounded-xl border border-border bg-card p-5 text-center shadow-[0_1px_2px_rgb(0_0_0/.04)] 2xl:p-6">
          <Eyebrow icon={IconSquareArrowRightFilled} className="mx-auto">Get started</Eyebrow>
          <h2 className="mt-4 text-2xl font-medium leading-tight tracking-[-.03em]">Ready to get booked?</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">Culio answers enquiries and books appointments on WhatsApp and SMS. <span className="text-foreground">Free for {TRIAL_DAYS} days, no card needed.</span></p>
          <div className="mt-5 flex flex-col gap-2">
            <Button nativeButton={false} render={<Link href={appHref("/sign-up")} />}>Start for free</Button>
            <Button nativeButton={false} variant="secondary" render={<Link href="/pricing" />}>See pricing</Button>
          </div>
        </aside>}
      />
    </article>

    <GetStarted />

    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
  </div>;
}
