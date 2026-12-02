"use client";

import { CX, CY, floorPlane, frontPlane, iso, line } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { FloorLayer, Float, Hub, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandWhatsapp, IconCode, IconCopy, IconLink, IconPhoto, IconSend, IconUser } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The Website widget page's scenes, drawn with the home page's isometric hairline kit.
 * The widget is a click-to-WhatsApp button, never a chat window on the site: tapping it
 * opens WhatsApp with a message ready to send, and the chat carries on in WhatsApp and
 * the shared inbox. Each takes `play`: true runs its story from the start, false shows
 * the finished frame.
 */

/* ---------- Shared pieces ---------- */

/**
 * An upright card standing in the plane at depth y, from world x across `w`, with its bottom at height z.
 * It shrinks about the middle of its bottom edge when the scene is drawn large, so it stays seated on whatever is under it.
 */
function Upright({ x, y, z, w, h, r = 14, bare, className, children }: { x: number; y: number; z: number; w: number; h: number; r?: number; bare?: boolean; className?: string; children: ReactNode }) {
    const [fx, fy] = iso(x + w / 2, y, z);
    return (
        <Float x={fx} y={fy}>
            <g transform={frontPlane(y)}>
                <g transform={`translate(${x} ${-(z + h)})`}>
                    {!bare && <rect width={w} height={h} rx={r} className={cn("fill-background stroke-foreground/60", className)} />}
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

/** A chat bubble sized to its text, with the get started section's curled tail. `x` is its left edge coming in, its right edge going out; `small` fits a phone screen. */
function ChatBubble({ x, y, text, side, small }: { x: number; y: number; text: string; side: "in" | "out"; small?: boolean }) {
    const w = text.length * (small ? 5.9 : 7) + (small ? 20 : 28);
    const h = small ? 24 : 30;
    const out = side === "out";
    const left = out ? x - w : x;
    const right = left + w,
        bottom = y + h;
    const k = small ? 1 : 1.3;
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
            <text x={left + (small ? 10 : 14)} y={y + (small ? 16 : 20)} className={cn(small ? "text-[11px]" : "text-[13.5px]", out ? "fill-primary-foreground" : "fill-foreground")}>
                {text}
            </text>
        </g>
    );
}

/** A round avatar with initials. */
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

/** A tap on a button: a ring that spreads from (cx, cy) and fades. */
function TapRing({ cx, cy, delay }: { cx: number; cy: number; delay: number }) {
    return (
        <motion.circle
            cx={cx}
            cy={cy}
            strokeWidth="1.5"
            className="stroke-primary"
            initial={{ r: 4, opacity: 0 }}
            animate={{ r: [4, 22], opacity: [0, 1, 0] }}
            transition={{ duration: 0.7, delay, ease: "easeOut" }}
        />
    );
}

/** The widget itself: the "Chat with us" button the script adds to the corner of a page. */
function WidgetButton({ x, y, on }: { x: number; y: number; on: boolean }) {
    return (
        <g>
            <rect x={x} y={y} width="104" height="24" rx="12" className={cn("transition-colors duration-300", on ? "fill-primary stroke-primary" : "fill-background stroke-foreground/50")} />
            <g transform={`translate(${x + 9} ${y + 5})`}>
                <IconBrandWhatsapp size={14} stroke={1.3} className={cn("transition-colors duration-300", on ? "text-primary-foreground" : "text-foreground")} />
            </g>
            <text x={x + 28} y={y + 16} className={cn("stroke-none text-[11px] font-medium transition-colors duration-300", on ? "fill-primary-foreground" : "fill-foreground")}>
                Chat with us
            </text>
        </g>
    );
}

/** A small stand under a card standing at depth y, centred on world x. */
function Stand({ x, y, half, depth = 12, z }: { x: number; y: number; half: number; depth?: number; z: number }) {
    return (
        <>
            <Slab x0={x - half} y0={y - depth} x1={x + half} y1={y + depth} r={Math.min(8, depth)} z0={0} z1={z} />
            <g transform={floorPlane(z)}>
                <path d={`M${x - half + 6} ${y}H${x + half - 6}`} strokeWidth="2" className="stroke-foreground/25" />
            </g>
        </>
    );
}

/** A bright segment that runs once along a floor path, for a message travelling back the other way. */
function Pulse({ points, delay, duration }: { points: [number, number][]; delay: number; duration: number }) {
    const d = line(points.map(([x, y]) => iso(x, y, 0)));
    return (
        <motion.path
            d={d}
            strokeWidth="3"
            className="stroke-primary"
            initial={{ pathLength: 0.22, pathOffset: -0.22, opacity: 0 }}
            animate={{ pathOffset: [-0.22, 1], opacity: [0, 1, 1, 0] }}
            transition={{
                pathOffset: { duration, delay, ease: [0.45, 0, 0.25, 1] },
                opacity: { duration, delay, times: [0, 0.12, 0.85, 1] },
            }}
        />
    );
}

/* ---------- Hero: from a website button to a WhatsApp lead ---------- */

const SITE = { x: -250, y: 170, z: 12, w: 214, h: 144 };
const WA: [number, number] = [20, 100];
const HUB: [number, number] = [150, 0];
const HUB_HALF = 40;
const SEAT: [number, number] = [150, -124];
const SEAT_R = 22;
// Beats: the button appears, it's tapped, WhatsApp opens with the message ready, it's sent, it lands tagged, it's assigned, it's counted.
const HERO_TIMES = [0.5, 1.1, 1.6, 2.3, 2.9, 3.4, 3.8] as const;

/** A website standing on the left: a plain page with the widget's button in its corner. */
function SitePage({ x, y, z, w, h, on, tapAt, play }: { x: number; y: number; z: number; w: number; h: number; on: boolean; tapAt?: number; play: boolean }) {
    const bx = w - 116,
        by = h - 36;
    return (
        <Upright x={x} y={y} z={z} w={w} h={h}>
            {[16, 27, 38].map((cx) => (
                <circle key={cx} cx={cx} cy="15" r="3" className="stroke-foreground/35" />
            ))}
            <rect x="52" y="7" width={w - 100} height="16" rx="8" className="stroke-foreground/25" />
            <Label x={52 + (w - 100) / 2} y={18.5} anchor="middle" className="fill-muted-foreground text-[9.5px]">
                glowstudio.com
            </Label>
            <path d={`M0 30H${w}`} className="stroke-border" />
            <Label x={16} y={54} className="text-[14px] font-semibold">
                Glow Studio
            </Label>
            <Label x={16} y={69} className="fill-muted-foreground text-[10.5px]">
                Braids · Nails · Lashes
            </Label>
            <rect x="16" y="80" width="92" height="4" rx="2" className="fill-foreground/12 stroke-none" />
            <rect x="16" y="89" width="70" height="4" rx="2" className="fill-foreground/12 stroke-none" />
            <rect x={w - 96} y="42" width="80" height="58" rx="8" className="fill-foreground/[0.03] stroke-foreground/15" />
            <g transform={`translate(${w - 67} 60)`}>
                <IconPhoto size={22} stroke={1.25} className="text-foreground opacity-35" />
            </g>
            <rect x="16" y={by - 2} width="60" height="20" rx="6" className="stroke-foreground/30" />
            <Label x={46} y={by + 11.5} anchor="middle" className="text-[10px]">
                Book now
            </Label>
            <motion.g {...reveal(play, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }, { type: "spring", stiffness: 420, damping: 24, delay: HERO_TIMES[0] })}>
                <WidgetButton x={bx} y={by} on={on} />
            </motion.g>
            {play && tapAt !== undefined && <TapRing cx={bx + 52} cy={by + 12} delay={tapAt} />}
        </Upright>
    );
}

