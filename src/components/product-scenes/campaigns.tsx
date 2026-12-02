"use client";

import { CX, CY, floorPlane, frontPlane, hull, iso, line, rounded, type Pt } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE, Tile, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconCalendarEvent, IconDiscount, IconFileSpreadsheet, IconFilter, IconGift, IconHandClick, IconPencilPlus, type TablerIcon } from "@tabler/icons-react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useId, type ReactNode } from "react";

/*
 * The Campaigns product page's How it works scenes, drawn with the home page's
 * isometric hairline kit. Each takes `play`: true runs its little story from the
 * start, false shows the finished frame.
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

/** A small tile standing on a lid at height z, with its icon on top. `glow` fades in its orange outline and icon. */
function LidTile({ x, y, z, half, Icon, play, glow }: { x: number; y: number; z: number; half: number; Icon: TablerIcon; play: boolean; glow?: number }) {
    const top = z + 8;
    const icon = half * 0.92;
    return (
        <>
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={9} z0={z} z1={top} />
            <g transform={floorPlane(top)}>
                <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                    <Icon size={icon} stroke={1.25} className="text-foreground opacity-55" />
                </g>
                {glow !== undefined && (
                    <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: glow })}>
                        <rect x={x - half} y={y - half} width={half * 2} height={half * 2} rx="9" className="fill-background stroke-primary" strokeWidth="1.5" />
                        <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                            <Icon size={icon} stroke={1.25} className="text-primary" />
                        </g>
                    </motion.g>
                )}
            </g>
        </>
    );
}

/* ---------- 1. Start from a template ---------- */

const TRAY: Pt = [-60, 55];
const GAP = 32; // tile centres sit this far from the tray's centre along each axis
const TRAY_Z = 8;
const TEMPLATES: { Icon: TablerIcon; at: Pt }[] = [
    { Icon: IconCalendarEvent, at: [-1, -1] },
    { Icon: IconGift, at: [-1, 1] },
    { Icon: IconDiscount, at: [1, -1] },
];
const PICK = 2; // the weekend offer
const PICKED_AT = 1.3;

