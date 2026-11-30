"use client";

import { FRAME, SectionHeader } from "@/components/marketing/section-kit";
import { cn } from "@/lib/utils";
import { AnswerScene, BookScene, ConnectScene, FollowUpScene } from "@/components/how-it-works/scenes";
import { IconDirectionSignFilled } from "@tabler/icons-react";
import { useLenis } from "lenis/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from "react";

/*
 * How it works, in the shape of Dia's feature rail: a sticky list of steps on the
 * left, and a column of isometric scenes on the right. Whichever scene sits nearest
 * the reading line is the active step; its scene plays, and its description opens in
 * the rail. On phones the scenes stack with their captions under them.
 */

const ease = { type: "spring", bounce: 0, duration: 0.32 } as const;
// The hover highlight glides between steps with a soft spring.
const glide = { type: "spring", bounce: 0.15, visualDuration: 0.35 } as const;

/* ---------- The scene stage ---------- */

function Stage({ children }: { children: ReactNode }) {
    return (
        <div data-slot="scene-stage" className="relative aspect-8/5 w-full sm:aspect-16/11">
            {children}
        </div>
    );
}

/* ---------- Section ---------- */

interface Step {
    label: string;
    title: string;
    description: string;
    Scene: ComponentType<{ play: boolean }>;
}

const STEPS: Step[] = [
    {
        label: "Connect",
        title: "Connect your channels",
        description: "Link WhatsApp, SMS and Instagram, and print a QR code for the counter. It takes minutes, and you can start on a demo channel.",
        Scene: ConnectScene,
    },
    {
        label: "Answer",
        title: "Culio answers every enquiry",
        description: "The AI agent replies in seconds, day or night, from your prices and hours. It asks the right questions and tags each lead.",
        Scene: AnswerScene,
    },
    {
        label: "Book",
        title: "Bookings land on your calendar",
        description: "Customers pick a time in the chat, and the appointment drops straight onto your calendar. No back and forth.",
        Scene: BookScene,
    },
    {
        label: "Follow up",
        title: "Follow-ups go out on their own",
        description: "Confirmations, reminders, review requests and winbacks are sent at the right time, so fewer people forget or drift away.",
        Scene: FollowUpScene,
    },
];

const STICKY_TOP = 112; // clears the sticky site header

