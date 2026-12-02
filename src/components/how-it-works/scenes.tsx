"use client";

import { CX, CY, floorPlane, frontPlane, iso, line, type Pt } from "@/components/hero-scene/geometry";
import { LidMark, Slab } from "@/components/hero-scene/parts";
import { cn } from "@/lib/utils";
import {
    IconBell,
    IconBrandInstagram,
    IconBrandWhatsapp,
    IconCalendarCheck,
    IconMessage,
    IconQrcode,
    IconRefresh,
    IconStar,
    type TablerIcon,
} from "@tabler/icons-react";
import { motion, type TargetAndTransition, type Transition } from "motion/react";
import { createContext, use, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * The four How it works scenes, drawn with the hero's isometric kit. Each takes
 * `play`: true runs its little story from the start, false shows the finished
 * frame. The section remounts a scene when its step becomes active.
 */

export const SETTLE = { type: "spring", bounce: 0, visualDuration: 0.55 } as const;
export const TILE = 28;

/*
 * Labels and cards stop growing once a scene is drawn larger than this many pixels per
 * unit, so their text stays the size of the hero's labels however wide the column gets.
 */
const MAX_LABEL_SCALE = 1.05;
const LabelScale = createContext(1);
/** Raise the cap above for a stage that should show larger labels, such as a product page's hero. */
export const LabelScaleLimit = createContext(MAX_LABEL_SCALE);

/** Shrinks its contents about (x, y) when the scene is drawn large, keeping text at a steady size. */
export function Float({ x, y, children }: { x: number; y: number; children: ReactNode }) {
    const k = use(LabelScale);
    // Always a <g>, so its contents keep their DOM nodes (and measured sizes) as k changes.
    return <g transform={k === 1 ? undefined : `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`}>{children}</g>;
}

/*
 * The floor layer: a group drawn just above the grid and below everything else in a scene. Grey bases of
 * wires and traces go here, so a later trace's dashes never paint over an earlier trace's orange fill.
 */
const FloorSlot = createContext<SVGGElement | null>(null);

/** Draws its children on the scene's floor layer, under every orange fill and object. */
export function FloorLayer({ children }: { children: ReactNode }) {
    const slot = use(FloorSlot);
    return slot ? createPortal(children, slot) : <>{children}</>;
}

/** Motion props that animate from `from` to `to` when playing, or sit at `to` when not. */
export function reveal(play: boolean, from: TargetAndTransition, to: TargetAndTransition, transition: Transition) {
    return play ? { initial: from, animate: to, transition } : { initial: false as const, animate: to };
}

/* ---------- Shared pieces ---------- */

export function Scene({ view, label, children }: { view: [number, number, number, number]; label: string; children: ReactNode }) {
    const id = useId().replace(/[^\w-]/g, "");
    const [x, y, w, h] = view;
    const svgRef = useRef<SVGSVGElement>(null);
    const [k, setK] = useState(1);
    const [floor, setFloor] = useState<SVGGElement | null>(null);
    const limit = use(LabelScaleLimit);
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;
        const observer = new ResizeObserver(() => {
            // The drawing fits inside the box (preserveAspectRatio meet), so it's limited by whichever side is tighter.
            const box = svg.getBoundingClientRect();
            const scale = Math.min(box.width / w, box.height / h);
            setK(scale > 0 ? Math.min(1, limit / scale) : 1);
        });
        observer.observe(svg);
        return () => observer.disconnect();
    }, [w, h, limit]);
    return (
        <svg ref={svgRef} viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={label} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" className="block size-full">
            <defs>
                <radialGradient id={`${id}-fade`} cx={x + w / 2} cy={y + h / 2 + 20} r={Math.max(w, h) * 0.55} gradientUnits="userSpaceOnUse">
                    <stop offset="0.3" stopColor="white" />
                    <stop offset="1" stopColor="black" />
                </radialGradient>
                <mask id={`${id}-floor`} maskUnits="userSpaceOnUse" x={x} y={y} width={w} height={h}>
                    <rect x={x} y={y} width={w} height={h} fill={`url(#${id}-fade)`} />
                </mask>
            </defs>
            {/* The floor grid, fading out toward the edges. */}
            <g mask={`url(#${id}-floor)`} className="stroke-border" strokeDasharray="2 4">
                {Array.from({ length: 17 }, (_, i) => -320 + i * 40).map((k) => (
                    <path key={k} d={`${line([iso(k, -320, 0), iso(k, 320, 0)])}${line([iso(-320, k, 0), iso(320, k, 0)])}`} />
                ))}
            </g>
            <g ref={setFloor} />
            <FloorSlot value={floor}>
                <LabelScale value={k}>{children}</LabelScale>
            </FloorSlot>
        </svg>
    );
}

