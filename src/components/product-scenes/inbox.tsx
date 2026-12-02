"use client";

import { CX, CY, floorPlane, frontPlane, iso, line } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { FloorLayer, Float, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandWhatsapp, IconCircleCheck, IconClock, IconLock, IconMessage, IconMessageDots, IconUser, type TablerIcon } from "@tabler/icons-react";
import { motion, useInView } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/*
 * The Shared inbox page's How it works scenes, drawn with the home page's isometric
 * hairline kit. Each takes `play`: true runs its story from the start, false shows
 * the finished frame.
 */

/* ---------- Shared pieces ---------- */

/** An upright card standing in the plane at depth y, from world x across `w`, with its bottom at height z. */
function Upright({ x, y, z, w, h, children }: { x: number; y: number; z: number; w: number; h: number; children: ReactNode }) {
    const [fx, fy] = iso(x + w / 2, y, z + h / 2);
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

const BUBBLE_CHAR = 7; // average glyph width at text-[13.5px]

/** A chat bubble sized to its text, with the get started section's curled iMessage tail. `x` is its left edge coming in, its right edge going out. */
function ChatBubble({ x, y, text, side }: { x: number; y: number; text: string; side: "in" | "out" }) {
    const w = text.length * BUBBLE_CHAR + 28;
    const h = 30;
    const out = side === "out";
    const left = out ? x - w : x;
    const right = left + w,
        bottom = y + h;
    const k = 1.3;
    const tail = out
        ? [
              `M${right - 7.2 * k} ${bottom - 12 * k}H${right + 4.8 * k}V${bottom}H${right + 1.8 * k}A${9 * k} ${9 * k} 0 0 1 ${right - 7.2 * k} ${bottom - 9 * k}Z`,
              `M${right} ${bottom - 12 * k}H${right + 6 * k}V${bottom}A${6 * k} ${6 * k} 0 0 1 ${right} ${bottom - 6 * k}Z`,
          ]
        : [
              `M${left + 7.8 * k} ${bottom - 12 * k}H${left - 4.2 * k}V${bottom}H${left - 1.2 * k}A${9 * k} ${9 * k} 0 0 0 ${left + 7.8 * k} ${bottom - 9 * k}Z`,
              `M${left} ${bottom - 12 * k}H${left - 6 * k}V${bottom}A${6 * k} ${6 * k} 0 0 0 ${left} ${bottom - 6 * k}Z`,
          ];
    return (
        <g className="stroke-none">
            <rect x={left} y={y} width={w} height={h} rx={h / 2} className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[0]} className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[1]} className="fill-background" />
            <text x={left + 14} y={y + 20} className={cn("text-[13.5px]", out ? "fill-primary-foreground" : "fill-foreground")}>
                {text}
            </text>
        </g>
    );
}

/** Which beat of a scripted story is showing: counts up through `times` (seconds) when playing, sits at the end when not. */
function useStage(play: boolean, times: readonly number[]) {
    const [stage, setStage] = useState(0);
    useEffect(() => {
        if (!play) return;
        const timers = times.map((t, i) => setTimeout(() => setStage(i + 1), t * 1000));
        return () => timers.forEach(clearTimeout);
    }, [play, times]);
    return play ? stage : times.length;
}

/** A trace on the floor between two points; it fills in orange once `lit`. */
function Trace({ points, lit, play }: { points: [number, number][]; lit: boolean; play: boolean }) {
    const d = line(points.map(([x, y]) => iso(x, y, 0)));
    return (
        <g>
            <FloorLayer>
                <path d={d} strokeWidth="1.2" strokeDasharray="3 4" className="stroke-foreground/35" />
            </FloorLayer>
            <motion.path
                d={d}
                strokeWidth="3"
                className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]"
                initial={play ? { pathLength: 0, opacity: 0 } : false}
                animate={lit ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                transition={{ duration: 0.5, ease: [0.45, 0, 0.25, 1] }}
            />
        </g>
    );
}

/* ---------- 1. Connect your channels ---------- */

