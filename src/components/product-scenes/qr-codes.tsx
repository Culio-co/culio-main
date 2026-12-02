"use client";

import { CX, CY, floorPlane, frontPlane, iso, line, type Pt } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE, Tile, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import {
    IconBrandWhatsapp,
    IconBuildingStore,
    IconDownload,
    IconFileText,
    IconGift,
    IconLink,
    IconMapPin,
    IconMessage,
    IconQrcode,
    IconSend,
    IconTag,
    IconToolsKitchen2,
    IconTruck,
    IconUser,
    IconUsersPlus,
    type TablerIcon,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The QR codes and links page's How it works scenes, drawn with the home page's
 * isometric hairline kit. Each takes `play`: true runs its little story from the
 * start, false shows the finished frame. The page's hero reuses the home page's QrScene.
 */

/* ---------- Shared pieces ---------- */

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

/** A wire on the floor that runs orange from its first point to its last at `delay`. */
function Feed({ points, play, delay, duration = 0.5 }: { points: [number, number][]; play: boolean; delay: number; duration?: number }) {
    return (
        <>
            <Wire points={points} play={false} />
            <motion.path
                d={line(points.map(([x, y]) => iso(x, y, 0)))}
                strokeWidth="3"
                className="stroke-[color-mix(in_oklab,var(--primary)_50%,var(--background))]"
                {...reveal(play, { pathLength: 0 }, { pathLength: 1 }, { duration, ease: "easeOut", delay })}
            />
        </>
    );
}

/** Motion props for a pill that rises into place. */
const rise = (play: boolean, delay: number) => reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay });

/*
 * A drawn QR code: three finder squares and a scatter of modules, `n` modules a side, each `mod` units wide,
 * with its top-left corner at (x, y) in whatever plane it is drawn in. `seed` varies the scatter, so each
 * printed code looks like its own. With `build`, the modules fill in corner to corner from that time.
 */
function QrMarks({ x, y, n, mod, seed, play = false, build }: { x: number; y: number; n: number; mod: number; seed: number; play?: boolean; build?: number }) {
    const finder = (i: number, j: number) => (i < 6 && j < 6) || (i > n - 7 && j < 6) || (i < 6 && j > n - 7);
    const cells = Array.from({ length: n * n }, (_, k) => [k % n, Math.floor(k / n)] as const).filter(
        ([i, j]) => !finder(i, j) && (i * 31 + j * 17 + i * j * 7 + seed * 13) % 11 < 5,
    );
    const fill = (delay: number) => (build === undefined ? {} : reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.2, delay: build + delay }));
    return (
        <>
            {cells.map(([i, j]) => (
                <motion.rect
                    key={`${i}-${j}`}
                    x={x + i * mod + 0.6}
                    y={y + j * mod + 0.6}
                    width={mod - 1.2}
                    height={mod - 1.2}
                    rx="0.8"
                    className="fill-foreground/55 stroke-none"
                    {...fill((i + j) * 0.02)}
                />
            ))}
            {[
                [0, 0],
                [n - 5, 0],
                [0, n - 5],
            ].map(([i, j]) => (
                <motion.g key={`${i}-${j}`} {...fill((i + j) * 0.02)}>
                    <rect x={x + i * mod + 0.7} y={y + j * mod + 0.7} width={mod * 5 - 1.4} height={mod * 5 - 1.4} rx={mod * 0.7} strokeWidth="1.3" className="stroke-foreground/70" />
                    <rect x={x + (i + 1.5) * mod} y={y + (j + 1.5) * mod} width={mod * 2} height={mod * 2} rx={mod * 0.35} className="fill-foreground/70 stroke-none" />
                </motion.g>
            ))}
        </>
    );
}