/** A channel tile: a low slab with its icon on the lid; `lit` outlines it in orange. */
export function Tile({ x, y, Icon, lit }: { x: number; y: number; Icon: TablerIcon; lit?: boolean }) {
    return (
        <>
            <Slab x0={x - TILE} y0={y - TILE} x1={x + TILE} y1={y + TILE} r={10} z0={0} z1={7} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(7)}>
                <g transform={`translate(${x - 14} ${y - 14})`}>
                    <Icon size={28} stroke={1.3} className={cn("transition-[color,opacity] duration-500", lit ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
        </>
    );
}

/** An orange outline laid over a tile's lid, faded in when the tile lights up. */
export function TileGlow({ x, y, play, delay }: { x: number; y: number; play: boolean; delay: number }) {
    return (
        <g transform={floorPlane(7)}>
            <motion.rect
                x={x - TILE}
                y={y - TILE}
                width={TILE * 2}
                height={TILE * 2}
                rx="10"
                className="stroke-primary"
                strokeWidth="1.5"
                {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay })}
            />
        </g>
    );
}

/** A small hub: two stacked slabs with the Culio mark on its lid. */
export function Hub({ x = 0, y = 0, half = 44 }: { x?: number; y?: number; half?: number }) {
    return (
        <>
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={0} z1={11} />
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={15} z1={26} />
            <g transform={floorPlane(26)}>
                <rect x={x - half + 7} y={y - half + 7} width={(half - 7) * 2} height={(half - 7) * 2} rx="8" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
            </g>
            <LidMark x={x} y={y} z={26} size={half * 0.75} />
        </>
    );
}

/** A label floating in screen space, centred on (x, y), sized like the hero's channel labels. */
export function Pill({ x, y, text, tone = "plain" }: { x: number; y: number; text: string; tone?: "plain" | "live" | "muted" }) {
    const pillRef = useRef<SVGRectElement>(null);
    const textRef = useRef<SVGTextElement>(null);
    const estimate = text.length * 5.8 + 20;
    // Fit the pill to the rendered text once the font is in.
    useLayoutEffect(() => {
        let live = true;
        const fit = () => {
            const measured = textRef.current?.getComputedTextLength();
            if (!live || !pillRef.current || !measured) return;
            const width = measured + 20;
            pillRef.current.setAttribute("x", String(x - width / 2));
            pillRef.current.setAttribute("width", String(width));
        };
        fit();
        // Measure again once the web font is in, in case the first pass used the fallback.
        document.fonts.ready.then(fit);
        return () => {
            live = false;
        };
    }, [x, text]);
    return (
        <Float x={x} y={y}>
            <rect ref={pillRef} x={x - estimate / 2} y={y - 14} width={estimate} height="28" rx="14" className={cn("fill-background transition-colors duration-500", tone === "live" ? "stroke-primary" : tone === "muted" ? "stroke-foreground/20" : "stroke-foreground/40")} />
            <text ref={textRef} x={x} y={y + 4.5} textAnchor="middle" className={cn("stroke-none text-[13.5px] font-medium transition-colors duration-500", tone === "live" ? "fill-primary" : tone === "muted" ? "fill-muted-foreground" : "fill-foreground")}>
                {text}
            </text>
        </Float>
    );
}