export function TemplateScene({ play }: { play: boolean }) {
    const spot = ([a, b]: Pt): Pt => [TRAY[0] + a * GAP, TRAY[1] + b * GAP];
    const [px, py] = spot(TEMPLATES[PICK].at);
    const [sx, sy] = spot([1, 1]); // the empty slot for your own
    const riserFoot = iso(px, py, TRAY_Z + 8);
    const slotAt = iso(sx, sy, TRAY_Z);
    const trayLeft = iso(TRAY[0] - GAP - 34, TRAY[1] + GAP + 34, TRAY_Z);
    return (
        <Scene view={[CX - 300, CY - 248, 480, 305]} label="Culio's template library on a tray: the weekend offer lifts out as a ready-to-use message, next to an empty slot for writing your own.">
            {/* The library tray and its templates, back to front. */}
            <Slab x0={TRAY[0] - GAP - 34} y0={TRAY[1] - GAP - 34} x1={TRAY[0] + GAP + 34} y1={TRAY[1] + GAP + 34} r={16} z0={0} z1={TRAY_Z} />
            <g transform={floorPlane(TRAY_Z)}>
                <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.4, delay: 0.9 })}>
                    <rect x={sx - 24} y={sy - 24} width="48" height="48" rx="9" strokeDasharray="3 3" className="stroke-foreground/45" />
                    <g transform={`translate(${sx - 11} ${sy - 11})`}>
                        <IconPencilPlus size={22} stroke={1.25} className="text-foreground opacity-55" />
                    </g>
                </motion.g>
            </g>
            {TEMPLATES.map(({ Icon, at }, index) => {
                const [x, y] = spot(at);
                const picked = index === PICK;
                return (
                    <motion.g key={index} {...reveal(play, { opacity: 0, y: -12 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.2 + index * 0.12 })}>
                        <motion.g {...(picked ? reveal(play, { y: 0 }, { y: -8 }, { ...SETTLE, delay: PICKED_AT }) : {})}>
                            <LidTile x={x} y={y} z={TRAY_Z} half={24} Icon={Icon} play={play} glow={picked ? PICKED_AT : undefined} />
                        </motion.g>
                    </motion.g>
                );
            })}

            {/* The picked template rises above its tile. */}
            <motion.path
                d={`M${riserFoot[0]} ${riserFoot[1] - 14}V${riserFoot[1] - 42}`}
                strokeDasharray="2 2"
                className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]"
                {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: PICKED_AT + 0.3 })}
            />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: PICKED_AT + 0.35 })}>
                <Upright x={px - 84} y={py} z={56} w={196} h={118}>
                    <Label x={14} y={24} className="text-[13px] font-semibold">
                        Weekend offer
                    </Label>
                    <rect x="130" y="11" width="52" height="18" rx="9" className="stroke-foreground/25" />
                    <Label x={156} y={24} anchor="middle" className="fill-muted-foreground text-[10px]">
                        Promo
                    </Label>
                    <path d="M0 36H196" strokeDasharray="2 3" className="stroke-foreground/20" />
                    <Label x={14} y={57} className="text-[13px]">
                        Glow Studio: 20% off
                    </Label>
                    <Label x={14} y={75} className="text-[13px]">
                        braids this Saturday.
                    </Label>
                    <motion.rect
                        x="14"
                        y="86"
                        width="168"
                        height="22"
                        rx="7"
                        className="fill-primary stroke-none"
                        {...reveal(play, { opacity: 0.5 }, { opacity: 1 }, { duration: 0.3, delay: PICKED_AT + 1 })}
                    />
                    <Label x={98} y={101} anchor="middle" className="fill-primary-foreground text-[11.5px] font-medium">
                        Use template
                    </Label>
                </Upright>
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.6 })}>
                <Pill x={trayLeft[0] + 10} y={trayLeft[1] - 58} text="Culio library" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1 })}>
                <Pill x={slotAt[0] + 112} y={slotAt[1] + 18} text="Or write your own" tone="muted" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Choose who gets it ---------- */

const SOURCES: { Icon: TablerIcon; y: number }[] = [
    { Icon: IconFilter, y: -96 },
    { Icon: IconHandClick, y: -32 },
    { Icon: IconFileSpreadsheet, y: 32 },
];
const SOURCE_X = -120;
const COLUMN: Pt = [20, -56];
const COLUMN_HALF = 36;
const REACH_TOP = 58;
// Who drops out, stacked above the reach as dashed blocks: [label, bottom, top].
const LEFT_OUT: [string, number, number][] = [
    ["No consent 41", 62, 72],
    ["Opted out 12", 76, 83],
    ["Invalid number 6", 87, 92],
];

/** A slab drawn in dashed hairlines: there, but not counted. */
function GhostSlab({ x0, y0, x1, y1, r, z0, z1 }: { x0: number; y0: number; x1: number; y1: number; r: number; z0: number; z1: number }) {
    const ring = rounded(x0, y0, x1, y1, r);
    const shell = `${line(hull([...ring.map(([x, y]) => iso(x, y, z0)), ...ring.map(([x, y]) => iso(x, y, z1))]))}Z`;
    return (
        <>
            <path d={shell} strokeDasharray="3 3" className="fill-background stroke-foreground/40" />
            <g transform={floorPlane(z1)}>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={r} strokeDasharray="3 3" className="fill-background stroke-foreground/40" />
            </g>
        </>
    );
}

