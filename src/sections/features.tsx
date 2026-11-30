"use client";

import { AnalyticsScene, AutomationScene, CampaignScene, InboxScene, QrScene, RepliesScene, SegmentScene } from "@/components/features/scenes";
import { FRAME, SectionHeader } from "@/components/marketing/section-kit";
import { cn } from "@/lib/utils";
import { IconLayoutGridFilled } from "@tabler/icons-react";
import { useInView, useReducedMotion } from "motion/react";
import { useRef, type ComponentType, type ReactNode } from "react";

/*
 * Features: one lead feature across the full width, then the rest in pairs. Each
 * card's illustration is an isometric hairline scene that plays once it scrolls in.
 */

type SceneComponent = ComponentType<{ play: boolean }>;

/** Mounts its scenes once the panel is in view, so their stories play from the start. */
function Stage({ className, children }: { className?: string; children: (play: boolean) => ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const inView = useInView(ref, { once: true, amount: 0.4 });
    const reduced = useReducedMotion() ?? false;
    return (
        <div ref={ref} className={cn("relative w-full bg-background", className)}>
            {(inView || reduced) && children(!reduced)}
        </div>
    );
}

interface Feature {
    title: string;
    body: string;
    Scene: SceneComponent;
}

/** Read in pairs, left then right, on large screens. */
const FEATURES: Feature[] = [
    { title: "AI that drafts replies", body: "Culio suggests the answer from your prices and hours. Send it as is, or tweak it first.", Scene: RepliesScene },
    { title: "One shared inbox", body: "WhatsApp, SMS and Instagram chats in one list. Assign them, see who's waiting, and never reply twice.", Scene: InboxScene },
    { title: "Segments in plain words", body: "Build audiences like “away 60 days” without a spreadsheet. Opted-out contacts drop out on their own.", Scene: SegmentScene },
    { title: "Campaigns that pay off", body: "Pick an audience and a message. See the reach and cost before anything goes out.", Scene: CampaignScene },
    { title: "QR codes that capture leads", body: "Print one for the counter or a flyer. Every scan opens a chat that is already tagged.", Scene: QrScene },
    { title: "Results you can read", body: "Replies, bookings and returning customers, with a short note on what each chart means.", Scene: AnalyticsScene },
];

export function Features() {
    return (
        <section id="features" aria-labelledby="features-heading" className="overflow-clip">
            <div className={cn(FRAME, "border-t")}>
                <div className="px-4 pt-24 pb-16 sm:pt-28">
                    <SectionHeader
                        id="features-heading"
                        icon={IconLayoutGridFilled}
                        eyebrow="Features"
                        title={
                            <>
                                Everything to answer,
                                <br />
                                follow up and fill your diary
                            </>
                        }
                        description="One place for every chat, campaign and booking, built for busy front desks."
                        descriptionClassName="sm:max-w-none sm:whitespace-nowrap"
                    />
                </div>

                {/* The lead feature: a flow running top to bottom on narrow screens, left to right on wide ones. */}
                <article className="flex flex-col border-t border-dashed border-border">
                    <Stage className="h-96 lg:aspect-video lg:h-auto">
                        {(play) => (
                            <>
                                <div className="size-full lg:hidden">
                                    <AutomationScene play={play} vertical />
                                </div>
                                <div className="hidden size-full lg:block">
                                    <AutomationScene play={play} />
                                </div>
                            </>
                        )}
                    </Stage>
                    <div className="border-t border-dashed border-border px-6 py-6 md:px-8">
                        <h3 className="text-xl font-medium tracking-tight lg:text-2xl">Automations that follow up</h3>
                        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
                            Ask questions, offer slots and hand over to your team, even when everyone is busy.
                        </p>
                    </div>
                </article>

                <div className="grid border-t border-dashed border-border lg:grid-cols-2">
                    {FEATURES.map(({ title, body, Scene }, index) => (
                        <article
                            key={title}
                            className={cn(
                                "flex flex-col border-b border-dashed border-border last:border-b-0",
                                // Left column draws the divider; the bottom row is closed by the next section's border.
                                index % 2 === 0 && "lg:border-r",
                                index >= FEATURES.length - 2 && "lg:border-b-0",
                            )}
                        >
                            <Stage className="aspect-4/3">{(play) => <Scene play={play} />}</Stage>
                            <div className="border-t border-dashed border-border px-6 py-6 md:px-8">
                                <h3 className="text-lg font-medium tracking-tight">{title}</h3>
                                <p className="mt-2 text-[15px] leading-relaxed text-balance text-muted-foreground">{body}</p>
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