function HeroScene({ play }: { play: boolean }) {
    const stage = useStage(play, HERO_TIMES);
    const [wx, wy] = WA;
    const [hx, hy] = HUB;
    const [sx, sy] = SEAT;
    const lid = iso(hx, hy, 26);
    const seatLabel = iso(sx, sy, 0);
    const right = iso(hx + HUB_HALF, hy - HUB_HALF, 0);
    const pop = (delay: number) => reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay });
    const toWa: [number, number][] = [
        [SITE.x + SITE.w / 2 + 64, SITE.y],
        [wx, SITE.y],
        [wx, wy + TILE],
    ];
    const toHub: [number, number][] = [
        [wx + TILE, wy],
        [hx, wy],
        [hx, hy + HUB_HALF],
    ];
    const toSeat: [number, number][] = [
        [hx, hy - HUB_HALF],
        [sx, sy + SEAT_R],
    ];
    return (
        <Scene view={[CX - 368, CY - 216, 712, 352]} label="A visitor taps the Chat with us button on a website, WhatsApp opens with a message ready to send, and the chat lands in Culio tagged Website, assigned to Efua and counted.">
            <Wire points={toWa} live play={play} delay={HERO_TIMES[1]} duration={0.6} />
            <Wire points={toHub} live play={play} delay={HERO_TIMES[3]} duration={0.7} />
            <Wire points={toSeat} live play={play} delay={HERO_TIMES[4] + 0.1} duration={0.5} />

            {/* The website, with the button in its corner. */}
            <Stand x={SITE.x + SITE.w / 2} y={SITE.y} half={64} z={SITE.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <SitePage {...SITE} on={stage >= 2} tapAt={HERO_TIMES[1]} play={play} />
            </motion.g>

            {/* WhatsApp opens with the message already written. */}
            <Tile x={wx} y={wy} Icon={IconBrandWhatsapp} lit={stage >= 3} />
            <TileGlow x={wx} y={wy} play={play} delay={HERO_TIMES[2]} />
            <motion.g {...pop(HERO_TIMES[2])}>
                <Upright x={wx - 92} y={wy} z={50} w={184} h={58} bare>
                    <Label x={4} y={10} className="fill-muted-foreground text-[10.5px]">
                        Ready to send in WhatsApp
                    </Label>
                    <rect x="0" y="20" width="184" height="36" rx="18" className="fill-background stroke-foreground/50" />
                    <Label x={16} y={42.5} className="text-[12.5px]">
                        Hi! I&apos;d like to book
                    </Label>
                    <circle cx="164" cy="38" r="13" className="fill-primary stroke-none" />
                    <g transform="translate(157 31)">
                        <IconSend size={14} stroke={1.5} className="text-primary-foreground" />
                    </g>
                    {play && <TapRing cx={164} cy={38} delay={HERO_TIMES[3]} />}
                </Upright>
            </motion.g>

            {/* Culio: the lead lands, is tagged, goes to Efua, and is counted. */}
            <Hub x={hx} y={hy} half={HUB_HALF} />
            {play && <LidFlash x={hx} y={hy} half={HUB_HALF - 7} r={8} z={26} delay={HERO_TIMES[4] - 0.1} />}
            <motion.g {...pop(HERO_TIMES[4])}>
                <Pill x={lid[0]} y={lid[1] - 46} text="Tag · Website" />
            </motion.g>

            <motion.g initial={false} animate={{ y: stage >= 6 ? -5 : 0 }} transition={SETTLE}>
                <Slab x0={sx - SEAT_R} y0={sy - SEAT_R} x1={sx + SEAT_R} y1={sy + SEAT_R} r={SEAT_R} z0={0} z1={9} top={stage >= 6 ? "stroke-primary" : undefined} />
                <g transform={floorPlane(9)}>
                    <g transform={`translate(${sx - 11} ${sy - 11})`}>
                        <IconUser size={22} stroke={1.3} className={cn("transition-[color,opacity] duration-300", stage >= 6 ? "text-primary" : "text-foreground opacity-55")} />
                    </g>
                </g>
            </motion.g>
            <motion.g {...pop(HERO_TIMES[5])}>
                <Pill x={seatLabel[0] + 4} y={seatLabel[1] - 62} text="Assigned to Efua" tone="live" />
            </motion.g>
            <motion.g {...pop(HERO_TIMES[6])}>
                <Pill x={right[0] + 58} y={right[1] + 22} text="38 chats from your site" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 1. Create a website link ---------- */

const FORM = { x: -214, y: 40, z: 12, w: 216, h: 168 };
const FORM_TAGS: [string, number, number][] = [
    ["Website", 12, 62],
    ["New lead", 80, 68],
];
const TEAM = ["Kojo", "Efua", "Esi"];
const PICKED = 1;
const SEAT_STEP = 52;
const teamSeat = (index: number): [number, number] => [-20 + index * SEAT_STEP, -80 - index * SEAT_STEP];
const FORK: [number, number] = [-36, 40];
// Beats: the message is written, tags are added, Efua is picked, the link is created.
const CREATE_TIMES = [0.6, 1.2, 1.8, 2.5] as const;

/** A dashed trace on the floor that fills in orange once `lit`. */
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

function CreateScene({ play }: { play: boolean }) {
    const stage = useStage(play, CREATE_TIMES);
    const picked = stage >= 3;
    const ready = stage >= 4;
    const pop = reveal(play, { opacity: 0, x: 10 }, { opacity: 1, x: 0 }, { ...SETTLE });
    const [ex, ey] = teamSeat(PICKED);
    const efua = iso(ex, ey, 9);
    return (
        <Scene view={[CX - 222, CY - 228, 500, 281]} label="A new website link in Culio: an opening message, the Website and New lead tags, and Efua picked to get the lead, then the link is created.">
            {/* Who gets the lead: a trace from the form to each teammate, Efua's lit once she's picked. */}
            {TEAM.map((name, index) => (
                <Trace key={name} points={[FORK, teamSeat(index)]} lit={picked && index === PICKED} play={play} />
            ))}
            {TEAM.map((name, index) => {
                const [x, y] = teamSeat(index);
                const [lx, ly] = iso(x, y, 0);
                const on = picked && index === PICKED;
                return (
                    <motion.g key={name} {...reveal(play, { opacity: 0, y: -20 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: 0.3 + index * 0.15 })}>
                        <motion.g initial={false} animate={{ y: on ? -5 : 0 }} transition={SETTLE}>
                            <Slab x0={x - 22} y0={y - 22} x1={x + 22} y1={y + 22} r={22} z0={0} z1={9} top={on ? "stroke-primary" : undefined} />
                            <g transform={floorPlane(9)}>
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
                );
            })}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: CREATE_TIMES[2] + 0.35 })}>
                <Pill x={efua[0]} y={efua[1] - 46} text="Efua gets the lead" tone="live" />
            </motion.g>

            <Stand x={FORM.x + FORM.w / 2} y={FORM.y} half={70} depth={16} z={FORM.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...FORM}>
                    <g transform="translate(12 11)">
                        <IconLink size={18} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={36} y={25} className="text-[13px] font-semibold">
                        New website link
                    </Label>
                    <path d={`M0 38H${FORM.w}`} strokeDasharray="2 3" className="stroke-foreground/20" />

                    <Label x={12} y={55} className="fill-muted-foreground text-[10.5px]">
                        Opening message
                    </Label>
                    <rect x="12" y="61" width={FORM.w - 24} height="24" rx="8" className="stroke-foreground/30" />
                    {stage >= 1 && (
                        <motion.g {...pop}>
                            <Label x={22} y={77} className="text-[11.5px]">
                                Hi! I&apos;d like to book
                            </Label>
                        </motion.g>
                    )}

                    <Label x={12} y={101} className="fill-muted-foreground text-[10.5px]">
                        Tags
                    </Label>
                    <rect x="12" y="106" width={FORM.w - 24} height="24" rx="8" className="stroke-foreground/30" />
                    {stage >= 2 &&
                        FORM_TAGS.map(([tag, x, w], index) => (
                            <motion.g key={tag} {...reveal(play, { opacity: 0, x: 10 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: index * 0.15 })}>
                                <rect x={x + 4} y="110" width={w} height="16" rx="8" className="fill-muted stroke-none" />
                                <Label x={x + 4 + w / 2} y={121.5} anchor="middle" className="text-[10.5px]">
                                    {tag}
                                </Label>
                            </motion.g>
                        ))}

                    <Label x={12} y={146} className="fill-muted-foreground text-[10.5px]">
                        Lead goes to
                    </Label>
                    {picked && (
                        <motion.g {...pop}>
                            <Avatar cx={86} cy={142.5} r={7} initials="EK" dark />
                            <Label x={97} y={146} className="text-[11px] font-medium">
                                Efua
                            </Label>
                        </motion.g>
                    )}

                    {/* Create: outlined until pressed, then orange. */}
                    <rect x={FORM.w - 82} y="134" width="70" height="22" rx="7" className={cn("transition-colors duration-300", ready ? "fill-primary stroke-primary" : "fill-background stroke-foreground/40")} />
                    <Label x={FORM.w - 47} y={149} anchor="middle" className={cn("text-[10.5px] font-medium transition-colors duration-300", ready ? "fill-primary-foreground" : "fill-foreground")}>
                        {ready ? "Created ✓" : "Create"}
                    </Label>
                    {play && <TapRing cx={FORM.w - 47} cy={145} delay={CREATE_TIMES[3]} />}
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Add the snippet ---------- */

const CODE = { x: -236, y: 70, z: 10, w: 200, h: 118 };
const PAGES = ["Home", "Services", "Contact"];
const PAGE_W = 32; // half a page's width, along world x
const PAGE_D = 40; // half a page's depth, along world y
const PAGE_Z = 6;
const pageAt = (index: number): [number, number] => [-10 + index * 96, -84];
const COPIED_AT = 0.8;
const COPY_TIMES = [COPIED_AT] as const;
const landAt = (index: number) => 1.6 + index * 0.4;

/** A web page lying on the floor; once the snippet reaches it, its corner gets the button. */
function FlatPage({ index, play }: { index: number; play: boolean }) {
    const [cx, cy] = pageAt(index);
    const x0 = cx - PAGE_W,
        x1 = cx + PAGE_W,
        y0 = cy - PAGE_D,
        y1 = cy + PAGE_D;
    const at = landAt(index);
    const bx0 = x1 - 40,
        by0 = y1 - 20,
        bx1 = x1 - 8,
        by1 = y1 - 8;
    return (
        <g>
            <Slab x0={x0} y0={y0} x1={x1} y1={y1} r={8} z0={0} z1={PAGE_Z} />
            <g transform={floorPlane(PAGE_Z)}>
                {[8, 14, 20].map((dx) => (
                    <circle key={dx} cx={x0 + dx} cy={y0 + 8} r="1.8" className="stroke-foreground/35" />
                ))}
                <path d={`M${x0} ${y0 + 15}H${x1}`} className="stroke-foreground/20" />
                <text x={x0 + 8} y={y0 + 30} className="fill-foreground stroke-none text-[10px] font-semibold">
                    {PAGES[index]}
                </text>
                <rect x={x0 + 8} y={y0 + 38} width={PAGE_W * 2 - 26} height="3.5" rx="1.75" className="fill-foreground/15 stroke-none" />
                <rect x={x0 + 8} y={y0 + 46} width={PAGE_W * 2 - 36} height="3.5" rx="1.75" className="fill-foreground/15 stroke-none" />
                <rect x={x0 + 8} y={y0 + 56} width={PAGE_W * 2 - 16} height="14" rx="3" className="fill-foreground/[0.04] stroke-foreground/15" />
                <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} rx="6" strokeDasharray="2 2" className="stroke-foreground/30" />
            </g>
            {/* The button lands in the page's corner. */}
            <motion.g {...reveal(play, { opacity: 0, y: -18 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.2, visualDuration: 0.45, delay: at })}>
                <Slab x0={bx0} y0={by0} x1={bx1} y1={by1} r={6} z0={PAGE_Z} z1={PAGE_Z + 5} top="stroke-primary" />
                <g transform={floorPlane(PAGE_Z + 5)}>
                    <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} rx="6" className="fill-primary stroke-none" />
                    <g transform={`translate(${bx0 + 4} ${by0 + 2})`}>
                        <IconBrandWhatsapp size={8} stroke={1.5} className="text-primary-foreground" />
                    </g>
                </g>
            </motion.g>
        </g>
    );
}