/** A wire on the floor; `live` gives it the soft orange body and a bright segment that runs along it. */
export function Wire({ points, live, play, delay = 0, duration = 1, repeat = false }: { points: [number, number][]; live?: boolean; play: boolean; delay?: number; duration?: number; repeat?: boolean }) {
    const d = line(points.map(([x, y]) => iso(x, y, 0)));
    return (
        <g>
            <path d={d} strokeWidth="1.2" className="stroke-foreground/30" />
            {live && (
                <>
                    <path d={d} transform="translate(0 3)" className="stroke-[color-mix(in_oklab,var(--primary)_20%,var(--background))]" />
                    <path d={d} strokeWidth="3" className="stroke-[color-mix(in_oklab,var(--primary)_40%,var(--background))]" />
                    {play && (
                        <motion.path
                            d={d}
                            strokeWidth="3"
                            className="stroke-primary"
                            initial={{ pathLength: 0.22, pathOffset: -0.22, opacity: 0 }}
                            animate={{ pathOffset: [-0.22, 1], opacity: [0, 1, 1, 0] }}
                            transition={{
                                pathOffset: { duration, delay, ease: [0.45, 0, 0.25, 1], repeat: repeat ? Infinity : 0, repeatDelay: 1.2 },
                                opacity: { duration, delay, times: [0, 0.12, 0.85, 1], repeat: repeat ? Infinity : 0, repeatDelay: 1.2 },
                            }}
                        />
                    )}
                </>
            )}
        </g>
    );
}

/* ---------- 1. Connect ---------- */

const CONNECT: { name: string; Icon: TablerIcon; x: number; y: number; wire: [number, number][] }[] = [
    { name: "WhatsApp", Icon: IconBrandWhatsapp, x: -150, y: 10, wire: [[-44, 10], [-150 + TILE, 10]] },
    { name: "SMS", Icon: IconMessage, x: 10, y: -150, wire: [[10, -44], [10, -150 + TILE]] },
    { name: "QR code", Icon: IconQrcode, x: 140, y: -10, wire: [[44, -10], [140 - TILE, -10]] },
    { name: "Instagram", Icon: IconBrandInstagram, x: -10, y: 140, wire: [[-10, 44], [-10, 140 - TILE]] },
];

export function ConnectScene({ play }: { play: boolean }) {
    const at = (index: number) => 0.3 + index * 0.45;
    const back = CONNECT.slice(0, 2);
    const front = CONNECT.slice(2);
    const tile = (c: (typeof CONNECT)[number], index: number) => {
        const [px, py] = iso(c.x, c.y, 7);
        return (
            <motion.g key={c.name} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: at(index) + 0.45 })}>
                <Tile x={c.x} y={c.y} Icon={c.Icon} />
                <TileGlow x={c.x} y={c.y} play={play} delay={at(index) + 0.45} />
                <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: at(index) + 0.55 })}>
                    <Pill x={px} y={py - 44} text={`${c.name} ✓`} tone="live" />
                </motion.g>
            </motion.g>
        );
    };
    return (
        <Scene view={[CX - 230, CY - 160, 460, 280]} label="Culio's hub connecting to WhatsApp, SMS, a QR code and Instagram one after another.">
            {CONNECT.map((c, index) => (
                <g key={c.name}>
                    <Wire points={c.wire} play={false} />
                    <motion.path
                        d={line(c.wire.map(([x, y]) => iso(x, y, 0)))}
                        strokeWidth="3"
                        className="stroke-[color-mix(in_oklab,var(--primary)_50%,var(--background))]"
                        {...reveal(play, { pathLength: 0 }, { pathLength: 1 }, { duration: 0.45, ease: "easeOut", delay: at(index) })}
                    />
                </g>
            ))}
            {back.map((c, index) => tile(c, index))}
            <Hub />
            {front.map((c, index) => tile(c, index + 2))}
        </Scene>
    );
}

/* ---------- 2. Answer ---------- */

