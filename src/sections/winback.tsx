"use client";

import { Eyebrow, FRAME, SECTION_TITLE } from "@/components/marketing/section-kit";
import { Button } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { cn } from "@/lib/utils";
import { IconCheck, IconFilter, IconGiftFilled } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";

// Sample figures for the layout; replace them with real campaign results.
const FUNNEL: { label: string; value: number; width: string }[] = [
    { label: "Sent", value: 124, width: "w-full" },
    { label: "Delivered", value: 120, width: "w-[97%]" },
    { label: "Read", value: 96, width: "w-[77%]" },
    { label: "Replied", value: 39, width: "w-[31%]" },
    { label: "Booked", value: 23, width: "w-[19%]" },
];

const POINTS = [
    "Find everyone who hasn't visited in 30, 60 or 90 days",
    "Send a warm offer on WhatsApp, with SMS for the rest",
    "Replies land in your inbox, ready to book",
];

export function Winback() {
    const reduced = useReducedMotion();
    return (
        <section id="winback" aria-labelledby="winback-heading" className="overflow-clip">
            <div className={cn(FRAME, "grid border-t lg:grid-cols-2")}>
                <div className="px-6 py-20 sm:px-10 lg:py-24">
                    <Eyebrow icon={IconGiftFilled}>Win back</Eyebrow>
                    <h2 id="winback-heading" className={cn(SECTION_TITLE, "mt-4")}>
                        Bring quiet customers back
                    </h2>
                    <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
                        Your best new customers are the ones you already had. Culio spots who has gone quiet and invites them back.
                    </p>
                    <ul className="mt-8 space-y-3">
                        {POINTS.map((point) => (
                            <li key={point} className="flex items-start gap-3 text-[15px]">
                                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
                                    <IconCheck aria-hidden="true" className="size-3.5" stroke={2.5} />
                                </span>
                                {point}
                            </li>
                        ))}
                    </ul>
                    <Button nativeButton={false} render={<Link href={appHref("/sign-up")} />} className="mt-9">
                        Start a winback
                    </Button>
                </div>

                <div className="flex items-center justify-center border-t border-dashed border-border bg-muted/30 px-6 py-16 sm:px-10 lg:border-t-0 lg:border-l">
                    <motion.div
                        initial={reduced ? false : "hidden"}
                        whileInView="show"
                        viewport={{ once: true, amount: 0.5 }}
                        className="w-full max-w-md rounded-2xl border border-border bg-background p-5"
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-[15px] font-medium">We miss you · 15% off</p>
                                <p className="text-xs text-muted-foreground">Sent Tuesday at 11:00</p>
                            </div>
                            <span className="flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                                <IconFilter aria-hidden="true" className="size-3.5" stroke={1.8} />
                                Inactive 60+ days
                            </span>
                        </div>
                        <ol className="mt-6 space-y-3">
                            {FUNNEL.map(({ label, value, width }, index) => (
                                <li key={label} className="grid grid-cols-[5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                                    <span className="text-muted-foreground">{label}</span>
                                    <span className="h-7 overflow-hidden rounded-md bg-muted">
                                        <motion.span
                                            variants={{
                                                hidden: { scaleX: 0 },
                                                show: { scaleX: 1, transition: { type: "spring", bounce: 0, visualDuration: 0.7, delay: 0.15 + index * 0.12 } },
                                            }}
                                            className={cn("block h-full origin-left rounded-md", width, index === FUNNEL.length - 1 ? "bg-primary" : "bg-primary/30")}
                                        />
                                    </span>
                                    <span className="text-right font-semibold tabular-nums">{value}</span>
                                </li>
                            ))}
                        </ol>
                        <p className="mt-6 border-t border-dashed border-border pt-4 text-sm text-muted-foreground">
                            <span className="font-semibold text-foreground">GH₵ 5,750</span> in bookings from one message
                        </p>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
