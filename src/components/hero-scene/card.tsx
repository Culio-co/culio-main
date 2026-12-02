"use client";

import { cn } from "@/lib/utils";
import { IconArrowUp, IconBell, IconCalendarCheck, IconPaperclip, IconSpeakerphone } from "@tabler/icons-react";
import { animate, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useEffect } from "react";
import { hull, line, rounded } from "./geometry";
import { CHANNELS, type Card } from "./story";

export const CARD_W = 228;
export const CARD_H = 152;
/** How far the card's back face sits behind its front, in world units. */
const DEPTH = 5;
const EASE = [0.32, 0.72, 0, 1] as const;
const POP = { type: "spring", stiffness: 420, damping: 26 } as const;
const CHAR = 4.75; // average glyph width at text-[9px]

// The card is a thin slab: a front face in the plane, and a back face DEPTH behind it.
// In the front plane, stepping back by d moves a point by (+d, −d) in local units.
const FACE = rounded(0, 0, CARD_W, CARD_H, 13);
const SHELL = `${line(hull([...FACE, ...FACE.map(([u, v]) => [u + DEPTH, v - DEPTH] as const)]))}Z`;

/** Breaks text into lines of at most `max` characters, on spaces. */
export function wrap(text: string, max: number) {
    const lines: string[] = [];
    for (const word of text.split(" ")) {
        const last = lines[lines.length - 1];
        if (last !== undefined && last.length + word.length + 1 <= max) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
    }
    return lines;
}

/**
 * A chat bubble sized to its text, in the get started section's iMessage style: fully rounded, with a
 * curled tail drawn as a bubble-coloured corner and a card-coloured one that carves the curl.
 * Sizes are that section's, scaled from its 15px text to this card's 9px.
 */
export function Bubble({ x, y, lines, side, time }: { x: number; y: number; lines: string[]; side: "in" | "out"; time?: string }) {
    const w = Math.max(...lines.map((l) => l.length)) * CHAR + 20 + (time ? 26 : 0);
    const h = lines.length * 12 + 10;
    const left = side === "in" ? x : x - w;
    const r = Math.min(h / 2, 12);
    const right = left + w, bottom = y + h;
    const out = side === "out";
    const tail = out
        ? [
              `M${right - 7.2} ${bottom - 12}H${right + 4.8}V${bottom}H${right + 1.8}A9 9 0 0 1 ${right - 7.2} ${bottom - 9}Z`,
              `M${right} ${bottom - 12}H${right + 6}V${bottom}A6 6 0 0 1 ${right} ${bottom - 6}Z`,
          ]
        : [
              `M${left + 7.8} ${bottom - 12}H${left - 4.2}V${bottom}H${left - 1.2}A9 9 0 0 0 ${left + 7.8} ${bottom - 9}Z`,
              `M${left} ${bottom - 12}H${left - 6}V${bottom}A6 6 0 0 0 ${left} ${bottom - 6}Z`,
          ];
    return (
        <g className="stroke-none">
            <rect x={left} y={y} width={w} height={h} rx={r} className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[0]} className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[1]} className="fill-background" />
            {lines.map((l, i) => (
                <text key={i} x={left + 10} y={y + 15.5 + i * 12} className={cn("text-[9px]", out ? "fill-primary-foreground" : "fill-foreground")}>
                    {l}
                </text>
            ))}
            {time && (
                <>
                    <text x={right - (out ? 17 : 8)} y={bottom - 4} textAnchor="end" className={cn("text-[6px]", out ? "fill-primary-foreground/80" : "fill-muted-foreground")}>
                        {time}
                    </text>
                    {out && <path d={`M${right - 15} ${bottom - 6.5}l1.4 1.4 2.6-3M${right - 11.5} ${bottom - 5.1}l.4.4 2.6-3`} className="fill-none stroke-primary-foreground" />}
                </>
            )}
        </g>
    );
}

/** A small rounded chip with the channel's icon and name. */
function ChannelChip({ card }: { card: Card }) {
    const { Icon, name } = CHANNELS[card.channel];
    const w = name.length * 4.3 + 24;
    return (
        <g transform={`translate(${CARD_W - 12 - w} 11)`}>
            <rect width={w} height="16" rx="8" className="fill-background stroke-border" />
            <g transform="translate(5 3)">
                <Icon size={10} stroke={1.6} className="text-muted-foreground" />
            </g>
            <text x="18" y="11" className="fill-muted-foreground stroke-none text-[7.5px]">
                {name}
            </text>
        </g>
    );
}

function Stat({ x, label, value }: { x: number; label: string; value: MotionValue<string> }) {
    return (
        <g className="stroke-none">
            <text x={x} y="117" className="fill-muted-foreground text-[7px]">
                {label}
            </text>
            <motion.text x={x} y="131" className="fill-foreground text-[11px] font-semibold">
                {value}
            </motion.text>
        </g>
    );
}

