"use client";

import { CX, CY, floorPlane, frontPlane, iso } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE, Tile, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBolt, IconCake, IconFileSpreadsheet, IconFilter, IconLink, IconNote, IconQrcode, IconSpeakerphone, IconUsersGroup } from "@tabler/icons-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";

/*
 * The Contacts page's How it works scenes, drawn with the home page's isometric
 * hairline kit. Each takes `play`: true runs its little story from the start,
 * false shows the finished frame.
 */

/**
 * An upright card standing in the plane at depth y, from world x across `w`, with its bottom at height z.
 * It shrinks about the middle of its bottom edge when the scene is drawn large, so it stays seated on whatever is under it.
 */
function Upright({ x, y, z, w, h, className, children }: { x: number; y: number; z: number; w: number; h: number; className?: string; children: ReactNode }) {
    const [fx, fy] = iso(x + w / 2, y, z);
    return (
        <Float x={fx} y={fy}>
            <g transform={frontPlane(y)}>
                <g transform={`translate(${x} ${-(z + h)})`}>
                    <rect width={w} height={h} rx="14" className={cn("fill-background stroke-foreground/60", className)} />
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

/* ---------- 1. Bring your list ---------- */

// The CSV sheet stands on a low tray on the left; the contact stack grows on the right.
const SHEET = { x: -248, y: 62, z: 8, w: 128, h: 120 };
const TRAY = { x0: SHEET.x + 14, x1: SHEET.x + SHEET.w - 14 }; // shorter than the sheet, so it still looks seated when the sheet is drawn smaller
const STACK = { x0: 4, y0: 6, x1: 112, y1: 82 };
const LAYER = 11; // one contact card's height plus the gap above it
const IMPORTED = 4; // stack layers the import adds; one more arrives from a QR code or link
const SOURCES = [
    { name: "Link", Icon: IconLink, x: 18 },
    { name: "QR code", Icon: IconQrcode, x: 100 },
];
const SOURCE_Y = -98;

/** One contact card in the stack: a thin slab with a person and two lines on its lid. */
function ContactLayer({ index, lit }: { index: number; lit?: boolean }) {
    const z1 = index * LAYER + 7;
    const { x0, y0, x1, y1 } = STACK;
    const cy = (y0 + y1) / 2;
    return (
        <>
            <Slab x0={x0} y0={y0} x1={x1} y1={y1} r={10} z0={index * LAYER} z1={z1} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(z1)} className={lit ? "stroke-primary" : "stroke-foreground/40"}>
                <circle cx={x0 + 26} cy={cy - 5} r="6" />
                <path d={`M${x0 + 16} ${cy + 12}a10 8 0 0 1 20 0`} />
                <path d={`M${x0 + 46} ${cy - 6}H${x1 - 18}M${x0 + 46} ${cy + 8}H${x1 - 36}`} className={lit ? "stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" : "stroke-foreground/25"} />
            </g>
        </>
    );
}

function ImportScene({ play }: { play: boolean }) {
    const midY = (STACK.y0 + STACK.y1) / 2;
    const top = iso((STACK.x0 + STACK.x1) / 2, midY, IMPORTED * LAYER + 7);
    // Rows leave the sheet's tray and slide along the floor into the stack.
    const from = iso(TRAY.x1 + 8, SHEET.y, 0);
    const to = iso(-6, SHEET.y, 0);
    const arrive = (index: number) => 1.15 + index * 0.3;
    const sourceAt = (index: number) => 2.25 + index * 0.25;
    return (
        <Scene view={[CX - 298, CY - 238, 530, 350]} label="A customer CSV slides into the contact list with six duplicates flagged, then new contacts arrive from a tracked link and a QR code.">
            {/* Wires: the sheet's tray to the stack, and each capture source to the stack's back edge. */}
            <Wire points={[[TRAY.x1, SHEET.y], [STACK.x0, SHEET.y]]} play={false} />
            {SOURCES.map(({ name, x }, index) => (
                <Wire key={name} points={[[x, SOURCE_Y + 28], [x, STACK.y0]]} live play={play} delay={sourceAt(index) - 0.6} duration={0.7} />
            ))}
            {SOURCES.map(({ name, Icon, x }, index) => {
                const [px, py] = iso(x, SOURCE_Y, 7);
                return (
                    <g key={name}>
                        <Tile x={x} y={SOURCE_Y} Icon={Icon} />
                        <TileGlow x={x} y={SOURCE_Y} play={play} delay={sourceAt(index) - 0.6} />
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: sourceAt(index) - 0.5 })}>
                            <Pill x={px} y={py - 42} text={name} />
                        </motion.g>
                    </g>
                );
            })}

            {/* The sheet on its tray. */}
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Slab x0={TRAY.x0} y0={SHEET.y - 16} x1={TRAY.x1} y1={SHEET.y + 16} r={8} z0={0} z1={SHEET.z} />
                <Upright x={SHEET.x} y={SHEET.y} z={SHEET.z} w={SHEET.w} h={SHEET.h}>
                    <g transform="translate(12 11)">
                        <IconFileSpreadsheet size={18} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={36} y={21} className="text-[12px] font-semibold">
                        customers.csv
                    </Label>
                    <Label x={36} y={34} className="fill-muted-foreground text-[10.5px]">
                        1,240 rows
                    </Label>
                    <path d={`M0 44H${SHEET.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    {[56, 70, 84].map((rowY, index) => (
                        <path key={rowY} d={`M14 ${rowY}H${52 + (index % 2) * 8}M66 ${rowY}H${110 - index * 6}`} strokeWidth="3" className="stroke-foreground/12" />
                    ))}
                    {/* Consent can be required on import. */}
                    <rect x="12" y="97" width="12" height="12" rx="3.5" className="fill-foreground stroke-none" />
                    <path d="M15 103l2.2 2.2 4-4.4" strokeWidth="1.5" className="stroke-background" />
                    <Label x={30} y={107} className="text-[10.5px]">
                        Require consent
                    </Label>
                </Upright>
            </motion.g>

            {/* Rows travelling to the stack. */}
            {play &&
                Array.from({ length: IMPORTED }, (_, index) => (
                    <motion.g
                        key={index}
                        initial={{ x: 0, y: 0, opacity: 0 }}
                        animate={{ x: [0, to[0] - from[0]], y: [0, to[1] - from[1]], opacity: [0, 1, 1, 0] }}
                        transition={{
                            x: { duration: 0.7, delay: arrive(index) - 0.7, ease: [0.45, 0, 0.25, 1] },
                            y: { duration: 0.7, delay: arrive(index) - 0.7, ease: [0.45, 0, 0.25, 1] },
                            opacity: { duration: 0.7, delay: arrive(index) - 0.7, times: [0, 0.15, 0.85, 1] },
                        }}
                    >
                        <Slab x0={TRAY.x1} y0={SHEET.y - 7} x1={TRAY.x1 + 16} y1={SHEET.y + 7} r={4} z0={0} z1={6} top="stroke-foreground/60" />
                    </motion.g>
                ))}

            {/* The stack: one layer per arriving batch, and a lit card on top from the link or QR code. */}
            {Array.from({ length: IMPORTED }, (_, index) => (
                <motion.g key={index} {...reveal(play, { opacity: 0, y: -14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: arrive(index) })}>
                    <ContactLayer index={index} />
                </motion.g>
            ))}
            <motion.g {...reveal(play, { opacity: 0, y: -24 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.6, delay: sourceAt(1) + 0.15 })}>
                <ContactLayer index={IMPORTED} lit />
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: arrive(IMPORTED - 1) + 0.2 })}>
                <Pill x={from[0] - 52} y={from[1] + 44} text="6 duplicates flagged" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: sourceAt(1) + 0.45 })}>
                <path d={`M${top[0] - 64} ${top[1] - 2}V${top[1] - 22}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={top[0] - 64} y={top[1] - 36} text="1,236 contacts" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Organise ---------- */

const CARD = { x: -118, y: -22, z: 12, w: 204, h: 138 };
const TAGS: [string, number, number][] = [
    ["VIP", 14, 36],
    ["Braids", 56, 52],
    ["Regular", 114, 58],
];
const NOTE = { x: -236, y: 62, z: 6, w: 132, h: 56 };
const TASK = { x: 0, y: -138, z: 6, w: 128, h: 56 };

/** A small stand under a card standing at depth y, centred on world x. */
function Stand({ x, y, half, depth = 10, z }: { x: number; y: number; half: number; depth?: number; z: number }) {
    return (
        <>
            <Slab x0={x - half} y0={y - depth} x1={x + half} y1={y + depth} r={Math.min(8, depth)} z0={0} z1={z} />
            <g transform={floorPlane(z)}>
                <path d={`M${x - half + 6} ${y}H${x + half - 6}`} strokeWidth="2" className="stroke-foreground/25" />
            </g>
        </>
    );
}

function OrganiseScene({ play }: { play: boolean }) {
    const tagAt = (index: number) => 0.55 + index * 0.18;
    const noteAt = 1.3;
    const taskAt = 1.75;
    const birthdayAt = 2.25;
    return (
        <Scene view={[CX - 284, CY - 240, 540, 290]} label="Ama's contact card filling in: tags, a note, a call-back task and her birthday.">
            {/* An empty stand for the task, waiting for its card. */}
            <Stand x={TASK.x + TASK.w / 2} y={TASK.y} half={44} z={TASK.z} />

            {/* The task, behind the card. */}
            <motion.g {...reveal(play, { opacity: 0, y: -16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: taskAt })}>
                <Upright {...TASK}>
                    <rect x="12" y="13" width="13" height="13" rx="4" className="stroke-foreground/55" />
                    <Label x={33} y={24} className="text-[12px] font-semibold">
                        Call back Ama
                    </Label>
                    <Label x={12} y={44} className="fill-muted-foreground text-[10.5px]">
                        Task · Due Fri · Efua
                    </Label>
                </Upright>
            </motion.g>

            {/* The contact card in its stand. */}
            <Stand x={CARD.x + CARD.w / 2} y={CARD.y} half={CARD.w / 2 - 22} depth={18} z={CARD.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...CARD}>
                    <circle cx="26" cy="25" r="13" className="fill-muted stroke-none" />
                    <Label x={26} y={29} anchor="middle" className="text-[10px] font-semibold">
                        AM
                    </Label>
                    <Label x={47} y={22} className="text-[13px] font-semibold">
                        Ama Mensah
                    </Label>
                    <Label x={47} y={36} className="fill-muted-foreground text-[10.5px]">
                        Booked · Hot lead
                    </Label>
                    <path d={`M0 48H${CARD.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />

                    {TAGS.map(([tag, x, w], index) => (
                        <motion.g key={tag} {...reveal(play, { opacity: 0, x: 10 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: tagAt(index) })}>
                            <rect x={x} y="58" width={w} height="20" rx="10" className="fill-background stroke-foreground/35" />
                            <Label x={x + w / 2} y={72} anchor="middle" className="text-[11px]">
                                {tag}
                            </Label>
                        </motion.g>
                    ))}

                    <Label x={14} y={98} className="fill-muted-foreground text-[11px]">
                        Owner <tspan className="fill-foreground">Efua · Osu branch</tspan>
                    </Label>

                    <motion.g {...reveal(play, { opacity: 0, x: 10 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: birthdayAt })}>
                        <rect x="8" y="105" width={CARD.w - 16} height="22" rx="8" className="fill-primary/5 stroke-[color-mix(in_oklab,var(--primary)_40%,var(--background))]" />
                        <g transform="translate(14 108)">
                            <IconCake size={15} stroke={1.3} className="text-primary" />
                        </g>
                        <Label x={35} y={120} className="fill-primary text-[11.5px] font-medium">
                            Birthday · 14 March
                        </Label>
                    </motion.g>
                </Upright>
            </motion.g>

            <Stand x={NOTE.x + NOTE.w / 2} y={NOTE.y} half={44} z={NOTE.z} />
            {/* The note, in front of the card. */}
            <motion.g {...reveal(play, { opacity: 0, y: -16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: noteAt })}>
                <Upright {...NOTE}>
                    <g transform="translate(11 9)">
                        <IconNote size={16} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={32} y={22} className="text-[12px] font-semibold">
                        Note
                    </Label>
                    <Label x={12} y={43} className="text-[11px]">
                        Prefers Saturdays
                    </Label>
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Message the right group ---------- */

const SEG = { x: -228, y: 58, z: 10, w: 170, h: 116 };
const BASE = { x0: SEG.x + 16, y0: SEG.y - 18, x1: SEG.x + SEG.w - 16, y1: SEG.y + 18 };
const RULES = ["Tag is VIP", "Birthday this month"];
const USES = [
    { name: "Campaign", Icon: IconSpeakerphone, x: 40, y: -110 },
    { name: "Automation", Icon: IconBolt, x: 130, y: 30 },
];

function SegmentUseScene({ play }: { play: boolean }) {
    const savedAt = 1.35;
    const feedAt = (index: number) => 2.05 + index * 0.3;
    const fork = BASE.x1 + 40;
    const wires = USES.map(({ x, y }): [number, number][] => [[BASE.x1, SEG.y], [fork, SEG.y], [fork, y], [x - 28, y]]);
    return (
        <Scene view={[CX - 276, CY - 226, 520, 342]} label="A saved segment of VIPs with a birthday this month feeding a campaign and an automation.">
            {wires.map((points, index) => (
                <Wire key={index} points={points} live play={play} delay={feedAt(index) - 0.6} duration={0.7} />
            ))}
            {USES.map(({ name, Icon, x, y }, index) => {
                const [px, py] = iso(x, y, 7);
                return (
                    <motion.g key={name} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: feedAt(index) })}>
                        <Tile x={x} y={y} Icon={Icon} />
                        <TileGlow x={x} y={y} play={play} delay={feedAt(index)} />
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: feedAt(index) + 0.1 })}>
                            <Pill x={px} y={py - 44} text={index === 0 ? "Campaign · Birthday offer" : "Automation · Wishes"} tone={index === 0 ? "live" : "plain"} />
                        </motion.g>
                    </motion.g>
                );
            })}

            {/* The segment's base lights once it is saved. */}
            <Slab {...BASE} r={10} z0={0} z1={SEG.z} />
            <g transform={floorPlane(SEG.z)}>
                <motion.rect
                    x={BASE.x0}
                    y={BASE.y0}
                    width={BASE.x1 - BASE.x0}
                    height={BASE.y1 - BASE.y0}
                    rx="10"
                    strokeWidth="1.5"
                    className="stroke-primary"
                    {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: savedAt + 0.15 })}
                />
            </g>

            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright x={SEG.x} y={SEG.y} z={SEG.z} w={SEG.w} h={SEG.h}>
                    <g transform="translate(12 10)">
                        <IconUsersGroup size={18} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={36} y={23} className="text-[12.5px] font-semibold">
                        Birthday VIPs
                    </Label>
                    <path d={`M0 36H${SEG.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    {RULES.map((rule, index) => (
                        <motion.g key={rule} {...reveal(play, { opacity: 0, x: 10 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: 0.45 + index * 0.3 })}>
                            <g transform={`translate(14 ${45 + index * 24})`}>
                                <IconFilter size={13} stroke={1.3} className="text-foreground opacity-45" />
                            </g>
                            <Label x={32} y={56 + index * 24} className="text-[11.5px]">
                                {rule}
                            </Label>
                        </motion.g>
                    ))}
                    {/* Save: an outlined button that fills in orange once pressed. */}
                    <rect x="12" y="88" width={SEG.w - 24} height="20" rx="7" className="fill-background stroke-foreground/35" />
                    <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.25, delay: savedAt })}>
                        <rect x="12" y="88" width={SEG.w - 24} height="20" rx="7" className="fill-primary stroke-none" />
                        <Label x={SEG.w / 2} y={102} anchor="middle" className="fill-primary-foreground text-[11px] font-medium">
                            Saved · 86 contacts
                        </Label>
                    </motion.g>
                    {play && (
                        <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.2, delay: savedAt }}>
                            <Label x={SEG.w / 2} y={102} anchor="middle" className="text-[11px] font-medium">
                                Save segment
                            </Label>
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const contactsScenes = [ImportScene, OrganiseScene, SegmentUseScene] as const;
