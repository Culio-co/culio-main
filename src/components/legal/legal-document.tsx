import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { Eyebrow, FRAME } from "@/components/marketing/section-kit"
import { cn } from "@/lib/utils"

import { LEGAL_DOCS, getLegalDoc, legalHref, type LegalSlug } from "./legal-docs"

export interface LegalSection {
    id: string
    title: string
    content: ReactNode
}

/** A bordered table for lists of providers, cookies, credits and the like. */
export function LegalTable({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption?: string }) {
    return (
        <div className="my-2 overflow-x-auto rounded-xl border border-border bg-card shadow-[0_1px_2px_rgb(0_0_0/.04)] [scrollbar-width:thin]">
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm leading-relaxed [overflow-wrap:normal]">
                {caption && <caption className="sr-only">{caption}</caption>}
                <thead className="bg-muted/50">
                    <tr>
                        {head.map((cell) => (
                            <th
                                key={cell}
                                scope="col"
                                className="px-4 py-3 text-xs font-medium whitespace-nowrap uppercase tracking-[.06em] text-muted-foreground"
                            >
                                {cell}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr key={index} className="border-t border-dashed border-border align-top">
                            {row.map((cell, cellIndex) => (
                                <td
                                    key={cellIndex}
                                    className={cn("px-4 py-3", cellIndex === 0 ? "font-medium whitespace-nowrap text-foreground" : "text-muted-foreground")}
                                >
                                    {cell}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

/** Previous and next documents, listed like the blog's "More articles". */
function DocumentPager({ active }: { active: LegalSlug }) {
    const index = LEGAL_DOCS.findIndex((doc) => doc.slug === active)
    const links = [
        { doc: LEGAL_DOCS[index - 1], label: "Previous" },
        { doc: LEGAL_DOCS[index + 1], label: "Next" },
    ].filter((link) => link.doc)
    return (
        <nav aria-labelledby="legal-more-title" className="mt-16">
            <h2 id="legal-more-title" className="text-base font-medium">
                More legal documents
            </h2>
            <ul className="mt-4 divide-y divide-dashed divide-border border-y border-dashed border-border">
                {links.map(({ doc, label }) => (
                    <li key={doc.slug}>
                        <Link href={legalHref(doc.slug)} className="group flex items-center justify-between gap-4 py-4">
                            <span className="min-w-0">
                                <span className="block text-[.9375rem] leading-snug group-hover:text-primary">{doc.title}</span>
                                <span className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                                    {label === "Previous" && <IconArrowLeft aria-hidden="true" className="size-3" />}
                                    {label} · Updated {doc.updated}
                                </span>
                            </span>
                            <IconArrowRight
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                            />
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    )
}

interface LegalDocumentProps {
    slug: LegalSlug
    intro: ReactNode
    sections: LegalSection[]
}

/**
 * A /legal/* document, laid out like a blog article: a left-aligned header over a centred text column. The Get started section and the footer follow from the /legal layout.
 */
export function LegalDocument({ slug, intro, sections }: LegalDocumentProps) {
    const doc = getLegalDoc(slug)

    return (
        <div className="w-full overflow-x-clip">
            <article className="select-text">
                {/* Header lines up with the text column below it, left-aligned like the rest of the page. */}
                <header className={cn(FRAME, "px-6 pt-14 pb-4 md:px-8 lg:pt-20")}>
                    <div className="mx-auto w-full max-w-[40rem]">
                        <Eyebrow icon={doc.icon} open>{doc.audience === "customers" ? "For Culio customers" : "Legal"}</Eyebrow>
                        <h1 className="mt-4 text-4xl font-medium tracking-tighter text-balance md:text-5xl">{doc.title}</h1>
                        <div className="mt-5 text-lg leading-relaxed text-pretty text-muted-foreground">{intro}</div>
                        <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                            <span>
                                Last updated <time className="text-foreground">{doc.updated}</time>
                            </span>
                            <span aria-hidden="true" className="size-1 rounded-full bg-border max-sm:hidden" />
                            <span>{doc.audience === "customers" ? "Applies to Culio customers" : "Applies to everyone"}</span>
                        </p>
                    </div>
                </header>

                {/* As on the blog: the text sits in a centred column inside the site frame. */}
                <div className={cn(FRAME, "flow-root px-6 pb-20 md:px-8")}>
                    <div className="mx-auto w-full min-w-0 max-w-[40rem]">
                        {/* Body type matches the blog article: 16px at 1.85 line height, h2s at 1.75rem. */}
                        <div
                            className="min-w-0 text-base leading-[1.85] [overflow-wrap:anywhere]
                                       [&_a]:text-[#ba4c20] [&_a]:underline [&_a]:underline-offset-3
                                       [&_h3]:mt-[1.4em] [&_h3]:mb-[.5em] [&_h3]:text-[1.3rem] [&_h3]:font-medium [&_h3]:leading-[1.4]
                                       [&_li]:my-[.4em]
                                       [&_ol]:my-[1em] [&_ol]:list-decimal [&_ol]:pl-[1.6em]
                                       [&_p]:my-[1.2em]
                                       [&_strong]:font-medium
                                       [&_ul]:my-[1em] [&_ul]:list-disc [&_ul]:pl-[1.6em]"
                        >
                            {sections.map((section, index) => (
                                <section key={section.id} aria-labelledby={section.id}>
                                    <h2
                                        id={section.id}
                                        className="mt-[1.6em] mb-[.6em] scroll-mt-25 text-[1.75rem] font-medium leading-[1.3] tracking-[-.03em]"
                                    >
                                        <span className="text-muted-foreground">{index + 1}.</span> {section.title}
                                    </h2>
                                    {section.content}
                                </section>
                            ))}
                        </div>

                        <DocumentPager active={slug} />
                    </div>
                </div>
            </article>
        </div>
    )
}
