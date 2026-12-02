import Link from "next/link"

import { ArrowSwap } from "@/components/common/arrow-swap"
import { BookDemoButton } from "@/components/marketing/book-demo-button"
import { Eyebrow, FRAME, type MarketingIcon } from "@/components/marketing/section-kit"
import { hrefOf } from "@/components/marketing/topics"
import type { TopicSection } from "@/components/marketing/topics/types"
import { Button } from "@/components/ui/button"
import { appHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"
import { GetStarted } from "@/sections/get-started"

/*
 * The /use-cases index: a hero, then one card per page in the section, styled after the
 * industries strip on the home page (duotone icon, orange bar and arrow on hover).
 */

export function TopicHub({ icon, kind, title, accent, description, section }: { icon: MarketingIcon; kind: string; title: string; accent: string; description: string; section: TopicSection }) {
    return (
        <div className="w-screen overflow-x-clip">
            <section aria-labelledby="hub-title">
                <div className={cn(FRAME, "flex flex-col items-center px-6 pt-20 pb-16 text-center md:pt-28 md:pb-20")}>
                    <Eyebrow icon={icon}>{kind}</Eyebrow>
                    <h1 id="hub-title" className="mt-4 max-w-3xl text-4xl md:text-5xl font-medium tracking-tight text-balance">
                        {title} <span className="text-primary">{accent}</span>
                    </h1>
                    <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">{description}</p>
                    <div className="mt-8 flex flex-wrap justify-center gap-3 max-sm:w-full max-sm:flex-col max-sm:gap-2.5">
                        <Button nativeButton={false} render={<Link href={appHref("/sign-up")} />} className="h-9.75 max-sm:w-full">
                            Start for free
                        </Button>
                        <BookDemoButton className="max-sm:w-full" />
                    </div>
                </div>
            </section>

            <section aria-label={kind} className="border-t border-dashed border-border">
                {/* Every card draws its right and bottom rule; the grid overhangs by 1px and the frame clips it, so the outer edges stay single. */}
                <div className={cn(FRAME, "overflow-hidden")}>
                    <ul className="-mr-px -mb-px grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                        {section.topics.map(topic => (
                            <li key={topic.slug} className="border-r border-b border-dashed border-border">
                                <Link
                                    href={hrefOf(section, topic)}
                                    className="group/card group/arrow relative flex h-full min-h-48 flex-col gap-6 px-5 py-6 transition-colors duration-200 hover:bg-muted/40 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-56 md:px-7 md:py-8"
                                >
                                    <span className="flex items-start justify-between">
                                        <topic.icon aria-hidden="true" className="size-6 text-primary lg:size-8" />
                                        {/* Hidden until hover, then it fades in and plays the navbar's arrow swap. */}
                                        <span className="opacity-0 transition-opacity duration-300 group-hover/card:opacity-100 group-focus-visible/card:opacity-100">
                                            <ArrowSwap className="text-primary" />
                                        </span>
                                    </span>
                                    <span className="mt-auto">
                                        <span className="block text-lg font-medium tracking-tight">{topic.name}</span>
                                        {/* Two lines tall (three on phones), so names line up across a row. */}
                                        <span className="mt-1.5 block min-h-[3lh] text-sm sm:line-clamp-2 sm:min-h-[2lh] leading-relaxed text-muted-foreground">
                                            {topic.summary ?? `${topic.title} ${topic.accent}`}
                                        </span>
                                    </span>
                                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform duration-300 ease-out group-hover/card:scale-x-100" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <GetStarted />
        </div>
    )
}
