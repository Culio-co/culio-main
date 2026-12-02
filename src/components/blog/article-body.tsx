import Image from "next/image";
import { PortableText, type PortableTextBlock, type PortableTextComponents } from "@portabletext/react";
import { urlFor } from "@/sanity/image";
import type { SanityImage } from "@/sanity/types";

type Heading = { id: string; title: string; subheading: boolean };

const headingId = (key: string | undefined) => `section-${key ?? "untitled"}`;

/** The article's h2/h3 headings, for the "On this page" list. */
export function articleHeadings(body: PortableTextBlock[]): Heading[] {
  return body.flatMap(block => {
    if (block._type !== "block" || (block.style !== "h2" && block.style !== "h3")) return [];
    const title = (block.children ?? []).map(child => ("text" in child && typeof child.text === "string" ? child.text : "")).join("").trim();
    return title ? [{ id: headingId(block._key), title, subheading: block.style === "h3" }] : [];
  });
}

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p className="my-[1.2em]">{children}</p>,
    h2: ({ children, value }) => <h2 id={headingId(value._key)} className="mt-[1.6em] mb-[.6em] scroll-mt-25 text-[1.75rem] font-medium leading-[1.3] tracking-[-.03em]">{children}</h2>,
    h3: ({ children, value }) => <h3 id={headingId(value._key)} className="mt-[1.4em] mb-[.5em] scroll-mt-25 text-[1.3rem] font-medium leading-[1.4]">{children}</h3>,
    blockquote: ({ children }) => <blockquote className="my-[1.6em] rounded-r-lg border-l-3 border-primary bg-primary/6 px-5 py-4 leading-[1.75] text-foreground/85 md:px-6">{children}</blockquote>,
  },
  list: {
    bullet: ({ children }) => <ul className="my-[1em] list-disc pl-[1.6em]">{children}</ul>,
    number: ({ children }) => <ol className="my-[1em] list-decimal pl-[1.6em]">{children}</ol>,
  },
  listItem: ({ children }) => <li className="my-[.4em]">{children}</li>,
  marks: {
    strong: ({ children }) => <strong className="font-medium text-foreground">{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    underline: ({ children }) => <u>{children}</u>,
    "strike-through": ({ children }) => <s>{children}</s>,
    code: ({ children }) => <code className="text-[.875em]">{children}</code>,
    link: ({ children, value }) => {
      const href = typeof value?.href === "string" ? value.href : "#";
      const external = /^https?:\/\//.test(href) && !href.startsWith("https://culio.co");
      return <a href={href} className="text-[#ba4c20] underline underline-offset-3" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{children}</a>;
    },
  },
  types: {
    image: ({ value }: { value: SanityImage }) => {
      if (!value.asset) return null;
      const width = value.dimensions?.width ?? 1520;
      const height = value.dimensions?.height ?? 855;
      return <figure className="my-[2em]">
        <Image
          className="h-auto max-w-full rounded-[10px]"
          src={urlFor(value).width(Math.min(width, 1520)).url()}
          alt={value.alt ?? ""}
          width={width}
          height={height}
          sizes="(min-width: 1024px) 760px, 100vw"
          {...(value.lqip ? { placeholder: "blur" as const, blurDataURL: value.lqip } : {})}
        />
        {value.caption && <figcaption className="mt-2 text-sm text-muted-foreground">{value.caption}</figcaption>}
      </figure>;
    },
  },
};

/** Renders a Sanity Portable Text article body as React elements (no raw HTML). */
export function ArticleBody({ body }: { body: PortableTextBlock[] }) {
  return <div className="min-w-0 text-base leading-[1.85] [overflow-wrap:anywhere] select-text">
    <PortableText value={body} components={components} />
  </div>;
}
