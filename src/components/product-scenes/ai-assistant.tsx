"use client";

import { CX, CY, floorPlane, frontPlane, iso, line } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Hub, Pill, reveal, Scene, SETTLE, Tile, TILE, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandWhatsapp, IconId, IconListDetails, IconMessage, IconRoute, IconSparkles, type TablerIcon } from "@tabler/icons-react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/*
 * The AI assistant page's How it works scenes, drawn with the home page's isometric
 * hairline kit. The helper only ever drafts, sums up and suggests: every scene keeps
 * a person between it and the customer. Each takes `play`: true runs its story from
 * the start, false shows the finished frame.
 */

/* ---------- Shared pieces ---------- */

/** An upright card standing in the plane at depth y, from world x across `w`, with its bottom at height z. */
function Upright({ x, y, z, w, h, bare, children }: { x: number; y: number; z: number; w: number; h: number; bare?: boolean; children: ReactNode }) {
    const [fx, fy] = iso(x + w / 2, y, z + h / 2);
    return (
        <Float x={fx} y={fy}>
            <g transform={frontPlane(y)}>
                <g transform={`translate(${x} ${-(z + h)})`}>
                    {!bare && <rect width={w} height={h} rx="14" className="fill-background stroke-foreground/60" />}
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

/** A customer's chat bubble sized to its text, with the get started section's curled tail on the left. */
function InBubble({ x, y, text }: { x: number; y: number; text: string }) {
    const w = text.length * BUBBLE_CHAR + 28;
    const h = 30;
    const bottom = y + h;
    const k = 1.3;
    return (
        <g className="stroke-none">
            <rect x={x} y={y} width={w} height={h} rx={h / 2} className="fill-muted" />
            <path d={`M${x + 7.8 * k} ${bottom - 12 * k}H${x - 4.2 * k}V${bottom}H${x - 1.2 * k}A${9 * k} ${9 * k} 0 0 0 ${x + 7.8 * k} ${bottom - 9 * k}Z`} className="fill-muted" />
            <path d={`M${x} ${bottom - 12 * k}H${x - 6 * k}V${bottom}A${6 * k} ${6 * k} 0 0 0 ${x} ${bottom - 6 * k}Z`} className="fill-background" />
            <text x={x + 14} y={y + 20} className="fill-foreground text-[13.5px]">
                {text}
            </text>
        </g>
    );
}

/** A round avatar with initials, for card headers. */
function Avatar({ cx, cy, r, initials, dark }: { cx: number; cy: number; r: number; initials: string; dark?: boolean }) {
    return (
        <g className="stroke-none">
            <circle cx={cx} cy={cy} r={r} className={dark ? "fill-foreground" : "fill-muted"} />
            <text x={cx} y={cy + r * 0.3} textAnchor="middle" className={cn("font-semibold", dark ? "fill-background" : "fill-foreground")} fontSize={r * 0.78}>
                {initials}
            </text>
        </g>
    );
}

/** An orange flash over a lid at height z: it brightens, then spreads and fades. */
function LidFlash({ x, y, half, r, z, delay = 0 }: { x: number; y: number; half: number; r: number; z: number; delay?: number }) {
    return (
        <g transform={floorPlane(z)}>
            <motion.rect
                x={x - half}
                y={y - half}
                width={half * 2}
                height={half * 2}
                rx={r}
                className="stroke-primary"
                initial={{ opacity: 0, scale: 1 }}
                animate={{ opacity: [0, 1, 0], scale: [1, 1, 1.25] }}
                transition={{ duration: 0.8, delay, ease: "easeOut" }}
            />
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

/* ---------- 1. Open a conversation ---------- */

const LIST = { x0: -190, x1: -66, y0: -24, y1: 112 };
const ROW_HALF = 17;
const ROWS: { y: number; Icon: TablerIcon }[] = [
    { y: 0, Icon: IconMessage },
    { y: 44, Icon: IconBrandWhatsapp },
    { y: 88, Icon: IconMessage },
];
const PICKED = 1;
const HELPER: [number, number] = [40, -40];
const OPEN_AT = 0.7;

/** One conversation in the inbox list: a thin slab with an avatar, two lines of text and its channel. */
function ListRow({ y, Icon, picked, play }: { y: number; Icon: TablerIcon; picked: boolean; play: boolean }) {
    const x0 = LIST.x0 + 10,
        x1 = LIST.x1 - 10;
    return (
        <motion.g {...(picked ? reveal(play, { y: 0 }, { y: -5 }, { ...SETTLE, delay: OPEN_AT }) : { initial: false })}>
            <Slab x0={x0} y0={y - ROW_HALF} x1={x1} y1={y + ROW_HALF} r={8} z0={6} z1={11} />
            <g transform={floorPlane(11)}>
                {picked && (
                    <motion.rect
                        x={x0}
                        y={y - ROW_HALF}
                        width={x1 - x0}
                        height={ROW_HALF * 2}
                        rx="8"
                        strokeWidth="1.5"
                        className="fill-primary/8 stroke-primary"
                        {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: OPEN_AT })}
                    />
                )}
                <circle cx={x0 + 16} cy={y} r="8" className="fill-muted stroke-foreground/30" />
                <rect x={x0 + 30} y={y - 7} width="50" height="5" rx="2.5" className={cn("stroke-none", picked ? "fill-foreground/45" : "fill-foreground/25")} />
                <rect x={x0 + 30} y={y + 3} width="32" height="4" rx="2" className="fill-foreground/12 stroke-none" />
                <g transform={`translate(${x1 - 22} ${y - 8})`}>
                    <Icon size={16} stroke={1.3} className={picked ? "text-primary" : "text-foreground opacity-45"} />
                </g>
            </g>
        </motion.g>
    );
}

function OpenScene({ play }: { play: boolean }) {
    const [hx, hy] = HELPER;
    const lid = iso(hx, hy, 26);
    const pickedY = ROWS[PICKED].y;
    return (
        <Scene view={[CX - 275, CY - 262, 540, 330]} label="Ama's WhatsApp chat is opened from the inbox list, and the AI helper reads that one thread.">
            {/* The inbox list. */}
            <motion.g {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Slab x0={LIST.x0} y0={LIST.y0} x1={LIST.x1} y1={LIST.y1} r={14} z0={0} z1={6} />
                {ROWS.map(({ y, Icon }, index) => (
                    <ListRow key={y} y={y} Icon={Icon} picked={index === PICKED} play={play} />
                ))}
            </motion.g>

            {/* Opening the chat hands that thread, and only that thread, to the helper. */}
            <Wire
                points={[
                    [LIST.x1, pickedY],
                    [hx, pickedY],
                    [hx, hy + 44],
                ]}
                live
                play={play}
                delay={OPEN_AT + 0.2}
                duration={0.9}
            />
            <Hub x={hx} y={hy} />
            {play && <LidFlash x={hx} y={hy} half={37} r={8} z={26} delay={OPEN_AT + 1} />}

            {/* The open thread, standing over the helper. */}
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: OPEN_AT + 0.3 })}>
                <Upright x={-30} y={hy} z={80} w={210} h={134}>
                    <Avatar cx={26} cy={25} r={13} initials="AB" />
                    <Label x={46} y={22} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={46} y={36} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp · open
                    </Label>
                    <path d="M0 48H210" className="stroke-border" />
                    <InBubble x={16} y={58} text="How much for braids?" />
                    <InBubble x={16} y={94} text="Can I come Saturday?" />
                    {/* The helper reading down the thread. */}
                    {play && (
                        <motion.rect
                            x="8"
                            width="194"
                            height="1.5"
                            className="fill-primary stroke-none"
                            initial={{ y: 54, opacity: 0 }}
                            animate={{ y: [54, 128], opacity: [0, 1, 1, 0] }}
                            transition={{ duration: 1.3, delay: OPEN_AT + 1.2, ease: "easeInOut", repeat: Infinity, repeatDelay: 1.8 }}
                        />
                    )}
                </Upright>
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: OPEN_AT + 1.3 })}>
                <Pill x={lid[0] + 110} y={lid[1] + 72} text="Helper · this chat only" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Ask for a draft or a summary ---------- */

