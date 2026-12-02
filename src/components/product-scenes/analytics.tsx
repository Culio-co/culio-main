"use client";

import { CX, CY, floorPlane, frontPlane, hull, iso, line, rounded } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE, Tile, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBolt, IconMessageCircle, IconSpeakerphone, IconInbox } from "@tabler/icons-react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, type ReactNode } from "react";

/*
 * The Analytics page's How it works scenes, drawn with the home page's isometric
 * hairline kit. Each takes `play`: true runs its little story from the start,
 * false shows the finished frame.
 */

/**
 * An upright card standing in the plane at depth y, from world x across `w`, with its bottom at height z.
 * It shrinks about the middle of its bottom edge when the scene is drawn large, so it stays seated on whatever is under it.
 */
function Upright({ x, y, z, w, h, children }: { x: number; y: number; z: number; w: number; h: number; children: ReactNode }) {
    const [fx, fy] = iso(x + w / 2, y, z);
    return (
        <Float x={fx} y={fy}>
            <g transform={frontPlane(y)}>
                <g transform={`translate(${x} ${-(z + h)})`}>
                    <rect width={w} height={h} rx="14" className="fill-background stroke-foreground/60" />
                    {children}
                </g>
            </g>
        </Float>
    );
}

/** Text inside an upright card. */
function Label({ x, y, children, className, anchor }: { x: number; y: number; children: ReactNode; className?: string; anchor?: "start" | "middle" | "end" }) {
    return (
        <text x={x} y={y} textAnchor={anchor} className={cn("fill-foreground stroke-none text-[12.5px]", className)}>
            {children}
        </text>
    );
}

/** A number that counts up from zero while playing, or shows its final value. */
function Count({ to, suffix = "", play, delay, x, y, className }: { to: number; suffix?: string; play: boolean; delay: number; x: number; y: number; className?: string }) {
    const value = useMotionValue(play ? 0 : to);
    const text = useTransform(value, (v) => `${Math.round(v)}${suffix}`);
    useEffect(() => {
        if (!play) return;
        const controls = animate(value, to, { duration: 1.6, delay, ease: [0.2, 0.7, 0.3, 1] });
        return () => controls.stop();
    }, [play, value, to, delay]);
    return (
        <motion.text x={x} y={y} className={cn("fill-foreground stroke-none", className)}>
            {text}
        </motion.text>
    );
}

/* ---------- 1. Start messaging ---------- */

const PANEL = { x: -102, y: -12, z: 10, w: 242, h: 122 };
// Shorter than the panel, so the panel still looks seated when it is drawn smaller.
const BOARD = { x0: PANEL.x + 24, y0: PANEL.y - 28, x1: PANEL.x + PANEL.w - 24, y1: PANEL.y + 28 };
const KPIS: { label: string; to: number; suffix?: string }[] = [
    { label: "Leads", to: 38 },
    { label: "Replies", to: 112 },
    { label: "Reply time", to: 4, suffix: "m" },
    { label: "Bookings", to: 9 },
];
// The replies trend across the week, as heights in the panel's sparkline strip.
const TREND = [6, 9, 7, 12, 11, 15, 19];