function SnippetScene({ play }: { play: boolean }) {
    const stage = useStage(play, COPY_TIMES);
    const trunk = CODE.y;
    const last = pageAt(PAGES.length - 1);
    const [px, py] = iso(last[0], last[1] - PAGE_D, PAGE_Z);
    return (
        <Scene view={[CX - 285, CY - 222, 620, 352]} label="A one-line script tag is copied from Culio and pasted into a website, and the Chat with us button appears on the Home, Services and Contact pages.">
            {/* One trunk from the snippet, then a riser up to each page. */}
            <Wire
                points={[
                    [CODE.x + CODE.w / 2 + 50, trunk],
                    [pageAt(PAGES.length - 1)[0], trunk],
                ]}
                live
                play={play}
                delay={landAt(0) - 0.9}
                duration={1.2}
            />
            {PAGES.map((page, index) => {
                const [cx, cy] = pageAt(index);
                return (
                    <Wire
                        key={page}
                        points={[
                            [cx, trunk],
                            [cx, cy + PAGE_D],
                        ]}
                        live
                        play={play}
                        delay={landAt(index) - 0.45}
                        duration={0.45}
                    />
                );
            })}
            {PAGES.map((page, index) => (
                <FlatPage key={page} index={index} play={play} />
            ))}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: landAt(PAGES.length - 1) + 0.4 })}>
                <Pill x={px} y={py - 34} text="On every page" tone="live" />
            </motion.g>

            <Stand x={CODE.x + CODE.w / 2} y={CODE.y} half={50} z={CODE.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...CODE}>
                    <g transform="translate(12 11)">
                        <IconCode size={18} stroke={1.3} className="text-foreground opacity-60" />
                    </g>
                    <Label x={36} y={25} className="text-[12.5px] font-semibold">
                        Add to your site
                    </Label>
                    <rect x="12" y="38" width={CODE.w - 24} height="42" rx="8" className="fill-muted stroke-none" />
                    <Label x={22} y={55} className="font-mono text-[10.5px]">
                        &lt;script async
                    </Label>
                    <Label x={22} y={70} className="font-mono text-[10.5px]">
                        src=&quot;culio.co/widget.js&quot;&gt;
                    </Label>
                    <rect x="12" y="88" width="72" height="20" rx="6" className={cn("transition-colors duration-300", stage >= 1 ? "fill-primary stroke-primary" : "fill-background stroke-foreground/40")} />
                    <g transform="translate(20 92)">
                        <IconCopy size={12} stroke={1.4} className={cn("transition-colors duration-300", stage >= 1 ? "text-primary-foreground" : "text-foreground")} />
                    </g>
                    <Label x={36} y={102} className={cn("text-[10.5px] font-medium transition-colors duration-300", stage >= 1 ? "fill-primary-foreground" : "fill-foreground")}>
                        {stage >= 1 ? "Copied" : "Copy"}
                    </Label>
                    {play && <TapRing cx={48} cy={98} delay={COPIED_AT} />}
                    <Label x={96} y={102} className="fill-muted-foreground text-[10px]">
                        Code or site builder
                    </Label>
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Reply in the inbox ---------- */

