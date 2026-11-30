import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody, articleHeadings } from "@/components/blog/article-body";
import { PostByline } from "@/components/blog/post-byline";
import { urlFor } from "@/sanity/image";
import { getPost } from "@/sanity/posts";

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
  return <div className="mx-auto max-w-290 px-6 py-12 lg:px-8 2xl:max-w-292 3xl:max-w-312">
    <Link href="/blog" className="text-sm text-muted-foreground hover:text-primary">The Culio Blog</Link>
    <article className="py-10 select-text">
      {post.category && <p className="m-0 text-[.8125rem] uppercase tracking-[.09em] text-[#be4b1c]">{post.category}</p>}
      <h1 className="mt-3.5 mb-6 text-[clamp(2rem,5vw,3.5rem)] font-medium leading-[1.1] tracking-[-.05em] [overflow-wrap:anywhere]">{post.title}</h1>
      {post.excerpt && <p className="mb-5 text-lg leading-[1.65] opacity-70">{post.excerpt}</p>}
      <PostByline author={post.author} publishedAt={post.publishedAt} size="lg" className="mb-9" />
      {coverUrl && post.mainImage && <div className="relative mb-10 aspect-video overflow-hidden rounded-xl">
        <Image
          className="object-cover"
          src={coverUrl}
          alt={post.mainImage.alt ?? ""}
          fill
          priority
          sizes="(min-width: 1160px) 1100px, 100vw"
          {...(post.mainImage.lqip ? { placeholder: "blur" as const, blurDataURL: post.mainImage.lqip } : {})}
        />
      </div>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,760px)_minmax(220px,270px)] lg:items-start lg:gap-x-11">
        <aside className="row-start-1 lg:sticky lg:top-25 lg:col-start-2 lg:max-h-[calc(100dvh-116px)] lg:overflow-y-auto" aria-label="Article resources">
          {headings.length > 0 && <nav className="mb-6" aria-labelledby="article-contents-title">
            <h2 id="article-contents-title" className="border-b border-dashed border-edge pb-3 text-xs uppercase tracking-[.08em] text-primary">On this page</h2>
            <ul className="mt-2.5 max-h-[min(30vh,240px)] overflow-y-auto border-s border-dashed border-edge">{headings.map(heading => <li key={heading.id}>
              <a href={`#${heading.id}`} className={`block py-1.5 pe-3 text-sm leading-[1.45] text-muted-foreground [overflow-wrap:anywhere] hover:text-primary focus-visible:text-primary ${heading.subheading ? "ps-6" : "ps-3"}`}>{heading.title}</a>
            </li>)}</ul>
          </nav>}
          <section className="rounded-xl border border-dashed border-edge bg-card p-5.5">
            <h2 className="text-xl font-semibold leading-tight tracking-[-.035em]">Keep up with customer enquiries</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">See how Culio helps your business answer questions and turn conversations into sales.</p>
            <Link href="/" className="mt-4 inline-flex items-center gap-2 rounded-[7px] bg-primary px-3.25 py-2.25 text-sm font-semibold text-[#21140c]">Learn more</Link>
          </section>
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1"><ArticleBody body={body} /></div>
      </div>
    </article>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
  </div>;
}