function FillScene({ play }: { play: boolean }) {
    const chats = { x: -186, y: -4 };
    const sends = { x: -50, y: 96 };
    const spark = TREND.map((v, i): [number, number] => [14 + (i * (PANEL.w - 28)) / (TREND.length - 1), 112 - v * 0.8]);
    const [cx, cy] = iso(chats.x, chats.y, 7);
    const [sx, sy] = iso(sends.x, sends.y, 7);
    return (
        <Scene view={[CX - 267, CY - 221, 440, 330]} label="Chats and a campaign feeding the analytics overview, where leads, replies, reply time and bookings count up as messages flow.">
            {/* Chats and campaigns keep flowing into the board while the scene is up. */}
            <Wire points={[[chats.x + 28, chats.y], [BOARD.x0, chats.y]]} live play={play} delay={0.3} duration={0.9} repeat />
            <Wire points={[[sends.x, sends.y - 28], [sends.x, BOARD.y1]]} live play={play} delay={0.75} duration={0.9} repeat />
            <Tile x={chats.x} y={chats.y} Icon={IconMessageCircle} lit />
            <Pill x={cx} y={cy - 42} text="Chats" />

            <Slab {...BOARD} r={14} z0={0} z1={10} />
            <g transform={floorPlane(10)}>
                <path d={`M${BOARD.x0 + 8} ${PANEL.y}H${BOARD.x1 - 8}`} strokeWidth="2" className="stroke-foreground/25" />
            </g>

            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...PANEL}>
                    <Label x={14} y={23} className="text-[12.5px] font-semibold">
                        Overview
                    </Label>
                    <circle cx="82" cy="19" r="3" className="fill-primary stroke-none" />
                    {play && (
                        <motion.circle
                            cx="82"
                            cy="19"
                            r="3"
                            className="stroke-primary"
                            initial={{ scale: 1, opacity: 0.8 }}
                            animate={{ scale: 2.6, opacity: 0 }}
                            transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                        />
                    )}
                    <Label x={PANEL.w - 14} y={23} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        This week
                    </Label>
                    <path d={`M0 34H${PANEL.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    {KPIS.map(({ label, to, suffix }, index) => (
                        <g key={label}>
                            <Label x={14 + index * 57} y={51} className="fill-muted-foreground text-[10px]">
                                {label}
                            </Label>
                            <Count x={14 + index * 57} y={72} to={to} suffix={suffix} play={play} delay={0.5 + index * 0.15} className="text-[17px] font-semibold" />
                        </g>
                    ))}
                    <motion.path
                        d={`${line(spark)}V114H14Z`}
                        className="fill-foreground/5 stroke-none"
                        {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.6, delay: 1.9 })}
                    />
                    <motion.path d={line(spark)} strokeWidth="1.3" className="stroke-foreground/55" {...reveal(play, { pathLength: 0 }, { pathLength: 1 }, { duration: 1.8, delay: 0.5, ease: "easeInOut" })} />
                </Upright>
            </motion.g>

            <Tile x={sends.x} y={sends.y} Icon={IconSpeakerphone} lit />
            <Pill x={sx} y={sy - 42} text="Campaigns" />
        </Scene>
    );
}

/* ---------- 2. Record conversions ---------- */

const THREAD = { x: -276, y: 20, z: 46, w: 206, h: 100 };
const INBOX = { x: -170, y: 20 };
const POT = { x: 44, y: 20, half: 26 }; // the conversions pile
const AUTO = { x: 44, y: -122 };
const CHIP_ROW: [string, number, number][] = [
    ["Booking", 12, 54],
    ["Quote", 70, 44],
    ["Sale", 118, 36],
    ["Visit", 158, 36],
];
const TOKEN = 11; // a token's height plus the gap above it
const KEPT = 3; // conversions already on the pile

/** One conversion token on the pile, `index` tokens up. */
function Token({ index, lit }: { index: number; lit?: boolean }) {
    const { x, y, half } = POT;
    return <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={half} z0={index * TOKEN} z1={index * TOKEN + 7} top={lit ? "stroke-primary fill-primary/15" : undefined} />;
}

function RecordScene({ play }: { play: boolean }) {
    const marked = 0.75;
    const fromInbox = 1.0;
    const fromAuto = 2.0;
    const [ax, ay] = iso(AUTO.x, AUTO.y, 7);
    const top = iso(POT.x, POT.y, (KEPT + 2) * TOKEN);
    return (
        <Scene view={[CX - 268, CY - 286, 495, 350]} label="A conversion marked as a booking from Ama's conversation, and a quote marked by an automation, each adding to the conversions count.">
            <Wire points={[[AUTO.x, AUTO.y + 28], [AUTO.x, POT.y - POT.half]]} live play={play} delay={fromAuto} duration={0.7} />
            <motion.g {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: fromAuto })}>
                <Tile x={AUTO.x} y={AUTO.y} Icon={IconBolt} />
                <TileGlow x={AUTO.x} y={AUTO.y} play={play} delay={fromAuto} />
                <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: fromAuto + 0.1 })}>
                    <Pill x={ax} y={ay - 42} text="Automation · Quote" />
                </motion.g>
            </motion.g>

            <Wire points={[[INBOX.x + 28, INBOX.y], [POT.x - POT.half, POT.y]]} live play={play} delay={fromInbox} duration={0.8} />
            <Tile x={INBOX.x} y={INBOX.y} Icon={IconInbox} />
            <TileGlow x={INBOX.x} y={INBOX.y} play={play} delay={fromInbox} />

            {/* The pile: conversions so far, then the two new ones landing. */}
            {Array.from({ length: KEPT }, (_, index) => (
                <Token key={index} index={index} />
            ))}
            <motion.g {...reveal(play, { opacity: 0, y: -30 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.2, visualDuration: 0.55, delay: fromInbox + 0.75 })}>
                <Token index={KEPT} lit />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: -30 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.2, visualDuration: 0.55, delay: fromAuto + 0.65 })}>
                <Token index={KEPT + 1} lit />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: fromAuto + 1 })}>
                <path d={`M${top[0] - 50} ${top[1] + 2}V${top[1] - 18}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={top[0] - 50} y={top[1] - 32} text="14 conversions" tone="live" />
            </motion.g>

            {/* Ama's conversation, floating over the inbox, where a teammate marks the booking. */}
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...THREAD}>
                    <circle cx="24" cy="23" r="11" className="fill-muted stroke-none" />
                    <Label x={24} y={26.5} anchor="middle" className="text-[8.5px] font-semibold">
                        AB
                    </Label>
                    <Label x={42} y={21} className="text-[12.5px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={42} y={34} className="fill-muted-foreground text-[10px]">
                        “Saturday 10:00 works!”
                    </Label>
                    <path d={`M0 46H${THREAD.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    <Label x={12} y={63} className="fill-muted-foreground text-[10.5px]">
                        Mark conversion
                    </Label>
                    {CHIP_ROW.map(([chip, x, w], index) => (
                        <g key={chip}>
                            <rect x={x} y="71" width={w} height="20" rx="10" className="fill-background stroke-foreground/30" />
                            {index === 0 && (
                                <motion.rect x={x} y="71" width={w} height="20" rx="10" className="fill-primary stroke-none" {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.25, delay: marked })} />
                            )}
                            <Label x={x + w / 2} y={85} anchor="middle" className={cn("text-[10.5px]", index === 0 && "fill-primary-foreground font-medium")}>
                                {chip}
                            </Label>
                        </g>
                    ))}
                    {/* Until it is picked, the booking chip's label reads in the normal colour. */}
                    {play && (
                        <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.25, delay: marked }}>
                            <rect x={CHIP_ROW[0][1]} y="71" width={CHIP_ROW[0][2]} height="20" rx="10" className="fill-background stroke-foreground/30" />
                            <Label x={CHIP_ROW[0][1] + CHIP_ROW[0][2] / 2} y={85} anchor="middle" className="text-[10.5px]">
                                Booking
                            </Label>
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Compare periods ---------- */

const METRICS = [
    { label: "Leads", before: 60, now: 84, change: "+40%" },
    { label: "Replies", before: 90, now: 112, change: "+24%" },
    { label: "Bookings", before: 40, now: 64, change: "+60%" },
    { label: "Opt-outs", before: 22, now: 14, change: "−36%" },
];
const LIT = 2; // the metric the scene points at
const SPOT = 70; // world units between metrics, along the screen's left-to-right diagonal
const PLINTH = 26;
const PLINTH_Z = 6;
const COL = 7; // half a column's footprint
const PAIR = 10; // how far each column of a pair sits from the plinth's centre

/** A column on a plinth that grows to `height`: solid for this period, dashed for the one before. */
function Column({ x, y, height, play, delay, ghost, lit }: { x: number; y: number; height: number; play: boolean; delay: number; ghost?: boolean; lit?: boolean }) {
    const h = useMotionValue(play ? 0 : height);
    useEffect(() => {
        if (!play) return;
        const controls = animate(h, height, { type: "spring", bounce: 0, visualDuration: 0.7, delay });
        return () => controls.stop();
    }, [play, h, height, delay]);
    const ring = rounded(x - COL, y - COL, x + COL, y + COL, 4, 4);
    const shell = useTransform(h, (v) => `${line(hull([...ring.map(([u, w]) => iso(u, w, PLINTH_Z)), ...ring.map(([u, w]) => iso(u, w, PLINTH_Z + Math.max(v, 0.5)))]))}Z`);
    const lift = useTransform(h, (v) => -v);
    return (
        <>
            <motion.path d={shell} strokeDasharray={ghost ? "3 3" : undefined} className={ghost ? "fill-muted/50 stroke-foreground/40" : "fill-background stroke-foreground/50"} />
            <motion.g style={{ y: lift }}>
                <g transform={floorPlane(PLINTH_Z)}>
                    <rect
                        x={x - COL}
                        y={y - COL}
                        width={COL * 2}
                        height={COL * 2}
                        rx="4"
                        strokeDasharray={ghost ? "3 3" : undefined}
                        className={ghost ? "fill-muted stroke-foreground/40" : lit ? "fill-primary/15 stroke-primary" : "fill-background stroke-foreground/50"}
                    />
                </g>
            </motion.g>
        </>
    );
}

function CompareScene({ play }: { play: boolean }) {
    const spots = METRICS.map((_, index) => (index - (METRICS.length - 1) / 2) * SPOT);
    const compareAt = 1.0;
    const [, floorY] = iso(0, 0, 0);
    const legend = { x: CX - 196, y: CY - 176 };
    return (
        <Scene view={[CX - 236, CY - 204, 472, 300]} label="This month's leads, replies, bookings and opt-outs beside last month's, with bookings up 60%.">
            {/* Legend: this period, then the period it is compared with. */}
            <Float x={legend.x} y={legend.y}>
                <rect x={legend.x} y={legend.y - 6} width="12" height="12" rx="3" className="fill-background stroke-foreground/60" />
                <text x={legend.x + 19} y={legend.y + 4.5} className="fill-foreground stroke-none text-[12px]">
                    This month
                </text>
                <motion.g {...reveal(play, { opacity: 0, x: -6 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: compareAt - 0.2 })}>
                    <rect x={legend.x + 98} y={legend.y - 6} width="12" height="12" rx="3" strokeDasharray="2 2" className="fill-muted stroke-foreground/50" />
                    <text x={legend.x + 117} y={legend.y + 4.5} className="fill-muted-foreground stroke-none text-[12px]">
                        vs last month
                    </text>
                </motion.g>
            </Float>

            {METRICS.map(({ label, before, now, change }, index) => {
                const t = spots[index];
                const [lx] = iso(t, -t, 0);
                const tip = iso(t + PAIR, -t - PAIR, PLINTH_Z + Math.max(now, before));
                return (
                    <g key={label}>
                        <Slab x0={t - PLINTH} y0={-t - PLINTH} x1={t + PLINTH} y1={-t + PLINTH} r={9} z0={0} z1={PLINTH_Z} />
                        {/* Last period on the left of each pair, this period on the right. */}
                        <Column x={t - PAIR} y={-t + PAIR} height={before} play={play} delay={compareAt + index * 0.12} ghost />
                        <Column x={t + PAIR} y={-t - PAIR} height={now} play={play} delay={0.15 + index * 0.1} lit={index === LIT} />
                        <Float x={lx} y={floorY + 46}>
                        <text x={lx} y={floorY + 50} textAnchor="middle" className={cn("stroke-none text-[11.5px]", index === LIT ? "fill-primary font-semibold" : "fill-muted-foreground")}>
                            {label}
                        </text>
                        </Float>
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: compareAt + 0.7 + index * 0.15 })}>
                            <Pill x={lx} y={tip[1] - 26} text={change} tone={index === LIT ? "live" : "plain"} />
                        </motion.g>
                    </g>
                );
            })}
        </Scene>
    );
}

export const analyticsScenes = [FillScene, RecordScene, CompareScene] as const;
