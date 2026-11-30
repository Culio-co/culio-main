"use client";

import { cn } from "@/lib/utils";
import { IconCalendarEvent, IconChecks, IconHeartFilled, IconLink } from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useEffect, useState } from "react";

/*
 * Looping chat previews for the Get started section. Each thread plays one short
 * conversation, fades out, and comes back with the next one in its list.
 */

type Part =
    | { kind: "ask"; text: string; time: string }
    | { kind: "photo" }
    | { kind: "document"; name: string; meta: string; typed?: false }
    | { kind: "reply"; text: string; time: string; link?: { title: string; detail: string }; typed?: false }
    | { kind: "invite"; day: string; date: string; title: string; time: string; typed?: false }
    | { kind: "chips"; options: [string, string]; pick: 0 | 1 };

export type Conversation = Part[];

// Customer first, then the business; each reply is typed unless it follows straight on.
export const LEFT: Conversation[] = [
    [
        { kind: "ask", text: "Do you have braids this Saturday?", time: "9:41" },
        { kind: "reply", text: "Yes! Saturday at 10:00 or 14:00?", time: "9:41", link: { title: "Glow Studio", detail: "Braids · 2 h · from GH₵ 250" } },
        { kind: "chips", options: ["10:00", "14:00"], pick: 0 },
    ],
    [
        { kind: "photo" },
        { kind: "ask", text: "Can you make this for Saturday?", time: "12:05" },
        { kind: "reply", text: "Yes! A cake like this is GH₵ 450, ready Saturday 10:00.", time: "12:06" },
        { kind: "chips", options: ["Order it", "Other designs"], pick: 0 },
    ],
    [
        { kind: "ask", text: "Table for 4 tonight?", time: "17:02" },
        { kind: "reply", text: "We have 19:30 or 20:15, both by the window.", time: "17:02" },
        { kind: "chips", options: ["19:30", "20:15"], pick: 1 },
    ],
    [
        { kind: "ask", text: "Is the 2-bed in East Legon still available?", time: "11:18" },
        { kind: "reply", text: "It is. Viewings are open this week.", time: "11:18", link: { title: "Prime Homes", detail: "2-bed · East Legon · GH₵ 6,500/mo" } },
        { kind: "chips", options: ["Thu 16:00", "Sat 11:00"], pick: 1 },
    ],
];

export const RIGHT: Conversation[] = [
    [
        { kind: "ask", text: "Can you move me to Friday?", time: "9:42" },
        { kind: "invite", day: "FRI", date: "9", title: "Silk press", time: "10:00 – 11:00" },
        { kind: "reply", text: "Done. See you Friday at 10:00.", time: "9:42", typed: false },
    ],
    [
        { kind: "ask", text: "Can you resend my last receipt?", time: "10:14" },
        { kind: "document", name: "Receipt-2291", meta: "PDF Document · 84 KB" },
        { kind: "reply", text: "Here you go. Paid Oct 3, nothing due.", time: "10:14", typed: false },
    ],
    [
        { kind: "ask", text: "Running 10 mins late, is that ok?", time: "8:51" },
        { kind: "reply", text: "No problem, we've moved you to 10:10.", time: "8:51" },
        { kind: "invite", day: "TUE", date: "12", title: "Dental check-up", time: "10:10 – 10:40", typed: false },
    ],
    [
        { kind: "ask", text: "Is my car ready?", time: "15:20" },
        { kind: "reply", text: "Yes! Ready for pickup.", time: "15:20", link: { title: "Kwik Motors", detail: "Oil + brake service · GH₵ 680" } },
        { kind: "reply", text: "We're open until 18:00.", time: "15:21", typed: false },
    ],
];

// iOS-style bubbles: fully rounded, with a curled tail on the last bubble of each run.
const BUBBLE = "relative w-fit max-w-full rounded-[20px] px-4 py-2 text-[15px] leading-snug";
// The customer's side, in Culio's own colour rather than any one app's.
const CUSTOMER = "bg-primary text-primary-foreground";
const BUSINESS = "bg-muted text-foreground";
// The tail is two pseudo-elements: a bubble-coloured corner, and a page-coloured one that carves the curl.
const TAIL = {
    customer: cn(
        "before:absolute before:-right-2 before:bottom-0 before:z-0 before:size-5 before:rounded-bl-[15px] before:bg-primary",
        "after:absolute after:-right-2.5 after:bottom-0 after:z-1 after:h-5 after:w-2.5 after:rounded-bl-[10px] after:bg-background",
    ),
    business: cn(
        "before:absolute before:-left-[7px] before:bottom-0 before:z-0 before:size-5 before:rounded-br-[15px] before:bg-muted",
        "after:absolute after:-left-2.5 after:bottom-0 after:z-1 after:h-5 after:w-2.5 after:rounded-br-[10px] after:bg-background",
    ),
};

// Critically damped: messages arrive and settle without overshooting, like iMessage.
const ARRIVE = { type: "spring", bounce: 0, visualDuration: 0.42 } as const;
const SWAP = { duration: 0.16, ease: "easeOut" } as const;

