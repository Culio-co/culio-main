import { IconChecks, IconListNumbers, IconMessageCircleFilled } from "@tabler/icons-react"
import Link from "next/link"

import { BookDemoButton } from "@/components/marketing/book-demo-button"
import { FaqSection } from "@/components/marketing/faq-section"
import { ProductHeroScene } from "@/components/marketing/product-hero-scene"
import { ProductSteps } from "@/components/marketing/product-steps"
import { Eyebrow, FRAME, type MarketingIcon } from "@/components/marketing/section-kit"
import type { Topic } from "@/components/marketing/topics/types"
import { Button } from "@/components/ui/button"
import { appHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"
import { GetStarted } from "@/sections/get-started"

import { renderMessage } from "../../../convex/lib/render"
import { systemTemplate } from "../../../convex/templates/system"

/* Shared layout for product, channel, industry and job pages. Content comes from `topics/*`. */

const signUpHref = appHref("/sign-up")

/** A topic name mid-sentence: "Shared inbox" becomes "shared inbox", but acronyms and brands ("AI", "WhatsApp") keep their capitals. */
function inSentence(name: string) {
    return /^(AI|SMS|QR|WhatsApp|Instagram)\b/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1)
}

/** Label on the left, title and line on the right: the FAQ header arrangement. */
function SplitHeader({ icon, label, title, description }: { icon: MarketingIcon; label: string; title: React.ReactNode; description?: string }) {
    return (
        <header className="grid content-start gap-7 px-5 pt-10 pb-12 sm:px-8 md:grid-cols-[44%_minmax(0,1fr)] md:gap-0 md:px-0 md:pt-17 md:pb-14">
            <Eyebrow icon={icon} open className="self-start md:mt-2 md:ml-8 lg:ml-12">
                {label}
            </Eyebrow>
            <div className="min-w-0 md:px-8 lg:px-12">
                <h2 className="text-4xl font-medium tracking-tight text-balance md:text-5xl">{title}</h2>
                {description && <p className="mt-4 max-w-80 text-base text-muted-foreground">{description}</p>}
            </div>
        </header>
    )
}