const OPTIONS: { label: string; Icon: TablerIcon; deg: number; title: string; lines: [string, string]; note: string }[] = [
    { label: "Reply", Icon: IconMessage, deg: 135, title: "Draft reply", lines: ["Braids start at GH₵ 250.", "Sat 10:00 or 14:00?"], note: "Goes into your composer" },
    { label: "Summary", Icon: IconListDetails, deg: 75, title: "Summary", lines: ["Ama wants braids on", "Saturday, about GH₵ 250."], note: "Only your team sees it" },
    { label: "Lead details", Icon: IconId, deg: 15, title: "Lead details", lines: ["Ama B. · Braids", "Saturday · GH₵ 250"], note: "Check before saving" },
    { label: "Next step", Icon: IconRoute, deg: -45, title: "Next step", lines: ["Schedule a follow-up", "for Friday morning."], note: "A suggestion, you decide" },
];
const RING = 158;
const ASK_HUB = 42;
const ASK_REST = 1; // the finished frame shows the summary
const ASK_INTRO = 0.8;
const ASK_SECONDS = 2.4;
const ringAt = (deg: number, r = RING): [number, number] => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];

/** Steps through the options on a loop while playing and in view; -1 until the first pick. */
function useAsk(play: boolean, ref: React.RefObject<Element | null>) {
    const inView = useInView(ref, { amount: 0.3 });
    const [picked, setPicked] = useState(-1);
    useEffect(() => {
        if (!play || !inView) return;
        const timer = setTimeout(() => setPicked((p) => (p + 1) % OPTIONS.length), (picked < 0 ? ASK_INTRO : ASK_SECONDS) * 1000);
        return () => clearTimeout(timer);
    }, [play, inView, picked]);
    return play ? picked : ASK_REST;
}

