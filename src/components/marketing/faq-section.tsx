"use client"

import { Accordion } from "@base-ui/react/accordion"
import { IconChevronDown, IconMessageCircleFilled } from "@tabler/icons-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { MarketingDither } from "@/components/common/marketing-dither"

/*
 * The FAQ block shared by /pricing and the home page: a dithered header, then each
 * group of questions as a labelled column beside its accordion.
 */

export type FaqItem = {
    id: string
    question: string
    answer: string
    link?: { label: string; href: string }
}

export type FaqGroup = { id: string; title: string; items: FaqItem[] }

export function FaqSection({ groups, description }: { groups: FaqGroup[]; description: ReactNode }) {
    return (
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-18 border-t border-dashed border-border">
            <div className="mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                <header className="relative isolate grid min-h-64 content-start gap-7 overflow-hidden border-b border-dashed border-border bg-background px-5 pt-10 pb-14 sm:px-8 md:min-h-74 md:grid-cols-[44%_minmax(0,1fr)] md:gap-0 md:px-0 md:pt-17">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-full md:block mask-[linear-gradient(to_bottom,black_50%,transparent_78%)] md:w-3/5 md:mask-intersect md:mask-[linear-gradient(to_right,transparent,black_58%),linear-gradient(to_bottom,black_58%,transparent_78%)]">
                        <MarketingDither className="opacity-15" />
                    </div>
                    <div className="flex w-fit items-center gap-2.5 self-start border-b border-dashed border-border pb-3 text-sm font-medium md:ml-8 md:mt-2 lg:ml-12">
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"//"}</span>
                        <IconMessageCircleFilled aria-hidden="true" className="size-5 shrink-0 text-primary" />
                        FAQ
                    </div>
                    <div className="min-w-0 md:px-8 lg:px-12">
                        <h2 id="faq-title"
                            className="text-4xl md:text-5xl font-medium tracking-tight text-balance"
                        >
                            Frequently
                            <br />
                            {"asked "}
                            <span className="text-primary">questions</span>
                        </h2>
                        <p className="mt-4 max-w-72 text-muted-foreground text-base">
                            {description}
                        </p>
                    </div>
                </header>

                {groups.map(({ id, title, items }) => (
                    <section key={id} aria-labelledby={`faq-${id}-title`} className="grid border-b border-dashed border-border last:border-b-0 md:grid-cols-[44%_minmax(0,1fr)]">
                        <div className="sticky top-16 z-10 self-start border-b border-dashed border-border px-5 py-4 sm:px-8 md:static md:self-stretch md:border-r md:border-b-0 bg-background md:p-0">
                            <h3 id={`faq-${id}-title`} className="text-base font-medium tracking-tight md:sticky md:top-17 md:bg-background md:px-8 md:py-5 md:text-lg lg:px-12">
                                {title}
                            </h3>
                        </div>
                        <Accordion.Root className="min-w-0 bg-background">
                            {items.map(({ id, question, answer, link }) => (
                                <Accordion.Item key={id} value={id} className="border-b border-dashed border-border last:border-b-0">
                                    <Accordion.Header render={<h4 />}>
                                        <Accordion.Trigger className="group relative flex min-h-16 w-full scroll-mt-32 cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm leading-snug font-medium hover:bg-muted/70 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-8 sm:text-base md:scroll-mt-22 lg:px-12">
                                            <span>{question}</span>
                                            <IconChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-aria-expanded:rotate-180 motion-reduce:transition-none" />
                                        </Accordion.Trigger>
                                    </Accordion.Header>
                                    <Accordion.Panel className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-250 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
                                        <p className="max-w-xl px-5 pt-1 pb-5 text-sm leading-relaxed text-muted-foreground sm:px-8 lg:px-12">
                                            {answer}
                                            {link && (
                                                <>
                                                    {" "}
                                                    <Link href={link.href} className="rounded-xs font-medium text-primary underline decoration-primary/40 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                                                        {link.label}
                                                    </Link>
                                                </>
                                            )}
                                        </p>
                                    </Accordion.Panel>
                                </Accordion.Item>
                            ))}
                        </Accordion.Root>
                    </section>
                ))}
            </div>
        </section>
    )
}