const ASK_TILE: Pt = [-150, 40];
const HUB_AT: Pt = [40, -40];

export function AnswerScene({ play }: { play: boolean }) {
    const [hx, hy] = HUB_AT;
    const lid = iso(hx, hy, 26);
    // Where the message bubble and reply card meet the scene: they scale about these points.
    const bubbleAt = iso(ASK_TILE[0], ASK_TILE[1], 60);
    const cardAt = iso(76, hy, 88);
    return (
        <Scene view={[CX - 250, CY - 195, 500, 300]} label="A customer's WhatsApp message travels to Culio, and the agent replies and tags the lead.">
            <Wire points={[[ASK_TILE[0] + TILE, ASK_TILE[1]], [hx, ASK_TILE[1]], [hx, hy + 44]]} live play={play} delay={0.7} duration={1} />
            <Tile x={ASK_TILE[0]} y={ASK_TILE[1]} Icon={IconBrandWhatsapp} lit />
            <Hub x={hx} y={hy} />

            {/* The customer's message, floating above their channel. */}
            <motion.g {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.15 })}>
                <Float x={bubbleAt[0]} y={bubbleAt[1]}>
                <g transform={frontPlane(ASK_TILE[1])}>
                    <g transform="translate(-229 -106)">
                        {/* The get started section's iMessage bubble: fully rounded, with a curled tail drawn
                            the same way, a bubble-coloured corner and a page-coloured one that carves the curl. */}
                        <rect width="158" height="38" rx="19" className="fill-primary stroke-none" />
                        <path d="M146 18H166V38H161A15 15 0 0 1 146 23Z" className="fill-primary stroke-none" />
                        <path d="M158 18H168V38A10 10 0 0 1 158 28Z" className="fill-background stroke-none" />
                        <text x="16" y="24" className="fill-primary-foreground stroke-none text-[14px]">
                            How much for braids?
                        </text>
                    </g>
                </g>
                </Float>
            </motion.g>

            {/* The hub answers: a pulse on its lid, then the reply card rises. */}
            {play && (
                <g transform={floorPlane(26)}>
                    <motion.rect
                        x={hx - 37}
                        y={hy - 37}
                        width="74"
                        height="74"
                        rx="8"
                        className="stroke-primary"
                        initial={{ opacity: 0, scale: 1 }}
                        animate={{ opacity: [0, 1, 0], scale: [1, 1, 1.25] }}
                        transition={{ duration: 0.8, delay: 1.75, ease: "easeOut" }}
                    />
                </g>
            )}
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2 })}>
                <Float x={cardAt[0]} y={cardAt[1]}>
                <g transform={frontPlane(hy)}>
                    <g transform="translate(-20 -176)">
                        <rect width="192" height="88" rx="16" className="fill-background stroke-foreground/60" />
                        <text x="14" y="24" className="fill-primary stroke-none text-[12.5px] font-semibold">
                            Culio agent · 4s
                        </text>
                        <text x="14" y="50" className="fill-foreground stroke-none text-[14px]">
                            Braids start at GH₵ 250.
                        </text>
                        <text x="14" y="70" className="fill-foreground stroke-none text-[14px]">
                            Saturday at 10:00 or 14:00?
                        </text>
                    </g>
                </g>
                </Float>
            </motion.g>

            {/* The lead gets tagged. */}
            {["New lead", "Braids", "Hot"].map((tag, index) => (
                <motion.g key={tag} {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.5 + index * 0.18 })}>
                    <Pill x={lid[0] + 112} y={lid[1] + 34 + index * 36} text={tag} tone={index === 2 ? "live" : "plain"} />
                </motion.g>
            ))}
        </Scene>
    );
}

/* ---------- 3. Book ---------- */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CELL = 50;
// Bookings already on the week: [day, slot].
const TAKEN: [number, number][] = [[0, 0], [1, 2], [2, 1], [3, 0], [3, 2], [4, 1], [5, 0], [5, 1]];

