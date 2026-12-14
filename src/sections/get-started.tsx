"use client";

import { MarketingDither } from "@/components/common/marketing-dither";
import { Button } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { CHRISTMAS_DISCOUNT_PERCENT } from "@/lib/activation-currency";
import { ChatThread, LEFT, RIGHT } from "@/components/get-started/chat-thread";
import { IconArrowRight } from "@tabler/icons-react";
import { useInView, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRef } from "react";
import { TRIAL_DAYS } from "../../convex/lib/plans";

const signUpHref = appHref("/sign-up");

/* ---------- Layout ---------- */

/**
 * The preview strip under the copy: a dashed grid that fades at its edges, with the
 * two threads side by side. Hidden on phones, which keep just the copy.
 */
function PreviewStage({ playing }: { playing: boolean }) {
    return (
        <div className="relative hidden h-104 w-full border-t border-dashed border-border md:block">
            <div aria-hidden="true" className="absolute inset-0 grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] content-start overflow-hidden mask-radial-from-35% mask-radial-to-80% mask-radial-at-top">
                {Array.from({ length: 48 }, (_, index) => (
                    <div key={index} className="relative aspect-square border-r border-b border-dashed border-border">
                        <span className="absolute -right-0.5 -bottom-0.5 size-1 rounded-full bg-border" />
                    </div>
                ))}
            </div>
            <div className="relative flex h-full items-start justify-center gap-8 pt-10 lg:gap-20">
                <ChatThread conversations={LEFT} playing={playing} delay={300} />
                <ChatThread conversations={RIGHT} playing={playing} delay={2200} />
            </div>
        </div>
    );
}

export function GetStarted() {
    const root = useRef<HTMLDivElement>(null);
    // Start the threads the first time the section is seen and leave them running, so scrolling
    // away and back doesn't reset them to the first message.
    const inView = useInView(root, { amount: 0.3, once: true });
    const reduced = useReducedMotion();
    const playing = inView && !reduced;

    return (
        <section id="get-started" aria-labelledby="get-started-heading" className="overflow-clip">
            <div
                ref={root}
                className="relative isolate mx-auto flex w-full max-w-[calc(100%-2rem)] flex-col items-center border-x border-t border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312"
            >
                <div className="relative isolate flex w-full flex-col items-center px-6 pt-20 pb-20 text-center md:pt-24 md:pb-16">
                    {/* The dither frames the copy: an oval mask keeps it off the heading, text and buttons. Hidden on phones, where it reads as a different section colour. */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -z-10 hidden [mask-image:radial-gradient(ellipse_42%_48%_at_50%_52%,transparent_70%,black_100%)] md:block"
                    >
                        <MarketingDither className="opacity-15" />
                    </div>

                    <p className="flex w-fit items-center gap-2.5 border-b border-dashed border-border pb-3 text-sm font-medium">
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"//"}</span>
                        <span aria-hidden="true" className="grid size-5 place-items-center rounded-[5px] bg-primary text-primary-foreground">
                            <IconArrowRight className="size-3.5" stroke={2.5} />
                        </span>
                        Get started
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"\\\\"}</span>
                    </p>

                    <h2 id="get-started-heading" className="mt-4 text-3xl font-medium tracking-tighter whitespace-nowrap text-foreground sm:text-4xl lg:text-5xl">
                        Ready to get booked?
                    </h2>
                    <p className="mt-4 max-w-lg text-base leading-relaxed text-balance text-muted-foreground">
                        Culio answers enquiries and books appointments on WhatsApp and SMS.{" "}
                        <span className="text-foreground">Free for {TRIAL_DAYS} days, no card required.</span>
                    </p>

                    <div className="mt-8 flex w-full max-w-xs flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
                        <Button nativeButton={false} render={<Link href={signUpHref} />}>
                            Start for free
                        </Button>
                        <Button nativeButton={false} variant="secondary" render={<Link href="/pricing" />} className="h-9">
                            Christmas pricing · {CHRISTMAS_DISCOUNT_PERCENT}% off Core
                        </Button>
                    </div>
                </div>

                <PreviewStage playing={playing} />
            </div>
        </section>
    );
}