export function AudienceScene({ play }: { play: boolean }) {
    const [cx, cy] = COLUMN;
    const box = { x0: cx - COLUMN_HALF, y0: cy - COLUMN_HALF, x1: cx + COLUMN_HALF, y1: cy + COLUMN_HALF, r: 10 };
    const lit = iso(SOURCE_X, SOURCES[0].y, 7);
    const last = iso(SOURCE_X, SOURCES[2].y, 0);
    const edge = iso(cx + COLUMN_HALF, cy - COLUMN_HALF, 0); // the column's right-hand corner
    const top = iso(cx, cy, LEFT_OUT[2][2]);
    const reach = iso(cx + COLUMN_HALF, cy - COLUMN_HALF, REACH_TOP / 2);
    const middle = iso(cx + COLUMN_HALF, cy - COLUMN_HALF, (LEFT_OUT[1][1] + LEFT_OUT[1][2]) / 2);
    const pillLeft = edge[0] + 30;
    const fill = 1.1; // the reach block rises
    const drop = (index: number) => 1.75 + index * 0.25;
    return (
        <Scene
            view={[CX - 228, CY - 228, 525, 300]}
            label="A VIP segment is picked as the audience. Its contacts stack into a column: 832 can be reached, while 41 without consent, 12 opted out and 6 invalid numbers are left out, with a cost estimate on top."
        >
            <Wire
                points={[
                    [SOURCE_X + 28, SOURCES[0].y],
                    [cx - COLUMN_HALF - 20, SOURCES[0].y],
                    [cx - COLUMN_HALF - 20, cy],
                    [cx - COLUMN_HALF, cy],
                ]}
                live
                play={play}
                delay={0.6}
                duration={0.9}
            />
            {/* Where the audience comes from: a segment, picked contacts or an uploaded list. */}
            {SOURCES.map(({ Icon, y }, index) => (
                <motion.g key={y} {...reveal(play, { opacity: 0, y: 8 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.08 })}>
                    <motion.g {...(index === 0 ? reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: 0.45 }) : {})}>
                        <Tile x={SOURCE_X} y={y} Icon={Icon} />
                        {index === 0 && <TileGlow x={SOURCE_X} y={y} play={play} delay={0.45} />}
                    </motion.g>
                </motion.g>
            ))}

            {/* The column: everyone who can be reached, then who is left out, dashed. */}
            <motion.g {...reveal(play, { opacity: 0, y: 30 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: fill })}>
                <Slab {...box} z0={0} z1={REACH_TOP} top="stroke-primary" />
                <g transform={floorPlane(REACH_TOP)}>
                    <rect x={box.x0} y={box.y0} width={COLUMN_HALF * 2} height={COLUMN_HALF * 2} rx={box.r} className="fill-primary/15 stroke-none" />
                </g>
            </motion.g>
            {LEFT_OUT.map(([label, z0, z1], index) => {
                const mid = iso(cx + COLUMN_HALF, cy - COLUMN_HALF, (z0 + z1) / 2);
                const pillY = middle[1] - 18 + (1 - index) * 34;
                return (
                    <g key={label}>
                        <motion.g {...reveal(play, { opacity: 0, y: -24 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: drop(index) })}>
                            <GhostSlab {...box} z0={z0} z1={z1} />
                        </motion.g>
                        <motion.g {...reveal(play, { opacity: 0, x: -6 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: drop(index) + 0.15 })}>
                            <path d={`M${mid[0] + 4} ${mid[1]}L${pillLeft - 8} ${pillY}H${pillLeft}`} strokeDasharray="2 2" className="stroke-foreground/30" />
                            <Pill x={pillLeft + (label.length * 6.4 + 20) / 2} y={pillY} text={label} tone="muted" />
                        </motion.g>
                    </g>
                );
            })}

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.6 })}>
                <Pill x={lit[0] - 16} y={lit[1] - 44} text="VIP segment" tone="live" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.75 })}>
                <Pill x={last[0] + 30} y={last[1] + 50} text="or picked contacts, or a list" tone="muted" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, x: -6 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: fill + 0.4 })}>
                <path d={`M${reach[0] + 4} ${reach[1]}H${pillLeft}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={pillLeft + 44} y={reach[1]} text="Reach 832" tone="live" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: drop(2) + 0.45 })}>
                <path d={`M${top[0]} ${top[1] - 10}V${top[1] - 72}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={top[0]} y={top[1] - 84} text="Est. cost GH₵ 96" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Send and measure ---------- */

const BAR_X = -110; // where every bar starts
const BAR_HALF = 13; // half a bar's depth
const BAR_Z = 10;
const RESULTS: { label: string; value: string; length: number }[] = [
    { label: "Delivered", value: "812", length: 240 },
    { label: "Read", value: "640", length: 190 },
    { label: "Replies", value: "96", length: 58 },
    { label: "Conversions", value: "31", length: 34 },
    { label: "Opt-outs", value: "4", length: 12 },
];
const LIT = 3; // conversions
const rowY = (index: number) => -110 + index * 42;

/** The screen outline of a box on the floor, used to clip a bar as it grows. */
function boxOutline(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const corners = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [iso(x, y, z0), iso(x, y, z1)]));
    return `${line(hull(corners))}Z`;
}