export function HowItWorks() {
    const reduced = useReducedMotion() ?? false;
    const lenis = useLenis();
    const panels = useRef<(HTMLElement | null)[]>([]);
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    const [active, setActive] = useState(0);
    // The hover highlight: which step it sits behind, and that step's box in the rail.
    const [hovered, setHovered] = useState<number | null>(null);
    const [box, setBox] = useState({ top: 0, height: 0, snap: true });

    function hover(index: number, button: HTMLButtonElement) {
        // Coming in from outside the rail, appear in place; between steps, glide.
        setBox({ top: button.offsetTop, height: button.offsetHeight, snap: hovered === null });
        setHovered(index);
    }

    // Steps change height as descriptions open, so keep the highlight fitted to its step.
    useEffect(() => {
        if (hovered === null) return;
        const observer = new ResizeObserver(() => {
            const button = buttons.current[hovered];
            if (button) setBox((current) => ({ ...current, top: button.offsetTop, height: button.offsetHeight }));
        });
        buttons.current.forEach((button) => button && observer.observe(button));
        return () => observer.disconnect();
    }, [hovered]);

    // The active step is the scene whose centre is nearest the reading line.
    useEffect(() => {
        let frame = 0;
        const update = () => {
            frame = 0;
            const first = panels.current[0]?.querySelector('[data-slot="scene-stage"]')?.getBoundingClientRect();
            const line = first ? Math.min(window.innerHeight * 0.45, STICKY_TOP + first.height / 2) : window.innerHeight * 0.45;
            let nearest = 0;
            let distance = Infinity;
            panels.current.forEach((panel, index) => {
                const box = (panel?.querySelector('[data-slot="scene-stage"]') ?? panel)?.getBoundingClientRect();
                if (!box) return;
                const gap = Math.abs(box.top + box.height / 2 - line);
                if (gap < distance) {
                    distance = gap;
                    nearest = index;
                }
            });
            setActive((current) => (current === nearest ? current : nearest));
        };
        const schedule = () => {
            if (!frame) frame = window.requestAnimationFrame(update);
        };
        document.addEventListener("scroll", schedule, { passive: true, capture: true });
        window.addEventListener("resize", schedule);
        schedule();
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener("scroll", schedule, true);
            window.removeEventListener("resize", schedule);
        };
    }, []);

    function goTo(index: number) {
        const panel = panels.current[index];
        if (!panel) return;
        if (lenis) lenis.scrollTo(panel, { offset: -STICKY_TOP, immediate: reduced });
        else panel.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
    }

    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const next =
            event.key === "ArrowDown" ? (index + 1) % STEPS.length
            : event.key === "ArrowUp" ? (index - 1 + STEPS.length) % STEPS.length
            : event.key === "Home" ? 0
            : event.key === "End" ? STEPS.length - 1
            : null;
        if (next === null) return;
        event.preventDefault();
        buttons.current[next]?.focus({ preventScroll: true });
        goTo(next);
    }

    return (
        <section id="how-it-works" aria-labelledby="how-it-works-heading">
            <div className={cn(FRAME, "border-t")}>
                <div className="px-4 pt-24 pb-14 sm:pt-28 lg:pb-20">
                    <SectionHeader
                        id="how-it-works-heading"
                        icon={IconDirectionSignFilled}
                        eyebrow="How it works"
                        title={
                            <>
                                From first message
                                <br />
                                to booked, on its own
                            </>
                        }
                        description="Set it up once, and Culio handles the rest."
                    />
                </div>

                <div className="grid items-start px-4 pb-24 sm:px-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)] lg:px-10">
                    {/* The rail: sticky beside the scenes on large screens. */}
                    <nav aria-label="How Culio works" onMouseLeave={() => setHovered(null)} className="sticky top-28 hidden flex-col gap-1 lg:flex">
                        {/* One highlight shared by every step. It animates top, height and colour only:
                            transforms and opacity would lift the text onto its own layer and make it flicker. */}
                        <motion.span
                            aria-hidden="true"
                            initial={false}
                            animate={{ top: box.top, height: box.height }}
                            transition={reduced || box.snap ? { duration: 0 } : glide}
                            className={cn(
                                "pointer-events-none absolute inset-x-0 rounded-xl transition-[background-color] duration-200",
                                hovered === null ? "bg-transparent" : "bg-muted/60",
                            )}
                        />
                        {STEPS.map((step, index) => {
                            const on = index === active;
                            return (
                                <button
                                    key={step.title}
                                    ref={(node) => {
                                        buttons.current[index] = node;
                                    }}
                                    type="button"
                                    aria-current={on ? "step" : undefined}
                                    aria-controls={`how-it-works-panel-${index}`}
                                    onClick={() => goTo(index)}
                                    onMouseEnter={(event) => hover(index, event.currentTarget)}
                                    onKeyDown={(event) => onKeyDown(event, index)}
                                    className={cn(
                                        "relative block w-full cursor-pointer rounded-xl py-5 pr-5 pl-6 text-left transition-colors duration-200",
                                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                                        on ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {on && <motion.span aria-hidden="true" layoutId="how-it-works-line" transition={reduced ? { duration: 0 } : ease} className="absolute top-6 bottom-6 left-0 w-0.5 rounded-full bg-primary" />}
                                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                        <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                                        <span>{step.label}</span>
                                    </span>
                                    <span className="mt-2 block text-xl font-medium tracking-tight text-balance">{step.title}</span>
                                    {on && (
                                        <motion.span
                                            initial={reduced ? false : { opacity: 0, y: 4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ duration: 0.2 }}
                                            className="mt-2.5 block max-w-[38ch] text-[15px] leading-relaxed text-muted-foreground"
                                        >
                                            {step.description}
                                        </motion.span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="flex min-w-0 flex-col gap-14">
                        {STEPS.map((step, index) => {
                            const on = index === active;
                            return (
                                <figure
                                    key={step.title}
                                    id={`how-it-works-panel-${index}`}
                                    ref={(node) => {
                                        panels.current[index] = node;
                                    }}
                                    aria-label={step.title}
                                    className="m-0 min-w-0 scroll-mt-28"
                                >
                                    <Stage>
                                        {/* Remounting when a step becomes active replays its scene. */}
                                        <step.Scene key={on ? "on" : "off"} play={on && !reduced} />
                                    </Stage>
                                    <figcaption className="px-1 pt-6 lg:hidden">
                                        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                            <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                                            <span>{step.label}</span>
                                        </span>
                                        <span className="mt-2 block text-xl font-medium tracking-tight">{step.title}</span>
                                        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{step.description}</p>
                                    </figcaption>
                                </figure>
                            );
                        })}
                    </div>
                </div>
            </div>
        </section>
    );
}