const TRAY = { x0: -80, y0: -80, x1: 100, y1: 100 };
const SOURCES: { name: string; Icon: TablerIcon; x: number; y: number; wire: [number, number][]; delay: number }[] = [
    { name: "WhatsApp", Icon: IconBrandWhatsapp, x: -190, y: 10, wire: [[-190 + TILE, 10], [TRAY.x0, 10]], delay: 0.45 },
    { name: "SMS", Icon: IconMessage, x: 10, y: -190, wire: [[10, -190 + TILE], [10, TRAY.y0]], delay: 0.85 },
];
// Conversations as they land in the one list, oldest at the back: which channel each came from.
const LANDED = [0, 1, 0, 1];
const LANE_HALF = 15;
const laneY = (index: number) => TRAY.y0 + 26 + index * 41;

/** One conversation in the tray: a thin slab with its channel, two lines of text and a time. */
function TrayRow({ index, newest, play }: { index: number; newest: boolean; play: boolean }) {
    const y = laneY(index);
    const x0 = TRAY.x0 + 12,
        x1 = TRAY.x1 - 12;
    const { Icon, delay } = SOURCES[LANDED[index]];
    const at = delay + 0.75 + Math.floor(index / 2) * 0.9;
    return (
        <motion.g {...reveal(play, { opacity: 0, y: -26 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: at })}>
            <Slab x0={x0} y0={y - LANE_HALF} x1={x1} y1={y + LANE_HALF} r={8} z0={8} z1={13} top={newest ? "stroke-primary" : undefined} />
            <g transform={floorPlane(13)}>
                <g transform={`translate(${x0 + 8} ${y - 8})`}>
                    <Icon size={16} stroke={1.3} className={newest ? "text-primary" : "text-foreground opacity-55"} />
                </g>
                <rect x={x0 + 32} y={y - 6} width="68" height="5" rx="2.5" className="fill-foreground/30 stroke-none" />
                <rect x={x0 + 32} y={y + 3} width="44" height="4" rx="2" className="fill-foreground/12 stroke-none" />
                <rect x={x1 - 26} y={y - 6} width="16" height="4" rx="2" className="fill-foreground/15 stroke-none" />
                {newest && <circle cx={x1 - 18} cy={y + 5} r="3" className="fill-primary stroke-none" />}
            </g>
        </motion.g>
    );
}

function ChannelsScene({ play }: { play: boolean }) {
    const trayFront = iso(TRAY.x1, TRAY.y1, 8);
    return (
        <Scene view={[CX - 245, CY - 172, 490, 318]} label="WhatsApp and SMS connected to one inbox, where chats from both channels land in a single list.">
            {SOURCES.map(({ name, wire, delay }) => (
                <Wire key={name} points={wire} live play={play} delay={delay} duration={0.8} repeat />
            ))}
            {SOURCES.map(({ name, Icon, x, y, delay }) => {
                const [px, py] = iso(x, y, 7);
                return (
                    <motion.g key={name} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay })}>
                        <Tile x={x} y={y} Icon={Icon} />
                        <TileGlow x={x} y={y} play={play} delay={delay} />
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: delay + 0.1 })}>
                            <Pill x={px} y={py - 44} text={`${name} ✓`} />
                        </motion.g>
                    </motion.g>
                );
            })}

            {/* The inbox: one tray, one list, both channels. */}
            <Slab x0={TRAY.x0} y0={TRAY.y0} x1={TRAY.x1} y1={TRAY.y1} r={16} z0={0} z1={8} />
            {LANDED.map((_, index) => (
                <TrayRow key={index} index={index} newest={index === LANDED.length - 1} play={play} />
            ))}

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.9 })}>
                <Pill x={trayFront[0] + 6} y={trayFront[1] + 30} text="One inbox for both" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Invite your team ---------- */

const TEAM = ["Efua", "Kojo", "Esi", "Yaw", "Abena"];
const SEAT = 22; // a seat's radius
const SEAT_Z = 9;
const SEAT_STEP = 50;
const SEAT_SHIFT = 30;
// Seats stand on the (t, -t) diagonal, so they sit side by side across the screen.
const seatAt = (index: number): [number, number] => {
    const t = (index - (TEAM.length - 1) / 2) * SEAT_STEP;
    return [t + SEAT_SHIFT, -t + SEAT_SHIFT];
};
const NEW_CHAT: [number, number] = [-95, -95];
const ROTATE_FROM = 2.3;
const ROTATE_SECONDS = 0.8;
const ROTATE_REST = 1;
const RULES = ["By hand", "In rotation", "By branch"];
const RULE = 1;