function AskOption({ index, picked, play }: { index: number; picked: boolean; play: boolean }) {
    const { label, Icon, deg } = OPTIONS[index];
    const [x, y] = ringAt(deg);
    const [px, py] = iso(x, y, 7);
    return (
        <motion.g {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.08 })}>
            <motion.g initial={false} animate={{ y: picked ? -5 : 0 }} transition={SETTLE}>
                <Tile x={x} y={y} Icon={Icon} lit={picked} />
            </motion.g>
            <Pill x={px} y={py - 46} text={label} tone={picked ? "live" : "plain"} />
        </motion.g>
    );
}

function AskScene({ play }: { play: boolean }) {
    const ref = useRef<SVGGElement>(null);
    const picked = useAsk(play, ref);
    // Tiles level with the hub paint first, then the hub, then the two in front.
    const back = [0, 3];
    const front = [1, 2];
    const option = picked >= 0 ? OPTIONS[picked] : null;
    return (
        <Scene view={[CX - 262, CY - 240, 524, 372]} label="Four things to ask the AI helper: a reply, a summary, lead details or a next step. Each answer appears for the team to use.">
            <g ref={ref}>
                {/* Spokes from each option to the helper; the picked one runs orange. */}
                {OPTIONS.map(({ deg }, index) => {
                    const d = line([ringAt(deg, RING - TILE - 6), ringAt(deg, ASK_HUB + 8)].map(([x, y]) => iso(x, y, 0)));
                    return (
                        <g key={deg}>
                            <path d={d} strokeWidth="1.2" strokeDasharray="3 4" className="stroke-foreground/30" />
                            {picked === index && (
                                <motion.path
                                    d={d}
                                    strokeWidth="3"
                                    className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]"
                                    initial={play ? { pathLength: 0 } : false}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: 0.4, ease: "easeOut" }}
                                />
                            )}
                        </g>
                    );
                })}

                {back.map((index) => (
                    <AskOption key={index} index={index} picked={picked === index} play={play} />
                ))}
                <Hub half={ASK_HUB} />
                {play && picked >= 0 && <LidFlash key={picked} x={0} y={0} half={ASK_HUB - 7} r={8} z={26} delay={0.3} />}
                {front.map((index) => (
                    <AskOption key={index} index={index} picked={picked === index} play={play} />
                ))}

                {/* The answer, for the team: it rises over the helper and changes with each pick. */}
                <AnimatePresence mode="wait" initial={false}>
                    {option && (
                        <motion.g
                            key={picked}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0, transition: { ...SETTLE, delay: 0.35 } }}
                            exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}
                        >
                            <Upright x={-105} y={0} z={62} w={210} h={108} bare>
                                <rect width="210" height="108" rx="14" className="fill-background stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" />
                                <rect width="210" height="108" rx="14" className="fill-primary/6 stroke-none" />
                                <g transform="translate(13 10)">
                                    <IconSparkles size={15} stroke={1.3} className="text-primary" />
                                </g>
                                <Label x={33} y={22} className="fill-primary text-[12px] font-semibold">
                                    {option.title}
                                </Label>
                                <Label x={14} y={48} className="text-[13px]">
                                    {option.lines[0]}
                                </Label>
                                <Label x={14} y={66} className="text-[13px]">
                                    {option.lines[1]}
                                </Label>
                                <path d="M14 80H196" strokeDasharray="2 3" className="stroke-foreground/20" />
                                <Label x={14} y={97} className="fill-muted-foreground text-[11px]">
                                    {option.note}
                                </Label>
                            </Upright>
                        </motion.g>
                    )}
                </AnimatePresence>
            </g>
        </Scene>
    );
}