const PHONE = { x: -230, y: 96, z: 10, w: 132, h: 200 };
const CHANNEL: [number, number] = [-30, 0];
const INBOX: [number, number] = [120, -100];
const INBOX_HALF = 40;
const THREAD = { w: 226, h: 150, z: 34 };
// Beats: Ama sends the ready message, it lands in the inbox, Efua replies, the reply reaches Ama's WhatsApp.
const REPLY_TIMES = [0.6, 1.7, 2.4, 3.5] as const;

function ReplyScene({ play }: { play: boolean }) {
    const stage = useStage(play, REPLY_TIMES);
    const pop = reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 });
    const [cx, cy] = CHANNEL;
    const [ix, iy] = INBOX;
    const route: [number, number][] = [
        [PHONE.x + PHONE.w / 2 + 44, PHONE.y],
        [cx, PHONE.y],
        [cx, cy + TILE],
    ];
    const onward: [number, number][] = [
        [cx + TILE, cy],
        [ix, cy],
        [ix, iy + INBOX_HALF],
    ];
    return (
        <Scene view={[CX - 280, CY - 230, 580, 326]} label="Ama's message from the website button arrives over WhatsApp in the shared inbox, tagged Website and assigned to Efua, and Efua's reply goes back to Ama's WhatsApp.">
            <Wire points={route} live play={play} delay={REPLY_TIMES[0] + 0.1} duration={0.6} />
            <Wire points={onward} live play={play} delay={REPLY_TIMES[0] + 0.6} duration={0.6} />
            {play && (
                <>
                    <Pulse points={onward.slice().reverse()} delay={REPLY_TIMES[2] + 0.2} duration={0.6} />
                    <Pulse points={route.slice().reverse()} delay={REPLY_TIMES[2] + 0.7} duration={0.6} />
                </>
            )}
            <Tile x={cx} y={cy} Icon={IconBrandWhatsapp} lit />

            {/* The visitor's own WhatsApp. */}
            <Stand x={PHONE.x + PHONE.w / 2} y={PHONE.y} half={44} z={PHONE.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...PHONE} r={22}>
                    <rect x={PHONE.w / 2 - 18} y="9" width="36" height="5" rx="2.5" className="fill-foreground/15 stroke-none" />
                    <Avatar cx={24} cy={36} r={11} initials="GS" />
                    <Label x={41} y={34} className="text-[11.5px] font-semibold">
                        Glow Studio
                    </Label>
                    <Label x={41} y={47} className="fill-muted-foreground text-[9.5px]">
                        WhatsApp
                    </Label>
                    <path d={`M0 58H${PHONE.w}`} className="stroke-border" />
                    {stage >= 1 && (
                        <motion.g {...pop}>
                            <ChatBubble x={PHONE.w - 14} y={70} text="I'd like to book" side="out" small />
                        </motion.g>
                    )}
                    {stage >= 4 && (
                        <motion.g {...pop}>
                            <ChatBubble x={14} y={104} text="Sure! Which day?" side="in" small />
                        </motion.g>
                    )}
                    <rect x="12" y={PHONE.h - 36} width={PHONE.w - 24} height="24" rx="12" className="stroke-foreground/30" />
                    <Label x={24} y={PHONE.h - 20} className="fill-muted-foreground text-[10px]">
                        Message
                    </Label>
                </Upright>
            </motion.g>

            {/* The same chat in Culio's shared inbox. */}
            <Hub x={ix} y={iy} half={INBOX_HALF} />
            {play && <LidFlash x={ix} y={iy} half={INBOX_HALF - 7} r={8} z={26} delay={REPLY_TIMES[1] - 0.15} />}
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.25 })}>
                <Upright x={ix - THREAD.w / 2} y={iy} z={THREAD.z} w={THREAD.w} h={THREAD.h}>
                    <Avatar cx={26} cy={25} r={13} initials="AB" />
                    <Label x={46} y={22} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={46} y={36} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp · via website
                    </Label>
                    <Avatar cx={THREAD.w - 24} cy={25} r={10} initials="EK" dark />
                    <path d={`M0 46H${THREAD.w}`} className="stroke-border" />
                    {stage >= 2 && (
                        <motion.g {...pop}>
                            <ChatBubble x={16} y={56} text="I'd like to book" side="in" />
                            <rect x={THREAD.w - 76} y="62" width="62" height="18" rx="9" className="stroke-foreground/35" />
                            <Label x={THREAD.w - 45} y={74.5} anchor="middle" className="text-[10px]">
                                Website
                            </Label>
                        </motion.g>
                    )}
                    {stage >= 3 && (
                        <motion.g {...pop}>
                            <ChatBubble x={THREAD.w - 18} y={100} text="Sure! Which day?" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const websiteWidgetHero = HeroScene;
export const websiteWidgetScenes = [CreateScene, SnippetScene, ReplyScene] as const;