export function BookScene({ play }: { play: boolean }) {
    const x0 = -150, y0 = -75;
    const block = { day: 5, slot: 2 };
    const bx = x0 + block.day * CELL, by = y0 + block.slot * CELL;
    const top = iso(bx + CELL / 2, by + CELL / 2, 22);
    return (
        <Scene view={[CX - 235, CY - 150, 470, 285]} label="A week calendar where a new booking drops onto Saturday at 10:00.">
            <Slab x0={x0 - 10} y0={y0 - 32} x1={-x0 + 10} y1={-y0 + 10} r={16} z0={0} z1={10} />
            <g transform={floorPlane(10)}>
                {DAYS.map((day, d) => (
                    <text key={day} x={x0 + d * CELL + CELL / 2} y={y0 - 16} textAnchor="middle" className={cn("stroke-none text-[11px]", d === block.day ? "fill-primary font-semibold" : "fill-muted-foreground")}>
                        {day}
                    </text>
                ))}
                {DAYS.map((day, d) =>
                    [0, 1, 2].map((slot) => {
                        const taken = TAKEN.some(([td, ts]) => td === d && ts === slot);
                        return (
                            <rect
                                key={`${day}-${slot}`}
                                x={x0 + d * CELL + 4}
                                y={y0 + slot * CELL + 4}
                                width={CELL - 8}
                                height={CELL - 8}
                                rx="7"
                                className={cn(taken ? "fill-foreground/5 stroke-foreground/25" : "stroke-foreground/15")}
                                strokeDasharray={taken ? undefined : "2 3"}
                            />
                        );
                    }),
                )}
            </g>

            {/* The new booking drops into its slot, then lights up. */}
            <motion.g {...reveal(play, { y: -120, opacity: 0 }, { y: 0, opacity: 1 }, { type: "spring", bounce: 0.15, visualDuration: 0.7, delay: 0.4 })}>
                <Slab x0={bx + 6} y0={by + 6} x1={bx + CELL - 6} y1={by + CELL - 6} r={7} z0={10} z1={22} top="stroke-primary" />
                <g transform={floorPlane(22)}>
                    <motion.rect
                        x={bx + 6}
                        y={by + 6}
                        width={CELL - 12}
                        height={CELL - 12}
                        rx="7"
                        className="fill-primary/20 stroke-primary"
                        {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: 1.1 })}
                    />
                </g>
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1.3 })}>
                <path d={`M${top[0]} ${top[1] - 10}V${top[1] - 36}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={top[0]} y={top[1] - 48} text="Sat 10:00 · Braids · Ama B." tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 4. Follow up ---------- */

const STEPS: { label: string; Icon: TablerIcon; x: number }[] = [
    { label: "Confirmed · now", Icon: IconCalendarCheck, x: -195 },
    { label: "Reminder · Fri 18:00", Icon: IconBell, x: -65 },
    { label: "Review · Sun", Icon: IconStar, x: 65 },
    { label: "Winback · 60 days", Icon: IconRefresh, x: 195 },
];

export function FollowUpScene({ play }: { play: boolean }) {
    const at = (index: number) => 0.35 + index * 0.62;
    return (
        <Scene view={[CX - 245, CY - 170, 490, 300]} label="Four follow-ups lighting up in turn: confirmation, reminder, review request and winback.">
            <Wire points={[[STEPS[0].x + TILE, 0], [STEPS[3].x - TILE, 0]]} live play={play} delay={0.2} duration={2.2} />
            {STEPS.map(({ label, Icon, x }, index) => {
                const [px, py] = iso(x, 0, 7);
                return (
                    <motion.g key={label} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: at(index) })}>
                        <Tile x={x} y={0} Icon={Icon} />
                        <TileGlow x={x} y={0} play={play} delay={at(index)} />
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: at(index) + 0.1 })}>
                            <Pill x={px} y={py - 44} text={label} tone={index === 0 ? "live" : "plain"} />
                        </motion.g>
                    </motion.g>
                );
            })}
        </Scene>
    );
}