/* ---------- 3. Review and send ---------- */

// Beats: the time is picked out, rewritten, the reply is sent, each lead field is checked, then saved.
const REVIEW_TIMES = [0.9, 1.5, 2.1, 2.6, 2.85, 3.1, 3.35, 3.7] as const;
const FIELDS: [string, string][] = [
    ["Name", "Ama B."],
    ["Service", "Braids"],
    ["Date", "Sat 14:00"],
    ["Budget", "GH₵ 250"],
];
const DRAFT_HUB: [number, number] = [-29, 115];
const RECORD = { x0: 30, y0: -38, x1: 190, y1: 32 };

function ReviewScene({ play }: { play: boolean }) {
    const stage = useStage(play, REVIEW_TIMES);
    const picking = stage === 1;
    const edited = stage >= 2;
    const sent = stage >= 3;
    const checked = Math.max(0, stage - 3);
    const saved = stage >= 8;
    const [dx, dy] = DRAFT_HUB;
    const recordFront = iso((RECORD.x0 + RECORD.x1) / 2, RECORD.y1, 10);
    return (
        <Scene view={[CX - 238, CY - 226, 476, 352]} label="A drafted reply is edited and sent by a person, and the lead details are checked one by one before they're saved to the contact.">
            {/* The contact record, with the lead details card over it. */}
            <Slab x0={RECORD.x0} y0={RECORD.y0} x1={RECORD.x1} y1={RECORD.y1} r={12} z0={0} z1={10} top={saved ? "stroke-primary" : undefined} />
            {saved && play && <LidFlash x={(RECORD.x0 + RECORD.x1) / 2} y={(RECORD.y0 + RECORD.y1) / 2} half={35} r={12} z={10} />}
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.2 })}>
                <Upright x={RECORD.x0 - 10} y={-3} z={36} w={180} h={140}>
                    <g transform="translate(12 9)">
                        <IconSparkles size={14} stroke={1.3} className="text-primary" />
                    </g>
                    <Label x={31} y={20} className="text-[12.5px] font-semibold">
                        Lead details
                    </Label>
                    <Label x={166} y={20} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        {saved ? "Saved" : "Check each"}
                    </Label>
                    <path d="M0 30H180" className="stroke-border" />
                    {FIELDS.map(([key, value], index) => {
                        const y = 48 + index * 18;
                        const on = index < checked;
                        return (
                            <g key={key}>
                                <Label x={14} y={y} className="fill-muted-foreground text-[11px]">
                                    {key}
                                </Label>
                                <Label x={66} y={y} className="text-[12px] font-medium">
                                    {value}
                                </Label>
                                <rect x="152" y={y - 10} width="13" height="13" rx="3.5" className={cn("transition-colors duration-300", on ? "fill-primary stroke-primary" : "stroke-foreground/35")} />
                                {on && (
                                    <motion.path
                                        d={`M155.2 ${y - 3.6}l2.4 2.4 4.4-4.8`}
                                        strokeWidth="1.6"
                                        className="stroke-primary-foreground"
                                        initial={play ? { pathLength: 0 } : false}
                                        animate={{ pathLength: 1 }}
                                        transition={{ duration: 0.25 }}
                                    />
                                )}
                            </g>
                        );
                    })}
                    <rect x="14" y="114" width="126" height="20" rx="7" className={cn("transition-colors duration-300", saved ? "fill-primary stroke-primary" : "stroke-foreground/35")} />
                    <Label x={77} y={128} anchor="middle" className={cn("text-[11.5px] font-medium transition-colors duration-300", saved ? "fill-primary-foreground" : "fill-muted-foreground")}>
                        {saved ? "Saved to contact ✓" : "Save to contact"}
                    </Label>
                </Upright>
            </motion.g>

            {/* The helper's draft, in the composer: a person edits it and sends it. */}
            <Hub x={dx} y={dy} half={38} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.15 })}>
                <Upright x={dx - 110} y={dy} z={72} w={220} h={128}>
                    <g transform="translate(13 9)">
                        <IconSparkles size={14} stroke={1.3} className="text-primary" />
                    </g>
                    <Label x={32} y={20} className="fill-primary text-[11.5px] font-semibold">
                        Draft in composer
                    </Label>
                    <Label x={206} y={20} anchor="end" className={cn("text-[10.5px]", sent ? "font-medium" : "fill-muted-foreground")}>
                        {sent ? "Sent by Efua ✓" : "Not sent"}
                    </Label>
                    <path d="M0 30H220" className="stroke-border" />
                    <Label x={14} y={52} className="text-[13px]">
                        Hi Ama, braids start at
                    </Label>
                    <Label x={14} y={70} className="text-[13px]">
                        GH₵ 250. Can you do
                    </Label>
                    {/* The one edit: the time is picked out and rewritten. */}
                    <motion.rect x="11" y="75" width="74" height="19" rx="4" className="fill-primary/15 stroke-none" initial={false} animate={{ opacity: picking ? 1 : 0 }} transition={{ duration: 0.2 }} />
                    <Label x={14} y={88} className="text-[13px]">
                        {edited ? "Sat 14:00?" : "Sat 10:00?"}
                    </Label>
                    {edited && (
                        <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.25 })}>
                            <Label x={88} y={88} className="fill-muted-foreground text-[10.5px]">
                                · edited
                            </Label>
                        </motion.g>
                    )}
                    <Avatar cx={150} cy={111} r={9} initials="EK" dark />
                    <motion.rect
                        x="164"
                        y="101"
                        width="44"
                        height="20"
                        rx="7"
                        className={cn("transition-colors duration-300", edited ? "fill-primary stroke-primary" : "fill-background stroke-foreground/35")}
                        initial={false}
                        animate={sent && play ? { scale: [1, 0.9, 1] } : { scale: 1 }}
                        transition={{ duration: 0.3 }}
                    />
                    <Label x={186} y={115} anchor="middle" className={cn("text-[11.5px] font-medium transition-colors duration-300", edited ? "fill-primary-foreground" : "fill-muted-foreground")}>
                        Send
                    </Label>
                </Upright>
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: REVIEW_TIMES[7] + 0.15 })}>
                <Pill x={recordFront[0]} y={recordFront[1] + 34} text="Saved after review" tone="live" />
            </motion.g>
        </Scene>
    );
}

export const aiAssistantScenes = [OpenScene, AskScene, ReviewScene] as const;