/** A result bar lying along world x: it grows out from the start line when playing. */
function ResultBar({ y, length, lit, play, delay }: { y: number; length: number; lit: boolean; play: boolean; delay: number }) {
    const clip = `${useId().replace(/[^\w-]/g, "")}-bar`;
    const grown = useMotionValue(play ? 0 : 1);
    useEffect(() => {
        if (!play) return;
        const controls = animate(grown, 1, { duration: 0.8, delay, ease: [0.45, 0, 0.25, 1] });
        return () => controls.stop();
    }, [play, delay, grown]);
    const outline = useTransform(grown, (k) => boxOutline(BAR_X - 3, BAR_X + length * k + 2, y - BAR_HALF - 3, y + BAR_HALF + 3, -2, BAR_Z + 3));
    return (
        <g>
            {/* The track it grows along. */}
            <g transform={floorPlane(0)}>
                <rect x={BAR_X - 5} y={y - BAR_HALF - 5} width={250} height={(BAR_HALF + 5) * 2} rx="9" strokeDasharray="2 3" className="stroke-foreground/20" />
            </g>
            <defs>
                <clipPath id={clip}>
                    <motion.path d={outline} />
                </clipPath>
            </defs>
            <g clipPath={`url(#${clip})`}>
                <Slab x0={BAR_X} y0={y - BAR_HALF} x1={BAR_X + length} y1={y + BAR_HALF} r={Math.min(8, length / 2)} z0={0} z1={BAR_Z} top={lit ? "stroke-primary fill-primary/15" : undefined} />
            </g>
        </g>
    );
}

export function ResultsScene({ play }: { play: boolean }) {
    const at = (index: number) => 0.5 + index * 0.3;
    const head = iso(BAR_X, rowY(0), 0);
    return (
        <Scene
            view={[CX - 285, CY - 180, 550, 300]}
            label="The weekend offer's results fill in as bars: 812 delivered, 640 read, 96 replies, 31 conversions and 4 opt-outs."
        >
            {RESULTS.map(({ label, value, length }, index) => {
                const y = rowY(index);
                const lit = index === LIT;
                const start = iso(BAR_X, y, 0);
                const end = iso(BAR_X + length, y, BAR_Z);
                return (
                    <g key={label}>
                        <ResultBar y={y} length={length} lit={lit} play={play} delay={at(index)} />
                        <Float x={start[0]} y={start[1]}>
                            <text x={start[0] - 22} y={start[1] + 4} textAnchor="end" className={cn("stroke-none text-[12.5px]", lit ? "fill-primary font-semibold" : "fill-muted-foreground")}>
                                {label}
                            </text>
                        </Float>
                        <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: at(index) + 0.6 })}>
                            <Float x={end[0]} y={end[1]}>
                                <text x={end[0] + 20} y={end[1] + 12} className={cn("stroke-none text-[13.5px] font-semibold", lit ? "fill-primary" : "fill-foreground")}>
                                    {value}
                                </text>
                            </Float>
                        </motion.g>
                    </g>
                );
            })}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Pill x={head[0] - 165} y={head[1] - 52} text="Weekend offer · sent" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.25 })}>
                <Pill x={head[0] - 165} y={head[1] - 18} text="WhatsApp, SMS fallback" tone="muted" />
            </motion.g>
        </Scene>
    );
}

export const campaignsScenes = [TemplateScene, AudienceScene, ResultsScene] as const;