function TemplateCard({ systemKey, business }: { systemKey: string; business: string }) {
    const template = systemTemplate(systemKey)
    if (!template) return null
    const body = renderMessage(template.body, { first_name: "Ama", business_name: business, city: "Accra" })

    return (
        <li className="flex flex-col gap-4 border-b border-dashed border-border px-5 py-7 sm:px-8 md:border-r md:[&:nth-child(2n)]:border-r-0 lg:[&:nth-child(2n)]:border-r lg:[&:nth-child(3n)]:border-r-0">
            <div>
                <p className="text-base font-medium">{template.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{template.bestFor}</p>
            </div>
            {/* As the customer sees it: an incoming WhatsApp message. */}
            <div className="mt-auto rounded-[20px] rounded-bl-md bg-muted px-4 py-2.5 text-[15px] leading-snug">
                {body}
                {template.footer && <span className="mt-1 block text-xs text-muted-foreground">{template.footer}</span>}
                <span className="mt-0.5 flex items-center justify-end gap-0.5 text-[11px] text-muted-foreground">
                    10:24
                    <IconChecks aria-hidden="true" className="size-4 text-primary" stroke={2} />
                </span>
            </div>
        </li>
    )
}

export function TopicPage({ kind, topic }: { kind: string; topic: Topic }) {
    const templates = topic.templates?.filter(key => systemTemplate(key)) ?? []
    // Product and channel pages get illustrations: a scene under the hero and a tabbed, illustrated How it works.
    const illustrated = kind === "Product" || kind === "Channel"

    return (
        <div className="w-screen overflow-x-clip">
            {/* Hero */}
            <section aria-labelledby="topic-title">
                <div className={cn(FRAME, "flex flex-col items-center px-6 pt-20 text-center md:pt-28", illustrated ? "pb-2 md:pb-4" : "pb-16 md:pb-20")}>
                    <Eyebrow icon={topic.icon}>{kind}</Eyebrow>
                    <h1 id="topic-title" className="mt-4 max-w-2xl text-4xl md:text-5xl font-medium tracking-tight text-balance">
                        {topic.title} <span className="text-primary">{topic.accent}</span>
                    </h1>
                    <p className="mt-4 max-w-xl text-base leading-relaxed text-balance text-muted-foreground">{topic.description}</p>
                    <div className="mt-8 flex flex-wrap justify-center gap-3 max-sm:w-full max-sm:flex-col max-sm:gap-2.5">
                        <Button nativeButton={false} render={<Link href={signUpHref} />} className="h-9.75 max-sm:w-full">
                            Start for free
                        </Button>
                        <BookDemoButton className="max-sm:w-full" />
                    </div>
                </div>
            </section>

            {/* Highlights */}
            {/* On illustrated pages the scene runs straight on from the hero, with no rule between them. */}
            <section aria-label={`${topic.name} highlights`} className={cn(!illustrated && "border-t border-dashed border-border")}>
                <div className={FRAME}>
                    {illustrated && <ProductHeroScene slug={topic.slug} />}
                    <ul className="grid md:grid-cols-3">
                        {topic.highlights.map(({ icon: Icon, title, body }) => (
                            <li key={title} className="border-b border-dashed border-border px-6 py-7 last:border-b-0 md:border-r md:border-b-0 md:px-8 md:last:border-r-0">
                                <h2 className="flex items-center gap-2.5 text-base font-medium tracking-tight">
                                    {/* Illustrated pages lead with the scene above, so their highlights go without icons. */}
                                    {!illustrated && <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />}
                                    {title}
                                </h2>
                                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{body}</p>
                            </li>
                        ))}
                    </ul>
                </div>
                {topic.plan && (
                    <div className="border-t border-dashed border-border">
                        <p className={cn(FRAME, "px-6 py-4 text-center text-sm text-muted-foreground md:px-8")}>
                            {topic.plan}{" "}
                            <Link href="/pricing#compare" className="font-medium text-foreground underline-offset-4 hover:underline">
                                Compare plans
                            </Link>
                        </p>
                    </div>
                )}
            </section>

            {/* How it works */}
            <section aria-label="How it works" className="border-t border-dashed border-border">
                <div className={FRAME}>
                    {/* Centred, so it sits square over the full-width steps below. */}
                    <header className="flex flex-col items-center px-6 pt-14 pb-12 text-center md:pt-20 md:pb-14">
                        <Eyebrow icon={IconListNumbers}>How it works</Eyebrow>
                        <h2 className="mt-4 text-4xl font-medium tracking-tight text-balance md:text-5xl">
                            Three steps <span className="text-primary">to get going</span>
                        </h2>
                        <p className="mt-4 max-w-lg text-base text-muted-foreground">What getting started looks like, from setup to your first results.</p>
                    </header>
                    {illustrated ? (
                        <ProductSteps slug={topic.slug} steps={topic.steps} />
                    ) : (
                        <ol className="grid border-t border-dashed border-border md:grid-cols-3">
                            {topic.steps.map((step, index) => (
                                <li key={step.title} className="flex flex-col gap-3 border-b border-dashed border-border px-6 py-8 last:border-b-0 md:border-r md:border-b-0 md:px-8 md:last:border-r-0">
                                    <span className="font-mono text-sm text-primary tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                                    <h3 className="text-lg font-medium tracking-tight">{step.title}</h3>
                                    <p className="text-[15px] leading-relaxed text-muted-foreground">{step.body}</p>
                                </li>
                            ))}
                        </ol>
                    )}
                </div>
            </section>

            {/* Starter templates */}
            {templates.length > 0 && (
                <section aria-label="Starter templates" className="border-t border-dashed border-border">
                    <div className={FRAME}>
                        <SplitHeader
                            icon={IconMessageCircleFilled}
                            label="Starter templates"
                            title={<>Messages <span className="text-primary">ready to send</span></>}
                            description="Each workspace starts with these from Culio's template library. Edit the wording, then send."
                        />
                        <ul className="-mb-px grid border-t border-dashed border-border md:grid-cols-2 lg:grid-cols-3">
                            {templates.map(key => (
                                <TemplateCard key={key} systemKey={key} business={topic.business ?? "your business"} />
                            ))}
                        </ul>
                    </div>
                </section>
            )}

            {topic.faqs.length > 0 && (
                <FaqSection
                    groups={[{ id: topic.slug, title: topic.name, items: topic.faqs }]}
                    description={`Common questions about ${inSentence(topic.name)} in Culio.`}
                    descriptionClassName="max-w-none"
                />
            )}
            <GetStarted />
        </div>
    )
}