/** Sent, delivered and replied, counting up together, with the send's progress under them. */
function SendStats({ total, play }: { total: number; play: boolean }) {
    const count = useMotionValue(play ? 0 : total);
    const sent = useTransform(count, (v) => Math.round(v).toLocaleString("en"));
    const delivered = useTransform(count, (v) => Math.round(v * 0.97).toLocaleString("en"));
    const replied = useTransform(count, (v) => Math.round(v * 0.21).toLocaleString("en"));
    const width = useTransform(count, (v) => ((CARD_W - 24) * v) / total);
    useEffect(() => {
        if (!play) return;
        const run = animate(count, total, { duration: 2.2, delay: 0.6, ease: [0.25, 0.1, 0.25, 1] });
        return () => run.stop();
    }, [play, total, count]);
    return (
        <>
            <path d={`M12 106H${CARD_W - 12}`} className="stroke-border" />
            <Stat x={12} label="Sent" value={sent} />
            <Stat x={82} label="Delivered" value={delivered} />
            <Stat x={152} label="Replied" value={replied} />
            <rect x="12" y="140" width={CARD_W - 24} height="3" rx="1.5" className="fill-muted stroke-none" />
            <motion.rect x="12" y="140" height="3" rx="1.5" width={width} className="fill-primary stroke-none" />
        </>
    );
}