/** A chat bubble of one or two lines, with the get started section's curled tail. `x` is its left edge coming in, its right edge going out. */
function Bubble({ x, y, lines, side }: { x: number; y: number; lines: string[]; side: "in" | "out" }) {
    const w = Math.max(...lines.map((text) => text.length)) * 6.3 + 26;
    const h = 14 + lines.length * 15;
    const out = side === "out";
    const left = out ? x - w : x;
    const right = left + w,
        bottom = y + h;
    const k = 1.1;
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
            <rect x={left} y={y} width={w} height={h} rx="14" className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[0]} className={out ? "fill-primary" : "fill-muted"} />
            <path d={tail[1]} className="fill-background" />
            {lines.map((text, index) => (
                <text key={text} x={left + 13} y={y + 22 + index * 15} className={cn("text-[12px]", out ? "fill-primary-foreground" : "fill-foreground")}>
                    {text}
                </text>
            ))}
        </g>
    );
}

/* ---------- 1. Create a code ---------- */

// The new-code form stands on the left; the code it makes lies on the floor to the right.
const FORM = { x: -205, y: 120, z: 8, w: 214, h: 164 };
const CODE: Pt = [30, -50];
const CODE_HALF = 58;
const CODE_Z = 6;
const CODE_N = 15;
const CODE_MOD = 6;
const OPENING = "Hi! I'm at your counter";
// Beats: WhatsApp is picked, then the opening message types out a letter at a time.
const PICK_AT = 0.6;
const TYPE_AT = 1;
const TYPE_STEP = 0.045;
const FORM_TIMES = [PICK_AT, ...Array.from(OPENING, (_, index) => TYPE_AT + index * TYPE_STEP)];
const TYPED_AT = TYPE_AT + OPENING.length * TYPE_STEP;
// Tag, assignee and branch chips, laid out left to right with a 6-unit gap.
const ROUTING = [
    { text: "Walk-in", Icon: IconTag, w: 68 },
    { text: "Efua", Icon: IconUser, w: 52 },
    { text: "Osu", Icon: IconMapPin, w: 48 },
].map((chip, index, all) => ({ ...chip, x: 12 + all.slice(0, index).reduce((sum, { w }) => sum + w + 6, 0) }));