/** Which seat the next chat goes to: steps round the team while playing and in view, -1 until the team is in. */
function useRotation(play: boolean, ref: React.RefObject<Element | null>) {
    const inView = useInView(ref, { amount: 0.3 });
    const [seat, setSeat] = useState(-1);
    useEffect(() => {
        if (!play || !inView) return;
        const timer = setTimeout(() => setSeat((s) => (s + 1) % TEAM.length), (seat < 0 ? ROTATE_FROM : ROTATE_SECONDS) * 1000);
        return () => clearTimeout(timer);
    }, [play, inView, seat]);
    return play ? seat : ROTATE_REST;
}

function TeamScene({ play }: { play: boolean }) {
    const ref = useRef<SVGGElement>(null);
    const next = useRotation(play, ref);
    const join = (index: number) => 0.25 + index * 0.22;
    const [nx, ny] = NEW_CHAT;
    const [tx, ty] = iso(nx, ny, 7);
    return (
        <Scene view={[CX - 262, CY - 164, 524, 270]} label="Five team seats filled on Core, with new chats shared out to each teammate in rotation.">
            <g ref={ref}>
                {/* A line from the new chat to every seat; the one getting the next chat runs orange. */}
                {TEAM.map((name, index) => (
                    <Trace key={name} points={[[nx, ny], seatAt(index)]} lit={next === index} play={play} />
                ))}
                <Tile x={nx} y={ny} Icon={IconMessageDots} lit={next >= 0} />
                <Pill x={tx} y={ty - 44} text="New chat" />

                {TEAM.map((name, index) => {
                    const [x, y] = seatAt(index);
                    const [lx, ly] = iso(x, y, 0);
                    const on = next === index;
                    return (
                        <g key={name}>
                            {/* The empty seat, waiting for an invite. */}
                            <g transform={floorPlane(0)}>
                                <circle cx={x} cy={y} r={SEAT + 4} strokeDasharray="2 3" className="stroke-foreground/25" />
                            </g>
                            <motion.g {...reveal(play, { opacity: 0, y: -24 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: join(index) })}>
                                <motion.g initial={false} animate={{ y: on ? -5 : 0 }} transition={SETTLE}>
                                    <Slab x0={x - SEAT} y0={y - SEAT} x1={x + SEAT} y1={y + SEAT} r={SEAT} z0={0} z1={SEAT_Z} top={on ? "stroke-primary" : undefined} />
                                    <g transform={floorPlane(SEAT_Z)}>
                                        <g transform={`translate(${x - 11} ${y - 11})`}>
                                            <IconUser size={22} stroke={1.3} className={cn("transition-[color,opacity] duration-300", on ? "text-primary" : "text-foreground opacity-55")} />
                                        </g>
                                    </g>
                                </motion.g>
                                <Float x={lx} y={ly + 44}>
                                    <text x={lx} y={ly + 48} textAnchor="middle" className={cn("stroke-none text-[12px] transition-colors duration-300", on ? "fill-primary font-semibold" : "fill-muted-foreground")}>
                                        {name}
                                    </text>
                                </Float>
                            </motion.g>
                        </g>
                    );
                })}

                {/* How new chats are shared out, and the seat count. */}
                {RULES.map((rule, index) => (
                    <motion.g key={rule} {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1.5 + index * 0.12 })}>
                        <Pill x={CX - 192} y={CY - 140 + index * 36} text={index === RULE ? `${rule} ✓` : rule} tone={index === RULE ? "live" : "muted"} />
                    </motion.g>
                ))}
                <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: join(TEAM.length - 1) + 0.4 })}>
                    <Pill x={CX + 188} y={CY - 140} text="5 of 5 seats on Core" />
                </motion.g>
            </g>
        </Scene>
    );
}

/* ---------- 3. Reply and track ---------- */

// Beats: the question shows, a note is left, a saved reply goes out, the status moves to waiting, then converted.
const TRACK_TIMES = [0.5, 1.1, 1.7, 2.2, 3.0, 3.3] as const;
const STATUSES: { label: string; Icon: TablerIcon; x: number }[] = [
    { label: "Open", Icon: IconMessageDots, x: -30 },
    { label: "Waiting on customer", Icon: IconClock, x: 80 },
    { label: "Converted", Icon: IconCircleCheck, x: 190 },
];
const RAIL_Y = -60;
const THREAD: [number, number] = [-29, 115];
const THREAD_W = 220;
const THREAD_H = 186;