/** One card, in its own plane: x right, y down, 0…CARD_W by 0…CARD_H. `play` stages its reveal. */
export function CardBody({ card, play }: { card: Card; play: boolean }) {
    const reveal = (delay: number, from: Record<string, number> = { opacity: 0, y: 6 }) =>
        play ? { initial: from, animate: { opacity: 1, scale: 1, y: 0 }, transition: { ...POP, delay } } : {};
    const initials = card.kind === "chat" ? card.from : card.title.slice(0, 1).toUpperCase();

    return (
        <>
            {/* The slab: its edge, its face, and a hairline just inside the face. */}
            <path d={SHELL} className="fill-background stroke-foreground/45" />
            <rect width={CARD_W} height={CARD_H} rx="13" className="fill-background stroke-foreground/75" />
            <rect x="3" y="3" width={CARD_W - 6} height={CARD_H - 6} rx="10" className="stroke-foreground/8" />

            {/* Header: who, what, and the channel it runs on. */}
            {card.kind === "chat" ? (
                <g className="stroke-none">
                    <circle cx="21" cy="19" r="10" className="fill-muted" />
                    <text x="21" y="22" textAnchor="middle" className="fill-foreground text-[7.5px] font-semibold">
                        {initials}
                    </text>
                    <circle cx="28" cy="26" r="3" className="fill-emerald-500 stroke-background" strokeWidth="1.5" />
                </g>
            ) : (
                <g>
                    <circle cx="21" cy="19" r="10" className="fill-primary stroke-none" />
                    <g transform="translate(14.5 12.5)">
                        {card.kind === "send" ? <IconSpeakerphone size={13} stroke={1.8} className="text-primary-foreground" /> : <IconCalendarCheck size={13} stroke={1.8} className="text-primary-foreground" />}
                    </g>
                </g>
            )}
            <text x="38" y="16.5" className="fill-foreground stroke-none text-[10px] font-semibold">
                {card.title}
            </text>
            <text x="38" y="28" className="fill-muted-foreground stroke-none text-[7.5px]">
                {card.kind === "chat" ? (card.reply ? `${card.meta} · online` : `${card.meta} · just now`) : card.meta}
            </text>
            <ChannelChip card={card} />
            <path d={`M0 38H${CARD_W}`} className="stroke-border" />

            {card.kind === "send" && (
                <>
                    <g className="stroke-none">
                        <text x="12" y="54" className="fill-muted-foreground text-[7.5px]">
                            Audience
                        </text>
                        <rect x="50" y="45" width={card.segment.length * 4.2 + 16} height="13" rx="6.5" className="fill-primary/10 stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" strokeWidth=".8" />
                        <text x="58" y="54" className="fill-primary text-[7.5px] font-medium">
                            {card.segment}
                        </text>
                    </g>
                    <motion.g {...reveal(0.2)}>
                        <Bubble x={CARD_W - 12} y={66} lines={wrap(card.message, 30)} side="out" time="10:24" />
                    </motion.g>
                    <SendStats key={String(play)} total={card.total} play={play} />
                </>
            )}

            {card.kind === "chat" && (
                <>
                    <g className="stroke-none">
                        <path d={`M12 50H${CARD_W / 2 - 18}M${CARD_W / 2 + 18} 50H${CARD_W - 12}`} className="stroke-border" />
                        <text x={CARD_W / 2} y="52.5" textAnchor="middle" className="fill-muted-foreground text-[7px]">
                            Today
                        </text>
                    </g>
                    <motion.g {...reveal(0.15)}>
                        <Bubble x={14} y={60} lines={wrap(card.incoming, 31)} side="in" time="10:22" />
                    </motion.g>
                    {card.reply ? (
                        <>
                            {play && (
                                <motion.g className="stroke-none" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 1.1, times: [0, 0.15, 0.85, 1], delay: 0.6 }}>
                                    <rect x={CARD_W - 50} y="94" width="36" height="17" rx="8.5" className="fill-primary" />
                                    {[0, 1, 2].map((i) => (
                                        <motion.circle
                                            key={i}
                                            cx={CARD_W - 41 + i * 9}
                                            cy="102.5"
                                            r="1.9"
                                            className="fill-primary-foreground"
                                            animate={{ opacity: [0.3, 1, 0.3] }}
                                            transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.12 }}
                                        />
                                    ))}
                                </motion.g>
                            )}
                            <motion.g {...reveal(1.7)}>
                                <Bubble x={CARD_W - 14} y={92} lines={wrap(card.reply, 26)} side="out" time="10:24" />
                            </motion.g>
                        </>
                    ) : (
                        <g className="stroke-none">
                            <text x="14" y="104" className="fill-primary text-[8px]">
                                Culio agent is drafting a reply
                            </text>
                            {[0, 1, 2].map((i) => (
                                <motion.circle
                                    key={i}
                                    cx={136 + i * 6.5}
                                    cy="101.5"
                                    r="1.7"
                                    className="fill-primary"
                                    initial={false}
                                    animate={play ? { opacity: [0.25, 1, 0.25] } : { opacity: 0.6 }}
                                    transition={play ? { duration: 0.8, repeat: Infinity, delay: i * 0.14 } : { duration: 0 }}
                                />
                            ))}
                        </g>
                    )}

                    {/* The composer. */}
                    <rect x="10" y="124" width={CARD_W - 20} height="20" rx="10" className="fill-muted/50 stroke-border" />
                    <g transform="translate(16 128.5)">
                        <IconPaperclip size={11} stroke={1.5} className="text-muted-foreground" />
                    </g>
                    <text x="31" y="137" className="fill-muted-foreground/70 stroke-none text-[7.5px]">
                        Reply on {CHANNELS[card.channel].name}…
                    </text>
                    <circle cx={CARD_W - 20} cy="134" r="7" className="fill-primary stroke-none" />
                    <g transform={`translate(${CARD_W - 25} 129)`}>
                        <IconArrowUp size={10} stroke={2.2} className="text-primary-foreground" />
                    </g>
                </>
            )}

            {card.kind === "booked" && (
                <>
                    {/* The week, with the booked day picked out. */}
                    {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => {
                        const on = i === card.day;
                        const step = (CARD_W - 24) / 7;
                        const x = 12 + i * step;
                        return (
                            <g key={i} className="stroke-none">
                                {on && <motion.rect x={x + 2} y="43" width={step - 4} height="26" rx="7" className="fill-primary" {...reveal(0.1, { opacity: 0, scale: 0.6 })} />}
                                <text x={x + step / 2} y="53" textAnchor="middle" className={cn("text-[7px]", on ? "fill-primary-foreground" : "fill-muted-foreground")}>
                                    {d}
                                </text>
                                <text x={x + step / 2} y="64" textAnchor="middle" className={cn("text-[9px] font-semibold", on ? "fill-primary-foreground" : "fill-foreground/70")}>
                                    {4 + i}
                                </text>
                            </g>
                        );
                    })}

                    {/* The day's grid, and the appointment dropping into its hour. */}
                    {["09:00", "10:00", "11:00"].map((time, i) => (
                        <g key={time}>
                            <text x="12" y={85 + i * 17} className="fill-muted-foreground stroke-none text-[7px]">
                                {time}
                            </text>
                            <path d={`M42 ${82 + i * 17}H${CARD_W - 12}`} strokeDasharray="2 3" className="stroke-border" />
                        </g>
                    ))}
                    <motion.g {...reveal(0.45, { opacity: 0, y: -14 })}>
                        <rect x="42" y="92" width={CARD_W - 54} height="24" rx="6" className="fill-primary/12 stroke-primary" />
                        <rect x="46" y="96.5" width="2.5" height="15" rx="1.25" className="fill-primary stroke-none" />
                        <text x="53" y="102" className="fill-foreground stroke-none text-[8.5px] font-semibold">
                            {card.service}
                        </text>
                        <text x="53" y="111.5" className="fill-muted-foreground stroke-none text-[7px]">
                            {card.slot}–{card.end} · {card.who}
                        </text>
                        <circle cx={CARD_W - 25} cy="104" r="7" className="fill-primary stroke-none" />
                        <motion.path
                            d={`M${CARD_W - 28.5} 104l2.3 2.3 4-4.6`}
                            strokeWidth="1.6"
                            className="stroke-primary-foreground"
                            initial={play ? { pathLength: 0 } : false}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.45, ease: EASE, delay: play ? 0.9 : 0 }}
                        />
                    </motion.g>

                    <path d={`M12 126H${CARD_W - 12}`} className="stroke-border" />
                    <g transform="translate(12 133)">
                        <IconBell size={10} stroke={1.6} className="text-primary" />
                    </g>
                    <text x="26" y="141" className="fill-muted-foreground stroke-none text-[7.5px]">
                        {card.note}
                    </text>
                </>
            )}
        </>
    );
}