function CreateScene({ play }: { play: boolean }) {
    const stage = useStage(play, FORM_TIMES);
    const picked = stage >= 1;
    const typed = Math.max(0, stage - 1);
    const routeAt = (index: number) => TYPED_AT + 0.15 + index * 0.15;
    const wireAt = routeAt(ROUTING.length - 1) + 0.2;
    const buildAt = wireAt + 0.5;
    const doneAt = buildAt + (CODE_N * 2 - 2) * 0.02 + 0.15;
    const [cx, cy] = CODE;
    const q0 = cx - (CODE_N * CODE_MOD) / 2,
        r0 = cy - (CODE_N * CODE_MOD) / 2;
    const corner = iso(cx - CODE_HALF, cy - CODE_HALF, CODE_Z);
    const standEnd = FORM.x + FORM.w - 20;
    return (
        <Scene view={[CX - 300, CY - 224, 500, 316]} label="A new QR code being set up for Glow Studio's counter: WhatsApp is picked, the opening message is written, and a tag, a teammate and the Osu branch are set before the code appears.">
            {/* The form feeds the code it makes. */}
            <Feed points={[[standEnd, FORM.y], [cx, FORM.y], [cx, cy + CODE_HALF]]} play={play} delay={wireAt} duration={0.6} />

            <Slab x0={cx - CODE_HALF} y0={cy - CODE_HALF} x1={cx + CODE_HALF} y1={cy + CODE_HALF} r={12} z0={0} z1={CODE_Z} />
            <g transform={floorPlane(CODE_Z)}>
                {/* Where the code will go, until it fills in. */}
                <rect x={q0} y={r0} width={CODE_N * CODE_MOD} height={CODE_N * CODE_MOD} rx="6" strokeDasharray="2 3" className="stroke-foreground/20" />
                <QrMarks x={q0} y={r0} n={CODE_N} mod={CODE_MOD} seed={0} play={play} build={buildAt} />
                <motion.rect
                    x={cx - CODE_HALF}
                    y={cy - CODE_HALF}
                    width={CODE_HALF * 2}
                    height={CODE_HALF * 2}
                    rx="12"
                    strokeWidth="1.5"
                    className="stroke-primary"
                    {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: doneAt })}
                />
            </g>
            <motion.g {...rise(play, doneAt + 0.1)}>
                <path d={`M${corner[0]} ${corner[1] - 8}V${corner[1] - 26}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={corner[0]} y={corner[1] - 40} text="WhatsApp · Counter" tone="live" />
            </motion.g>

            {/* The form on its stand. */}
            <Stand x={FORM.x + FORM.w / 2} y={FORM.y} half={FORM.w / 2 - 20} depth={12} z={FORM.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...FORM}>
                    <g transform="translate(12 11)">
                        <IconQrcode size={18} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={36} y={23} className="text-[12.5px] font-semibold">
                        New QR code
                    </Label>
                    <Label x={36} y={36} className="fill-muted-foreground text-[10.5px]">
                        Glow Studio · Counter
                    </Label>
                    <path d={`M0 46H${FORM.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />

                    {/* Channel: WhatsApp or SMS. */}
                    <rect x="12" y="56" width="98" height="22" rx="11" className={cn("transition-colors duration-300", picked ? "fill-primary/10 stroke-primary" : "fill-background stroke-foreground/30")} />
                    <g transform="translate(21 60)">
                        <IconBrandWhatsapp size={14} stroke={1.3} className={cn("transition-[color,opacity] duration-300", picked ? "text-primary" : "text-foreground opacity-55")} />
                    </g>
                    <Label x={40} y={71} className={cn("text-[11px] transition-colors duration-300", picked ? "fill-primary font-medium" : "fill-foreground")}>
                        WhatsApp
                    </Label>
                    <rect x="116" y="56" width="64" height="22" rx="11" className="fill-background stroke-foreground/25" />
                    <g transform="translate(125 60)">
                        <IconMessage size={14} stroke={1.3} className="text-foreground opacity-45" />
                    </g>
                    <Label x={144} y={71} className="fill-muted-foreground text-[11px]">
                        SMS
                    </Label>

                    {/* The opening message customers will send. */}
                    <Label x={12} y={96} className="fill-muted-foreground text-[10px]">
                        Opening message
                    </Label>
                    <rect x="12" y="102" width={FORM.w - 24} height="24" rx="8" className="fill-background stroke-foreground/30" />
                    <Label x={20} y={118} className="text-[11.5px]">
                        {OPENING.slice(0, typed)}
                        {play && typed < OPENING.length && <tspan className="fill-primary">|</tspan>}
                    </Label>

                    {/* Tag, assignee and branch for every chat it starts. */}
                    {ROUTING.map(({ text, Icon, w, x }, index) => (
                        <motion.g key={text} {...reveal(play, { opacity: 0, x: 8 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: routeAt(index) })}>
                            <rect x={x} y="136" width={w} height="20" rx="10" className="fill-background stroke-foreground/35" />
                            <g transform={`translate(${x + 7} 140)`}>
                                <Icon size={12} stroke={1.3} className="text-foreground opacity-55" />
                            </g>
                            <Label x={x + 23} y={150} className="text-[10.5px]">
                                {text}
                            </Label>
                        </motion.g>
                    ))}
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Print or share it ---------- */

const PRINTS: { name: string; Icon: TablerIcon }[] = [
    { name: "Counter", Icon: IconBuildingStore },
    { name: "Menu", Icon: IconToolsKitchen2 },
    { name: "Van", Icon: IconTruck },
    { name: "Flyer", Icon: IconFileText },
];
const PRINT = { w: 96, h: 122, z: 10 };
const PRINT_STEP = 62;
const PRINT_N = 13;
const PRINT_MOD = 5.4;
// Prints stand on the (t, -t) diagonal, so they sit side by side across the screen.
const printT = (index: number) => (index - (PRINTS.length - 1) / 2) * PRINT_STEP;
const SHARE: { label: string; Icon: TablerIcon; at: Pt; delay: number }[] = [
    { label: "PNG or SVG", Icon: IconDownload, at: [6, 134], delay: 0.3 },
    { label: "Link copied ✓", Icon: IconLink, at: [134, 6], delay: 2 },
];

function ShareScene({ play }: { play: boolean }) {
    const printAt = (index: number) => 0.6 + index * 0.22;
    const qr = PRINT_N * PRINT_MOD;
    return (
        <Scene view={[CX - 250, CY - 168, 500, 300]} label="The QR code downloaded as PNG or SVG and printed for the counter, the menu, the van and a flyer, then its short link copied.">
            {/* Back to front, so nearer prints draw over the ones behind. */}
            {PRINTS.map((_, index) => PRINTS.length - 1 - index).map((index) => {
                const { name, Icon } = PRINTS[index];
                const t = printT(index);
                return (
                    <g key={name}>
                        <Stand x={t} y={-t} half={34} depth={8} z={PRINT.z} />
                        <motion.g {...reveal(play, { opacity: 0, y: -24 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: printAt(index) })}>
                            <Upright x={t - PRINT.w / 2} y={-t} z={PRINT.z} w={PRINT.w} h={PRINT.h}>
                                <g transform="translate(12 10)">
                                    <Icon size={16} stroke={1.3} className="text-foreground opacity-60" />
                                </g>
                                <Label x={33} y={23} className="text-[12px] font-semibold">
                                    {name}
                                </Label>
                                <QrMarks x={(PRINT.w - qr) / 2} y={38} n={PRINT_N} mod={PRINT_MOD} seed={index + 1} />
                            </Upright>
                        </motion.g>
                    </g>
                );
            })}

            {/* Download the code, or copy its short link. */}
            {SHARE.map(({ label, Icon, at: [x, y], delay }, index) => {
                const [px, py] = iso(x, y, 7);
                return (
                    <motion.g key={label} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay })}>
                        <Tile x={x} y={y} Icon={Icon} />
                        <TileGlow x={x} y={y} play={play} delay={delay} />
                        <motion.g {...rise(play, delay + 0.1)}>
                            <Pill x={px} y={py + 52} text={label} tone={index === 1 ? "live" : "plain"} />
                        </motion.g>
                    </motion.g>
                );
            })}
        </Scene>
    );
}

