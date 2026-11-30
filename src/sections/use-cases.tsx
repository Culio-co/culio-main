"use client";

import { FRAME, SectionHeader } from "@/components/marketing/section-kit";
import { buttonVariants } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { cn } from "@/lib/utils";
import {
    IconArrowRight,
    IconBarbell,
    IconBriefcase2,
    IconBriefcaseFilled,
    IconBuildingStore,
    IconChecks,
    IconHome,
    IconScissors,
    IconSchool,
    IconToolsKitchen2,
    IconTool,
    type TablerIcon,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { renderMessage } from "../../convex/lib/render";
import { systemTemplate } from "../../convex/templates/system";

const SETTLE = { type: "spring", bounce: 0, visualDuration: 0.45 } as const;

interface UseCase {
    id: string;
    label: string;
    Icon: TablerIcon;
    business: string;
    problem: string;
    flow: [string, string, string];
    /** A starter template from Culio's library, the same copy a new workspace gets. */
    template: string;
    result: { value: string; label: string };
}

// Results are sample figures for the layout; replace them with real customer data.
const CASES: UseCase[] = [
    {
        id: "beauty",
        label: "Beauty & wellness",
        Icon: IconScissors,
        business: "Glow Studio",
        problem: "Regulars drift away, and DMs pile up while you're with a client.",
        flow: ["Clients away 60+ days", "Winback offer on WhatsApp", "Booked straight from the chat"],
        template: "beauty_winback",
        result: { value: "31%", label: "of lapsed clients rebooked" },
    },
    {
        id: "restaurants",
        label: "Restaurants",
        Icon: IconToolsKitchen2,
        business: "Osu Grill House",
        problem: "Weeknights are quiet and table requests arrive faster than you can reply.",
        flow: ["Everyone who opted in", "Midweek offer by WhatsApp and SMS", "Reservations land in the inbox"],
        template: "restaurant_promo",
        result: { value: "2.4×", label: "more weeknight covers" },
    },
    {
        id: "real-estate",
        label: "Real estate",
        Icon: IconHome,
        business: "Prime Homes",
        problem: "Enquiries come in at all hours, and the slowest agent loses the lead.",
        flow: ["New enquiry from a listing", "Rent or buy, and which area?", "Viewing booked with an agent"],
        template: "real_estate_lead_qualification",
        result: { value: "9s", label: "average first reply" },
    },
    {
        id: "home-services",
        label: "Home services",
        Icon: IconTool,
        business: "CoolBreeze AC",
        problem: "Quotes need photos and addresses, and jobs fall through when nobody follows up.",
        flow: ["Quote request comes in", "Ask for a photo and address", "Quote sent the same day"],
        template: "home_service_quote_request",
        result: { value: "3×", label: "more quotes sent the same day" },
    },
    {
        id: "clinics",
        label: "Clinics",
        Icon: IconBriefcase2,
        business: "Smile Dental",
        problem: "No-shows leave gaps in the day, and follow-ups depend on someone remembering.",
        flow: ["Visit marked complete", "Follow-up two days later", "Next appointment booked"],
        template: "healthcare_appointment_follow_up",
        result: { value: "−42%", label: "fewer no-shows" },
    },
    {
        id: "education",
        label: "Education",
        Icon: IconSchool,
        business: "Bright Minds Academy",
        problem: "Parents ask the same questions, and enquiries go cold before they apply.",
        flow: ["Admissions enquiry", "Fees and checklist sent", "Application started"],
        template: "education_admissions_follow_up",
        result: { value: "58%", label: "of enquiries applied" },
    },
    {
        id: "fitness",
        label: "Fitness",
        Icon: IconBarbell,
        business: "FitHaus Gym",
        problem: "Members stop coming and you only notice when they cancel.",
        flow: ["Members inactive for 30 days", "A free class to come back", "Check-in at the front desk"],
        template: "fitness_winback",
        result: { value: "1 in 4", label: "inactive members came back" },
    },
    {
        id: "retail",
        label: "Retail",
        Icon: IconBuildingStore,
        business: "Kente & Co.",
        problem: "New stock sells out to walk-ins before your regulars even hear about it.",
        flow: ["Regulars tagged by interest", "New stock alert", "Items reserved by reply"],
        template: "retail_new_stock",
        result: { value: "64", label: "items reserved in a day" },
    },
];

function TemplatePreview({ useCase }: { useCase: UseCase }) {
    const template = systemTemplate(useCase.template);
    if (!template) return null;
    const body = renderMessage(template.body, { first_name: "Ama", business_name: useCase.business, city: "Accra" });
    return (
        <div className="w-full max-w-sm">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                    Template · <span className="font-medium text-foreground">{template.name}</span>
                </span>
                <span>{template.setupMinutes} min setup</span>
            </div>
            {/* As the customer sees it: an incoming WhatsApp message. */}
            <div className="mt-3 rounded-[20px] rounded-bl-md bg-muted px-4 py-2.5 text-[15px] leading-snug">
                {body}
                {template.footer && <span className="mt-1 block text-xs text-muted-foreground">{template.footer}</span>}
                <span className="mt-0.5 flex items-center justify-end gap-0.5 text-[11px] text-muted-foreground">
                    10:24
                    <IconChecks aria-hidden="true" className="size-4 text-primary" stroke={2} />
                </span>
            </div>
            {template.buttons && (
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {template.buttons.slice(0, 2).map((button) => (
                        <span key={button.text} className="rounded-full border border-primary/35 bg-background px-4 py-1.5 text-center text-[15px] font-medium text-primary">
                            {button.text}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

export function UseCases() {
    const [active, setActive] = useState(CASES[0].id);
    const current = CASES.find((useCase) => useCase.id === active)!;

    return (
        <section id="use-cases" aria-labelledby="use-cases-heading" className="overflow-clip">
            <div className={cn(FRAME, "border-t")}>
                <div className="px-4 pt-24 pb-16 sm:pt-28">
                    <SectionHeader
                        id="use-cases-heading"
                        icon={IconBriefcaseFilled}
                        eyebrow="Use cases"
                        title={
                            <>
                                Made for businesses
                                <br />
                                that run on bookings
                            </>
                        }
                        description="Pick your trade to see the flow and the starter template Culio sets up for it."
                    />
                </div>

                <div className="grid border-t border-dashed border-border lg:grid-cols-[17rem_minmax(0,1fr)]">
                    {/* Tabs: a scrolling row on small screens, a column beside the panel on large ones. */}
                    <div role="tablist" aria-label="Industries" aria-orientation="vertical" className="flex overflow-x-auto border-b border-dashed border-border [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:border-r lg:border-b-0">
                        {CASES.map(({ id, label, Icon }) => {
                            const selected = id === active;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    id={`use-case-tab-${id}`}
                                    aria-selected={selected}
                                    aria-controls="use-case-panel"
                                    onClick={() => setActive(id)}
                                    className={cn(
                                        "relative flex shrink-0 cursor-pointer items-center gap-3 border-r border-dashed border-border px-5 py-4 text-left text-sm font-medium transition-colors lg:border-r-0 lg:border-b lg:last:border-b-0",
                                        "focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                                        selected ? "bg-muted/60 text-foreground" : "text-muted-foreground hover:bg-muted/30 hover:text-foreground",
                                    )}
                                >
                                    {selected && <motion.span layoutId="use-case-marker" transition={SETTLE} className="absolute inset-x-0 bottom-0 h-0.5 bg-primary lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:h-auto lg:w-0.5" />}
                                    <Icon aria-hidden="true" className={cn("size-4.5 shrink-0", selected && "text-primary")} stroke={1.7} />
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    <div id="use-case-panel" role="tabpanel" aria-labelledby={`use-case-tab-${current.id}`} className="relative min-h-120 overflow-hidden">
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={current.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.25, ease: "easeOut" }}
                                className="grid h-full gap-10 p-6 md:p-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
                            >
                                <div>
                                    <p className="text-xl font-medium tracking-tight text-balance">{current.problem}</p>
                                    <ol className="mt-8 space-y-3">
                                        {current.flow.map((step, index) => (
                                            <li key={step} className="flex items-center gap-3 text-[15px]">
                                                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-primary/60 text-[11px] text-primary">
                                                    {index + 1}
                                                </span>
                                                {step}
                                            </li>
                                        ))}
                                    </ol>
                                    <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-4 border-t border-dashed border-border pt-6">
                                        <p>
                                            <span className="block text-3xl font-semibold tracking-tight text-primary">{current.result.value}</span>
                                            <span className="text-sm text-muted-foreground">{current.result.label}</span>
                                        </p>
                                        <Link href={appHref("/sign-up")} className={buttonVariants({ variant: "secondary", className: "h-9" })}>
                                            Use this template
                                            <IconArrowRight aria-hidden="true" className="size-4" />
                                        </Link>
                                    </div>
                                </div>
                                <div className="flex items-start justify-center xl:pt-1">
                                    <TemplatePreview useCase={current} />
                                </div>
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>
            </div>
        </section>
    );
}