function TrackScene({ play }: { play: boolean }) {
    const stage = useStage(play, TRACK_TIMES);
    // Which status the chat is in: 0 open, 1 waiting on customer, 2 converted.
    const status = stage >= 5 ? 2 : stage >= 4 ? 1 : 0;
    const chip = ["Open", "Waiting", "Converted"][status];
    const pop = (from: number) => reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26, delay: from });
    const [cx, cy] = THREAD;
    const last = STATUSES[STATUSES.length - 1];
    const [bx, by] = iso(last.x, RAIL_Y, 7);
    return (
        <Scene view={[CX - 238, CY - 244, 572, 376]} label="Ama's chat with an internal note and a saved reply, its status moving from open to waiting on customer to converted, with a GH₵ 250 booking recorded.">
            {/* The status rail. */}
            {STATUSES.slice(0, -1).map(({ x }, index) => (
                <Trace
                    key={x}
                    points={[
                        [x + TILE, RAIL_Y],
                        [STATUSES[index + 1].x - TILE, RAIL_Y],
                    ]}
                    lit={status > index}
                    play={play}
                />
            ))}
            {STATUSES.map(({ label, Icon, x }, index) => {
                const [px, py] = iso(x, RAIL_Y, 7);
                const on = status === index;
                const done = status > index;
                return (
                    <motion.g key={label} {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.2 + index * 0.1 })}>
                        <motion.g initial={false} animate={{ y: on ? -5 : 0 }} transition={SETTLE}>
                            <Tile x={x} y={RAIL_Y} Icon={Icon} lit={on} />
                        </motion.g>
                        <Pill x={px + 40 + (label.length * 5.8 + 20) / 2} y={py - 26} text={done ? `${label} ✓` : label} tone={on ? "live" : done ? "plain" : "muted"} />
                    </motion.g>
                );
            })}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: TRACK_TIMES[5] })}>
                <path d={`M${bx} ${by + 30}V${by + 40}`} strokeDasharray="2 2" className="stroke-foreground/40" />
                <Pill x={bx} y={by + 54} text="Booking · GH₵ 250" />
            </motion.g>

            {/* Ama's thread, standing over her channel. */}
            <Tile x={cx} y={cy} Icon={IconBrandWhatsapp} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright x={cx - THREAD_W / 2} y={cy} z={40} w={THREAD_W} h={THREAD_H}>
                    <g className="stroke-none">
                        <circle cx="26" cy="25" r="13" className="fill-muted" />
                        <text x="26" y="29" textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
                            AB
                        </text>
                    </g>
                    <Label x={46} y={22} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={46} y={36} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp · Hot
                    </Label>
                    <rect x="142" y="14" width="66" height="20" rx="10" className={cn("transition-colors duration-300", status === 2 ? "fill-primary/10 stroke-primary" : "fill-background stroke-foreground/30")} />
                    <Label x={175} y={28} anchor="middle" className={cn("text-[10.5px] font-medium transition-colors duration-300", status === 2 ? "fill-primary" : "fill-foreground")}>
                        {chip}
                    </Label>
                    <path d={`M0 46H${THREAD_W}`} className="stroke-border" />

                    {stage >= 1 && (
                        <motion.g {...pop(0)}>
                            <ChatBubble x={16} y={56} text="Free on Sat morning?" side="in" />
                        </motion.g>
                    )}
                    {/* An internal note: only the team sees it. */}
                    {stage >= 2 && (
                        <motion.g {...pop(0)}>
                            <rect x="14" y="96" width={THREAD_W - 28} height="26" rx="8" strokeDasharray="3 3" className="fill-muted/60 stroke-foreground/35" />
                            <g transform="translate(22 102)">
                                <IconLock size={14} stroke={1.3} className="text-muted-foreground" />
                            </g>
                            <Label x={42} y={113} className="fill-muted-foreground text-[11px]">
                                Note · first visit, braids
                            </Label>
                        </motion.g>
                    )}
                    {/* A saved reply, sent by the team. */}
                    {stage >= 3 && (
                        <motion.g {...pop(0)}>
                            <Label x={THREAD_W - 16} y={140} anchor="end" className="fill-muted-foreground text-[10px]">
                                Saved reply
                            </Label>
                            <ChatBubble x={THREAD_W - 18} y={146} text="Sat 10:00 is free!" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const inboxScenes = [ChannelsScene, TeamScene, TrackScene] as const;