/* ---------- 3. Start an automation ---------- */

const PHONE = { x: -170, y: 160, z: 8, w: 150, h: 200 };
// Each step's label floats above it, nudged sideways by `shift` so the labels clear each other; the offer goes unlabelled.
const NODES: { label?: string; shift?: number; Icon: TablerIcon; x: number }[] = [
    { label: "QR scanned · Counter", shift: -40, Icon: IconQrcode, x: -60 },
    { label: "Send welcome", shift: 40, Icon: IconBrandWhatsapp, x: 5 },
    { Icon: IconGift, x: 70 },
    { label: "Add to list", shift: 40, Icon: IconUsersPlus, x: 135 },
];
const NODE_Y = -100;
const NODE_HALF = 22;
const DECK_Z = 8;
// Beats: the ready message is sent, then the welcome and offer come back.
const SENT_AT = 0.9;
const nodeAt = (index: number) => 1.6 + index * 0.4;
const PHONE_TIMES = [SENT_AT, nodeAt(1) + 0.15] as const;

/** A small tile standing on a lid at height z, with its icon on top. `glow` fades in its orange outline and icon. */
function LidTile({ x, y, z, half, Icon, play, glow }: { x: number; y: number; z: number; half: number; Icon: TablerIcon; play: boolean; glow: number }) {
    const top = z + 8;
    const icon = half * 0.92;
    return (
        <>
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={9} z0={z} z1={top} />
            <g transform={floorPlane(top)}>
                <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                    <Icon size={icon} stroke={1.25} className="text-foreground opacity-55" />
                </g>
                <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: glow })}>
                    <rect x={x - half} y={y - half} width={half * 2} height={half * 2} rx="9" className="fill-background stroke-primary" strokeWidth="1.5" />
                    <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                        <Icon size={icon} stroke={1.25} className="text-primary" />
                    </g>
                </motion.g>
            </g>
        </>
    );
}

