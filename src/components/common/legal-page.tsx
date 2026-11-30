import { SlashSeparator } from "@/components/common/slash-separator"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import type { ReactNode } from "react"

export interface LegalSection {
    id: string
    title: string
    content: ReactNode
}

interface LegalPageProps {
    badge: string
    title: string
    lastUpdated: string
    intro: ReactNode
    sections: LegalSection[]
}

export const LegalPage = ({ badge, title, lastUpdated, intro, sections }: LegalPageProps) => {
    return (
        <div className="w-screen overflow-x-hidden">
            <SlashSeparator />
            <section className="flex flex-col px-2">
                <div className="screen-line-before screen-line-after relative mx-auto flex w-full flex-col border-x border-dashed border-edge md:max-w-3xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-260">
                    <header className="flex flex-col items-start border-b border-dashed border-edge px-4 pt-16 pb-10 md:px-8 lg:pt-20">
                        <Badge>
                            <aside className="mr-1 aspect-square size-2 bg-primary md:size-2.5" />
                            {badge}
                        </Badge>
                        <h1 className="mt-4 text-[40px] leading-[1.1] tracking-tighter lg:text-6xl">
                            {title}
                        </h1>
                        <p className="mt-3 font-mono text-xs uppercase text-muted-foreground">
                            Last updated: {lastUpdated}
                        </p>
                    </header>

                    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr]">
                        <nav
                            aria-label="On this page"
                            className="hidden border-r border-dashed border-edge px-4 py-10 lg:block"
                        >
                            <div className="sticky top-28">
                                <p className="mb-3 font-mono text-xs uppercase text-muted-foreground">
                                    On this page
                                </p>
                                <ol className="flex flex-col gap-2 text-sm tracking-tight">
                                    {sections.map((section, index) => (
                                        <li key={section.id}>
                                            <Link
                                                href={`#${section.id}`}
                                                className="text-muted-foreground transition-colors hover:text-primary"
                                            >
                                                {index + 1}. {section.title}
                                            </Link>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        </nav>

                        <article
                            className="max-w-3xl px-4 py-10 md:px-8
                                       [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4
                                       [&_li]:marker:text-primary
                                       [&_strong]:font-medium [&_strong]:text-foreground
                                       [&_ul]:flex [&_ul]:list-[square] [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5"
                        >
                            <div className="text-base tracking-tight text-muted-foreground">
                                {intro}
                            </div>

                            {sections.map((section, index) => (
                                <section
                                    key={section.id}
                                    id={section.id}
                                    className="scroll-mt-28 border-t border-dashed border-edge pt-8 mt-8 first-of-type:mt-10"
                                >
                                    <h2 className="text-2xl font-medium tracking-tighter text-foreground">
                                        {index + 1}. {section.title}
                                    </h2>
                                    <div className="mt-4 flex flex-col gap-4 text-sm leading-relaxed tracking-tight text-muted-foreground md:text-base">
                                        {section.content}
                                    </div>
                                </section>
                            ))}
                        </article>
                    </div>
                </div>
            </section>
        </div>
    )
}