function Time({ children, ticks, read, className }: { children: string; ticks?: boolean; read?: boolean; className?: string }) {
    return (
        // Its own row, pinned to the bubble's bottom-right corner, wherever the text ends.
        <span className={cn("relative z-2 -mb-0.5 mt-0.5 flex items-center justify-end gap-0.5 text-[11px] opacity-80", className)}>
            {children}
            {ticks && <IconChecks aria-hidden="true" className={cn("size-4 transition-opacity duration-300", read ? "opacity-100" : "opacity-45")} stroke={2} />}
        </span>
    );
}

function Typing() {
    return (
        <div className={cn(BUBBLE, BUSINESS, TAIL.business, "flex items-center gap-1.5 px-4 py-3.5")}>
            {[0, 1, 2].map((i) => (
                <motion.span
                    key={i}
                    className="relative z-2 size-2 rounded-full bg-muted-foreground"
                    animate={{ opacity: [0.35, 1, 0.35] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut", delay: i * 0.2 }}
                />
            ))}
        </div>
    );
}

/** A receipt as a PDF attachment: the first page on a grey tray, its name and size under it. */
function Receipt({ name, meta }: { name: string; meta: string }) {
    return (
        <div className="w-60 overflow-hidden rounded-[20px] bg-muted text-foreground">
            <div className="flex h-30 items-end justify-center bg-foreground/6 pt-4">
                <div className="h-full w-26 rounded-t-sm border border-b-0 border-border bg-background px-2.5 pt-2.5">
                    <div className="flex items-center justify-between">
                        <span className="size-3.5 rounded-[3px] bg-primary" />
                        <span className="text-[7.5px] font-semibold">Receipt</span>
                    </div>
                    <div className="mt-2.5 space-y-1">
                        <span className="block h-1 w-3/4 rounded-full bg-muted-foreground/25" />
                        <span className="block h-1 w-1/2 rounded-full bg-muted-foreground/25" />
                    </div>
                    <div className="mt-2.5 space-y-1">
                        {[0, 1, 2].map((row) => (
                            <span key={row} className="flex justify-between gap-2">
                                <span className="block h-1 w-3/5 rounded-full bg-muted-foreground/25" />
                                <span className="block h-1 w-1/5 rounded-full bg-muted-foreground/25" />
                            </span>
                        ))}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                        <span className="text-[6.5px] font-semibold">Total</span>
                        <span className="block h-1 w-1/3 rounded-full bg-foreground" />
                    </div>
                </div>
            </div>
            <div className="px-4 py-3">
                <p className="text-[15px] leading-snug font-semibold">{name}</p>
                <p className="text-[13px] text-muted-foreground">{meta}</p>
            </div>
        </div>
    );
}

function PartView({ part, read, picked, tail }: { part: Part; read: boolean; picked: boolean; tail: boolean }) {
    switch (part.kind) {
        case "photo":
            return (
                <div className="relative w-36">
                    <div className="h-36 overflow-hidden rounded-[18px] border border-border">
                        <Image src="/assets/cta/cake.webp" alt="" width={1200} height={1500} sizes="9rem" className="size-full object-cover" />
                    </div>
                    {/* The business's tapback, once it has read the message. */}
                    <AnimatePresence>
                        {read && (
                            <motion.span
                                initial={{ opacity: 0, scale: 0.4 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.6 }}
                                transition={ARRIVE}
                                className="absolute -top-3 -left-4 grid size-9 place-items-center rounded-full bg-muted ring-2 ring-background"
                            >
                                <IconHeartFilled aria-hidden="true" className="size-4.5 text-red-500" />
                            </motion.span>
                        )}
                    </AnimatePresence>
                </div>
            );
        case "document":
            return <Receipt name={part.name} meta={part.meta} />;
        case "ask":
            return (
                <div className={cn(BUBBLE, CUSTOMER, tail && TAIL.customer)}>
                    {part.text}
                    <Time ticks read={read} className="text-primary-foreground">{part.time}</Time>
                </div>
            );
        case "reply":
            return (
                <div className={cn(BUBBLE, BUSINESS, tail && TAIL.business)}>
                    {part.text}
                    {part.link && (
                        <div className="relative z-2 mt-2 flex gap-2 rounded-xl border-l-2 border-primary bg-background px-3 py-2">
                            <IconLink aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                            <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-primary">{part.link.title}</p>
                                <p className="truncate text-[13px] text-muted-foreground">{part.link.detail}</p>
                            </div>
                        </div>
                    )}
                    <Time className="mt-1 text-muted-foreground">{part.time}</Time>
                </div>
            );
        case "invite":
            return (
                // An attachment, so a card of its own rather than a bubble.
                <div className="w-60 overflow-hidden rounded-[20px] border border-border bg-card text-[15px] leading-snug text-foreground">
                    <div className="flex items-center gap-3.5 bg-muted px-3.5 py-3.5">
                        <div className="grid w-13 shrink-0 overflow-hidden rounded-lg border border-border bg-background text-center">
                            <span className="bg-primary py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground">{part.day}</span>
                            <span className="py-1 text-lg leading-tight font-semibold">{part.date}</span>
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold">{part.title}</p>
                            <p className="text-[13px] text-muted-foreground">{part.time}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] text-muted-foreground">
                        <IconCalendarEvent aria-hidden="true" className="size-4 text-primary" />
                        Calendar invite · .ics
                    </div>
                </div>
            );
        case "chips":
            return (
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                    {part.options.map((option, index) => {
                        const chosen = picked && index === part.pick;
                        return (
                            <span
                                key={option}
                                className={cn(
                                    "w-full rounded-full border px-4 py-1.5 text-center text-[15px] leading-snug font-medium transition-colors duration-300 ease-out",
                                    chosen ? "border-primary bg-primary text-primary-foreground" : "border-primary/35 bg-background text-primary",
                                )}
                            >
                                {option}
                            </span>
                        );
                    })}
                </div>
            );
    }
}

const isTyped = (part: Part) => (part.kind === "reply" || part.kind === "invite" || part.kind === "document") && part.typed !== false;
const fromCustomer = (part: Part) => part.kind === "ask" || part.kind === "photo";

type ThreadState = { index: number; shown: number; typing: boolean; read: boolean; picked: boolean; visible: boolean };

/**
 * One loop: the customer's message, its ticks turning read, each reply (typed in its
 * own spot first where it would be), the pick, a hold, a fade, and the next conversation.
 */
function useThread(conversations: Conversation[], playing: boolean, delay: number): ThreadState {
    const [state, setState] = useState<ThreadState>({ index: 0, shown: 0, typing: false, read: false, picked: false, visible: true });
    useEffect(() => {
        if (!playing) return;
        let cancelled = false;
        const timers: number[] = [];
        const at = (ms: number, patch: (s: ThreadState) => Partial<ThreadState>) =>
            timers.push(window.setTimeout(() => !cancelled && setState((s) => ({ ...s, ...patch(s) })), ms));

        const play = (start: number, index: number) => {
            const parts = conversations[index];
            let t = start;
            at(t, () => ({ index, shown: 1, typing: false, read: false, picked: false, visible: true }));
            t += 800;
            at(t, () => ({ read: true }));
            parts.slice(1).forEach((part, i) => {
                const slot = i + 2;
                if (isTyped(part)) {
                    t += 450;
                    at(t, () => ({ shown: slot, typing: true }));
                    t += 1300;
                    at(t, () => ({ typing: false }));
                } else {
                    t += 700;
                    at(t, () => ({ shown: slot, typing: false }));
                }
            });
            if (parts.some((part) => part.kind === "chips")) {
                t += 1000;
                at(t, () => ({ picked: true }));
            }
            t += 3200;
            at(t, () => ({ visible: false }));
            t += 650;
            timers.push(window.setTimeout(() => !cancelled && play(0, (index + 1) % conversations.length), t));
        };

        play(delay, 0);
        return () => {
            cancelled = true;
            timers.forEach((timer) => window.clearTimeout(timer));
        };
    }, [conversations, playing, delay]);

    return playing ? state : { index: 0, shown: conversations[0].length, typing: false, read: true, picked: true, visible: true };
}

export function ChatThread({ conversations, playing, delay, className }: { conversations: Conversation[]; playing: boolean; delay: number; className?: string }) {
    const { index, shown, typing, read, picked, visible } = useThread(conversations, playing, delay);
    const parts = conversations[index];

    return (
        <motion.div
            aria-hidden="true"
            className={cn("pointer-events-none flex w-72 flex-col gap-1.5", className)}
            initial={false}
            animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : -8 }}
            transition={{ duration: visible ? 0.2 : 0.45, ease: "easeInOut" }}
        >
            {parts.slice(0, shown).map((part, i) => {
                const last = i === shown - 1;
                const customer = fromCustomer(part);
                const next = i + 1 < shown ? parts[i + 1] : undefined;
                // Like iOS, only the last bubble of a run carries the tail; it moves down as the run grows.
                const tail = !next || fromCustomer(next) !== customer || (next.kind !== "reply" && next.kind !== "ask");
                const newRun = i > 0 && fromCustomer(parts[i - 1]) !== customer;
                return (
                    // No layout animation: it would measure off-axis and jitter.
                    <motion.div
                        key={`${index}-${i}`}
                        className={cn("flex", newRun && "mt-2.5", customer ? "origin-bottom-right justify-end" : "origin-bottom-left justify-start")}
                        initial={playing ? { opacity: 0, y: 14, scale: 0.97 } : false}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={ARRIVE}
                    >
                        <AnimatePresence mode="wait" initial={false}>
                            {last && typing ? (
                                <motion.div key="typing" exit={{ opacity: 0, scale: 0.96 }} transition={SWAP}>
                                    <Typing />
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="part"
                                    className={cn("flex w-full", customer ? "justify-end" : "justify-start")}
                                    initial={{ opacity: 0, scale: 0.98 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={ARRIVE}
                                >
                                    <PartView part={part} read={read} picked={picked} tail={tail} />
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                );
            })}
        </motion.div>
    );
}