function AutomationScene({ play }: { play: boolean }) {
    const stage = useStage(play, PHONE_TIMES);
    const sent = stage >= 1;
    const pop = reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 });
    const cableX = NODES[0].x;
    return (
        <Scene view={[CX - 312, CY - 226, 612, 318]} label="A customer scans Glow Studio's counter code and sends the ready message. Culio logs the scan and a flow sends a welcome with a 10% offer, then adds them to a list.">
            {/* The phone's message travels to the flow's trigger. */}
            <Feed points={[[cableX, PHONE.y - 12], [cableX, NODE_Y + 35]]} play={play} delay={SENT_AT} duration={0.7} />

            {/* The flow on its deck. */}
            <Slab x0={-95} y0={NODE_Y - 35} x1={170} y1={NODE_Y + 35} r={16} z0={0} z1={DECK_Z} />
            {NODES.slice(0, -1).map(({ x }, index) => {
                const d = line([iso(x + NODE_HALF, NODE_Y, DECK_Z), iso(NODES[index + 1].x - NODE_HALF, NODE_Y, DECK_Z)]);
                return (
                    <g key={x}>
                        <path d={d} strokeWidth="1.2" className="stroke-foreground/35" />
                        <motion.path d={d} strokeWidth="3" className="stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" {...reveal(play, { pathLength: 0 }, { pathLength: 1 }, { duration: 0.3, ease: "easeOut", delay: nodeAt(index) + 0.1 })} />
                    </g>
                );
            })}
            {NODES.map(({ label, shift = 0, Icon, x }, index) => {
                const [px, py] = iso(x, NODE_Y, DECK_Z + 8);
                return (
                    <g key={x}>
                        <LidTile x={x} y={NODE_Y} z={DECK_Z} half={NODE_HALF} Icon={Icon} play={play} glow={nodeAt(index)} />
                        {label && (
                            <motion.g {...rise(play, nodeAt(index) + 0.1)}>
                                <path d={`M${px} ${py - 12}V${py - 32}`} strokeDasharray="2 2" className={index === 0 ? "stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" : "stroke-foreground/40"} />
                                <Pill x={px + shift} y={py - 46} text={label} tone={index === 0 ? "live" : "plain"} />
                            </motion.g>
                        )}
                    </g>
                );
            })}

            {/* The customer's phone on its stand. */}
            <Stand x={PHONE.x + PHONE.w / 2} y={PHONE.y} half={PHONE.w / 2 - 22} depth={12} z={PHONE.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...PHONE}>
                    <g className="stroke-none">
                        <circle cx="24" cy="24" r="12" className="fill-muted" />
                        <text x="24" y="28" textAnchor="middle" className="fill-foreground text-[9.5px] font-semibold">
                            GS
                        </text>
                    </g>
                    <Label x={44} y={22} className="text-[12.5px] font-semibold">
                        Glow Studio
                    </Label>
                    <Label x={44} y={35} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp
                    </Label>
                    <path d={`M0 46H${PHONE.w}`} className="stroke-border" />

                    {sent && (
                        <motion.g {...pop}>
                            <Bubble x={PHONE.w - 16} y={58} lines={["Hi! I'm at", "your counter"]} side="out" />
                        </motion.g>
                    )}
                    {stage >= 2 && (
                        <motion.g {...pop}>
                            <Bubble x={16} y={106} lines={["Welcome! 10% off", "your first visit"]} side="in" />
                        </motion.g>
                    )}

                    {/* The composer: the opening message is ready to send, then it clears. */}
                    <rect x="10" y="156" width={PHONE.w - 50} height="34" rx="12" className="fill-background stroke-foreground/30" />
                    {sent ? (
                        <Label x={22} y={177} className="fill-muted-foreground text-[11px]">
                            Message
                        </Label>
                    ) : (
                        <Label x={20} y={170} className="text-[10.5px]">
                            Hi! I&apos;m at
                            <tspan x="20" dy="12">
                                your counter
                            </tspan>
                        </Label>
                    )}
                    <circle cx={PHONE.w - 22} cy="173" r="14" className={cn("stroke-none transition-colors duration-300", sent ? "fill-muted" : "fill-primary")} />
                    <g transform={`translate(${PHONE.w - 29} 166)`}>
                        <IconSend size={14} stroke={1.3} className={cn("transition-[color,opacity] duration-300", sent ? "text-foreground opacity-45" : "text-primary-foreground")} />
                    </g>
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const qrCodesScenes = [CreateScene, ShareScene, AutomationScene] as const;
