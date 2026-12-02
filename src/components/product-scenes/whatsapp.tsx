"use client";

import { CX, CY, floorPlane, frontPlane, iso, line, type Pt } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { FloorLayer, Float, Hub, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandMeta, IconBrandWhatsapp, IconClock, IconDeviceMobile, IconMessage, IconTemplate, IconUser } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The WhatsApp channel page's scenes, drawn with the home page's isometric hairline
 * kit: a wide hero of the channel as a whole, then one scene per How it works step.
 * Each takes `play`: true runs its story from the start, false shows the finished frame.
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

/** A round avatar with initials, for card headers. */
function Avatar({ cx, cy, r, initials }: { cx: number; cy: number; r: number; initials: string }) {
    return (
        <g className="stroke-none">
            <circle cx={cx} cy={cy} r={r} className="fill-muted" />
            <text x={cx} y={cy + r * 0.3} textAnchor="middle" className="fill-foreground font-semibold" fontSize={r * 0.78}>
                {initials}
            </text>
        </g>
    );
}

/** A tick box that fills orange and draws its check once `on`. */
function Check({ x, y, on, play }: { x: number; y: number; on: boolean; play: boolean }) {
    return (
        <g>
            <rect x={x} y={y} width="13" height="13" rx="3.5" className={cn("transition-colors duration-300", on ? "fill-primary stroke-primary" : "stroke-foreground/35")} />
            {on && (
                <motion.path
                    d={`M${x + 3.2} ${y + 6.4}l2.4 2.4 4.4-4.8`}
                    strokeWidth="1.6"
                    className="stroke-primary-foreground"
                    initial={play ? { pathLength: 0 } : false}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.25 }}
                />
            )}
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
function Trace({ points, lit, play }: { points: Pt[]; lit: boolean; play: boolean }) {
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

/** The business number: two stacked slabs with the WhatsApp mark on the lid, orange once `lit`. */
function NumberBlock({ x, y, half, lit }: { x: number; y: number; half: number; lit: boolean }) {
    const icon = half * 0.95;
    return (
        <>
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={0} z1={11} />
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={15} z1={26} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(26)}>
                <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                    <IconBrandWhatsapp size={icon} stroke={1.25} className={cn("transition-[color,opacity] duration-500", lit ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
        </>
    );
}

/* ---------- Hero: one number, the whole team ---------- */

const TEAM = ["Efua", "Kojo", "Esi"];
const REPLIER = 1;
const SEAT = 22;
const SEAT_Z = 9;
// Seats stand on a (t, t) line, so they stack up the left of the screen.
const seatAt = (index: number): Pt => [-250 + index * 62, 50 + index * 62];
const NUMBER: Pt = [-30, 40];
const NUMBER_HALF = 44;
const CUSTOMER: Pt = [175, 0];
const SMS: Pt = [-30, 205];
const CARD_W = 230;
const CARD_H = 172;
// Beats: Ama's message lands and opens the window, Kojo picks it up, his reply goes out, the notes settle.
const HERO_TIMES = [0.9, 1.5, 2.1, 2.6] as const;

function HeroScene({ play }: { play: boolean }) {
    const stage = useStage(play, HERO_TIMES);
    const arrived = stage >= 1;
    const picked = stage >= 2;
    const replied = stage >= 3;
    const [nx, ny] = NUMBER;
    const [cx, cy] = CUSTOMER;
    const lid = iso(nx, ny, 26);
    const sms = iso(SMS[0], SMS[1], 7);
    const customer = iso(cx, cy, 7);
    return (
        <Scene
            view={[CX - 410, CY - 203, 760, 390]}
            label="Three teammates share Glow Studio's one WhatsApp number. Ama's message opens the 24-hour window, and Kojo replies from the business number, with SMS ready as a fallback."
        >
            {/* Every seat runs to the one number; the teammate replying runs orange. */}
            {TEAM.map((name, index) => {
                const [x, y] = seatAt(index);
                const bus = nx - NUMBER_HALF - 18;
                return <Trace key={name} points={[[x + SEAT, y], [bus, y], [bus, ny], [nx - NUMBER_HALF, ny]]} lit={picked && index === REPLIER} play={play} />;
            })}
            <Trace points={[[nx + NUMBER_HALF, ny], [cx - TILE, ny], [cx - TILE, cy]]} lit={arrived} play={play} />
            <Trace points={[[nx, ny + NUMBER_HALF], [SMS[0], SMS[1] - TILE]]} lit={false} play={play} />

            {/* The SMS fallback, waiting in front. */}
            <Tile x={SMS[0]} y={SMS[1]} Icon={IconMessage} />
            <Pill x={sms[0] - 92} y={sms[1] + 6} text="SMS fallback" tone="muted" />

            {TEAM.map((name, index) => {
                const [x, y] = seatAt(index);
                const [lx, ly] = iso(x - SEAT, y + SEAT, 0);
                const on = picked && index === REPLIER;
                return (
                    <motion.g key={name} {...reveal(play, { opacity: 0, y: -20 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: 0.15 + index * 0.15 })}>
                        <motion.g initial={false} animate={{ y: on ? -5 : 0 }} transition={SETTLE}>
                            <Slab x0={x - SEAT} y0={y - SEAT} x1={x + SEAT} y1={y + SEAT} r={SEAT} z0={0} z1={SEAT_Z} top={on ? "stroke-primary" : undefined} />
                            <g transform={floorPlane(SEAT_Z)}>
                                <g transform={`translate(${x - 11} ${y - 11})`}>
                                    <IconUser size={22} stroke={1.3} className={cn("transition-[color,opacity] duration-300", on ? "text-primary" : "text-foreground opacity-55")} />
                                </g>
                            </g>
                        </motion.g>
                        <Float x={lx} y={ly}>
                            <text x={lx - 8} y={ly + 4} textAnchor="end" className={cn("stroke-none text-[12px] transition-colors duration-300", on ? "fill-primary font-semibold" : "fill-muted-foreground")}>
                                {name}
                            </text>
                        </Float>
                    </motion.g>
                );
            })}

            {/* The business number everyone replies from. */}
            <NumberBlock x={nx} y={ny} half={NUMBER_HALF} lit={arrived} />
            {play && picked && <LidFlash x={nx} y={ny} half={NUMBER_HALF} r={14} z={26} />}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.5 })}>
                <Pill x={lid[0]} y={lid[1] - 62} text="Glow Studio · one number" />
            </motion.g>

            {/* Ama's thread, standing over her chat. */}
            <Tile x={cx} y={cy} Icon={IconDeviceMobile} lit={arrived} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.3 })}>
                <Upright x={cx - CARD_W / 2 + 40} y={cy} z={44} w={CARD_W} h={CARD_H}>
                    <Avatar cx={24} cy={24} r={12} initials="AB" />
                    <Label x={44} y={21} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={44} y={35} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp
                    </Label>
                    {/* The 24-hour window chip: open once she writes. */}
                    <rect x="128" y="13" width="88" height="22" rx="11" className={cn("transition-colors duration-300", arrived ? "fill-primary/10 stroke-primary" : "fill-background stroke-foreground/30")} />
                    <g transform="translate(136 17)">
                        <IconClock size={14} stroke={1.3} className={cn("transition-[color,opacity] duration-300", arrived ? "text-primary" : "text-foreground opacity-55")} />
                    </g>
                    <Label x={155} y={28.5} className={cn("text-[10.5px] font-medium transition-colors duration-300", arrived ? "fill-primary" : "fill-muted-foreground")}>
                        {arrived ? "24h left" : "Closed"}
                    </Label>
                    <path d={`M0 46H${CARD_W}`} className="stroke-border" />

                    {arrived && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <ChatBubble x={16} y={58} text="Is Saturday free?" side="in" />
                        </motion.g>
                    )}
                    {replied && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <Label x={CARD_W - 16} y={110} anchor="end" className="fill-muted-foreground text-[10px]">
                                Kojo · from Glow Studio
                            </Label>
                            <ChatBubble x={CARD_W - 18} y={118} text="Yes! 10:00 or 14:00?" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: HERO_TIMES[3] })}>
                <Pill x={customer[0] + 30} y={customer[1] + 56} text="After 24h, send a template" tone="muted" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 1. Connect your number ---------- */

const META: Pt = [-120, 120];
const LINKED: Pt = [120, -120];
const SIGNUP_ROWS: [string, string][] = [
    ["Business", "Verified"],
    ["Number", "+233 24 555 0142"],
    ["Name", "Glow Studio"],
];
// Beats: each row is checked, the button is pressed, the number lights up.
const CONNECT_TIMES = [0.8, 1.15, 1.5, 2.0, 2.4] as const;
const SIGNUP_W = 220;

function ConnectScene({ play }: { play: boolean }) {
    const stage = useStage(play, CONNECT_TIMES);
    const checked = Math.min(stage, SIGNUP_ROWS.length);
    const pressed = stage >= 4;
    const live = stage >= 5;
    const [mx, my] = META;
    const [lx, ly] = LINKED;
    const meta = iso(mx, my, 7);
    const linked = iso(lx, ly, 7);
    return (
        <Scene view={[CX - 285, CY - 268, 570, 314]} label="Glow Studio's verified Meta Business account goes through Meta's signup in Culio, and its business number is connected.">
            <Trace points={[[mx + 20, my - 20], [-30, 30]]} lit={checked >= 1} play={play} />
            <Trace points={[[30, -30], [lx - 20, ly + 20]]} lit={live} play={play} />

            {/* The verified Meta Business account, on the left. */}
            <motion.g {...reveal(play, { opacity: 0, y: 8 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Tile x={mx} y={my} Icon={IconBrandMeta} />
                <Pill x={meta[0]} y={meta[1] - 44} text="Meta Business ✓" />
            </motion.g>

            {/* Culio, with Meta's signup standing over it. */}
            <Hub half={40} />
            {play && live && <LidFlash x={0} y={0} half={33} r={8} z={26} />}
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.25 })}>
                <Upright x={-SIGNUP_W / 2} y={0} z={64} w={SIGNUP_W} h={140}>
                    <g transform="translate(13 9)">
                        <IconBrandMeta size={15} stroke={1.3} className="text-foreground opacity-70" />
                    </g>
                    <Label x={34} y={21} className="text-[12.5px] font-semibold">
                        Meta signup
                    </Label>
                    <Label x={SIGNUP_W - 14} y={21} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        In Culio
                    </Label>
                    <path d={`M0 31H${SIGNUP_W}`} className="stroke-border" />
                    {SIGNUP_ROWS.map(([key, value], index) => {
                        const y = 52 + index * 20;
                        return (
                            <g key={key}>
                                <Label x={14} y={y} className="fill-muted-foreground text-[11px]">
                                    {key}
                                </Label>
                                <Label x={74} y={y} className="text-[12px] font-medium">
                                    {value}
                                </Label>
                                <Check x={SIGNUP_W - 28} y={y - 10} on={index < checked} play={play} />
                            </g>
                        );
                    })}
                    <motion.rect
                        x="14"
                        y="108"
                        width={SIGNUP_W - 28}
                        height="22"
                        rx="7"
                        className={cn("transition-colors duration-300", pressed ? "fill-primary stroke-primary" : "stroke-foreground/35")}
                        initial={false}
                        animate={pressed && play ? { scale: [1, 0.95, 1] } : { scale: 1 }}
                        transition={{ duration: 0.3 }}
                    />
                    <Label x={SIGNUP_W / 2} y={123} anchor="middle" className={cn("text-[11.5px] font-medium transition-colors duration-300", pressed ? "fill-primary-foreground" : "fill-muted-foreground")}>
                        {live ? "Number connected ✓" : "Connect number"}
                    </Label>
                </Upright>
            </motion.g>

            {/* The business number, live once connected. */}
            <motion.g {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: CONNECT_TIMES[4] })}>
                <Tile x={lx} y={ly} Icon={IconBrandWhatsapp} />
                <TileGlow x={lx} y={ly} play={play} delay={CONNECT_TIMES[4]} />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: CONNECT_TIMES[4] + 0.1 })}>
                <Pill x={linked[0]} y={linked[1] - 44} text="Your number · live" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Get templates approved ---------- */

const DRAFT: Pt = [-120, 100];
const REVIEW: Pt = [-20, -80];
const SLOT_HALF = 20;
const SLOTS = [66, 112, 158]; // along world x at the review's depth; the first, nearest one is empty
const SHELF = { x0: SLOTS[0] - 30, x1: SLOTS[2] + 30, y0: REVIEW[1] - 30, y1: REVIEW[1] + 30 };
// Beats: the template is submitted, Meta reviews it, it's approved, it lands on the shelf.
const REVIEW_TIMES = [0.9, 1.4, 2.3, 2.7] as const;
const TEMPLATE_W = 190;
const TEMPLATE_H = 138;

function ApprovalScene({ play }: { play: boolean }) {
    const stage = useStage(play, REVIEW_TIMES);
    const submitted = stage >= 1;
    const reviewing = stage >= 2;
    const approved = stage >= 3;
    const shelved = stage >= 4;
    const [dx, dy] = DRAFT;
    const [rx, ry] = REVIEW;
    const review = iso(rx, ry, 7);
    const shelfTop = iso(SLOTS[2], REVIEW[1], 16);
    const status = approved ? "Approved ✓" : reviewing ? "In review" : submitted ? "Submitted" : "Draft";
    return (
        <Scene view={[CX - 275, CY - 242, 550, 318]} label="A Weekend offer template with a Book now button is submitted for Meta's review, approved, then joins Glow Studio's approved templates.">
            <Trace points={[[dx + TILE, dy], [rx, dy], [rx, ry + TILE]]} lit={submitted} play={play} />
            <Trace points={[[rx + TILE, ry], [SHELF.x0, ry]]} lit={approved} play={play} />

            {/* Approved templates on a shelf: two already there, one slot waiting. */}
            <Slab x0={SHELF.x0} y0={SHELF.y0} x1={SHELF.x1} y1={SHELF.y1} r={14} z0={0} z1={8} />
            <g transform={floorPlane(8)}>
                <rect x={SLOTS[0] - SLOT_HALF} y={ry - SLOT_HALF} width={SLOT_HALF * 2} height={SLOT_HALF * 2} rx="8" strokeDasharray="3 3" className="stroke-foreground/30" />
            </g>
            {SLOTS.slice(1).map((x) => (
                <Slab key={x} x0={x - SLOT_HALF} y0={ry - SLOT_HALF} x1={x + SLOT_HALF} y1={ry + SLOT_HALF} r={8} z0={8} z1={16} />
            ))}
            {shelved && (
                <motion.g {...reveal(play, { opacity: 0, y: -40 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5 })}>
                    <Slab x0={SLOTS[0] - SLOT_HALF} y0={ry - SLOT_HALF} x1={SLOTS[0] + SLOT_HALF} y1={ry + SLOT_HALF} r={8} z0={8} z1={16} top="stroke-primary fill-primary/15" />
                </motion.g>
            )}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.4 })}>
                <Pill x={shelfTop[0] - 10} y={shelfTop[1] - 64} text="Marketing and utility" tone="muted" />
            </motion.g>

            {/* Meta's review: it pulses while the template waits. */}
            <Tile x={rx} y={ry} Icon={IconBrandMeta} lit={reviewing && !approved} />
            {play && reviewing && !approved && (
                <g transform={floorPlane(7)}>
                    <motion.rect
                        x={rx - TILE}
                        y={ry - TILE}
                        width={TILE * 2}
                        height={TILE * 2}
                        rx="10"
                        className="stroke-primary"
                        initial={{ opacity: 0, scale: 1 }}
                        animate={{ opacity: [0, 1, 0], scale: [1, 1, 1.3] }}
                        transition={{ duration: 0.9, ease: "easeOut", repeat: Infinity }}
                    />
                </g>
            )}
            <Pill x={review[0]} y={review[1] - 44} text={approved ? "Approved ✓" : "Meta review"} tone={approved ? "live" : "plain"} />

            {/* The draft template, standing over its tile. */}
            <Tile x={dx} y={dy} Icon={IconTemplate} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.15 })}>
                <Upright x={dx - TEMPLATE_W / 2 + 10} y={dy} z={40} w={TEMPLATE_W} h={TEMPLATE_H}>
                    <Label x={14} y={24} className="text-[13px] font-semibold">
                        Weekend offer
                    </Label>
                    <rect x="110" y="11" width="66" height="18" rx="9" className="stroke-foreground/25" />
                    <Label x={143} y={24} anchor="middle" className="fill-muted-foreground text-[10px]">
                        Marketing
                    </Label>
                    <path d={`M0 36H${TEMPLATE_W}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    <Label x={14} y={56} className="text-[13px]">
                        Glow Studio: 20% off
                    </Label>
                    <Label x={14} y={74} className="text-[13px]">
                        braids this Saturday.
                    </Label>
                    {/* A quick reply button, as the customer will see it. */}
                    <rect x="14" y="84" width={TEMPLATE_W - 28} height="22" rx="7" className="stroke-foreground/35" />
                    <Label x={TEMPLATE_W / 2} y={99} anchor="middle" className="text-[11.5px] font-medium">
                        Book now
                    </Label>
                    <path d={`M0 116H${TEMPLATE_W}`} className="stroke-border" />
                    <Label x={14} y={130} className="fill-muted-foreground text-[10.5px]">
                        Quick reply
                    </Label>
                    <Label x={TEMPLATE_W - 14} y={130} anchor="end" className={cn("text-[10.5px] font-medium transition-colors duration-300", approved ? "fill-primary" : "fill-muted-foreground")}>
                        {status}
                    </Label>
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Start messaging ---------- */

const CHAT: Pt = [-80, 110];
const DIAL: Pt = [60, -120];
const DIAL_R = 50;
const DIAL_Z = 10;
const USES = ["Inbox replies", "Campaigns", "Automations"];
// Beats: Ama writes, the window opens, Efua replies, the notes settle.
const MESSAGING_TIMES = [0.6, 1.0, 2.0, 2.5] as const;
const THREAD_W = 214;

/** The 24-hour window as a dial lying on a round slab: 24 ticks and an orange arc for the time left. */
function WindowDial({ open, play }: { open: boolean; play: boolean }) {
    const [x, y] = DIAL;
    const r = DIAL_R - 18;
    const arc = `M${x} ${y - r}A${r} ${r} 0 1 1 ${x - 0.01} ${y - r}`;
    return (
        <>
            <Slab x0={x - DIAL_R} y0={y - DIAL_R} x1={x + DIAL_R} y1={y + DIAL_R} r={DIAL_R} z0={0} z1={DIAL_Z} top={open ? "stroke-primary" : undefined} />
            <g transform={floorPlane(DIAL_Z)}>
                {Array.from({ length: 24 }, (_, i) => {
                    const a = (i / 24) * Math.PI * 2;
                    const r0 = DIAL_R - 8,
                        r1 = DIAL_R - (i % 6 === 0 ? 14 : 11);
                    return <path key={i} d={`M${x + r0 * Math.sin(a)} ${y - r0 * Math.cos(a)}L${x + r1 * Math.sin(a)} ${y - r1 * Math.cos(a)}`} className="stroke-foreground/30" />;
                })}
                <path d={arc} strokeWidth="3" className="stroke-foreground/10" />
                <motion.path
                    d={arc}
                    strokeWidth="3"
                    className="stroke-primary"
                    initial={play ? { pathLength: 0 } : false}
                    animate={{ pathLength: open ? 0.98 : 0 }}
                    transition={{ duration: 0.9, ease: [0.45, 0, 0.25, 1] }}
                />
                <g transform={`translate(${x - 14} ${y - 14})`}>
                    <IconClock size={28} stroke={1.3} className={cn("transition-[color,opacity] duration-500", open ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
        </>
    );
}

function MessagingScene({ play }: { play: boolean }) {
    const stage = useStage(play, MESSAGING_TIMES);
    const asked = stage >= 1;
    const open = stage >= 2;
    const replied = stage >= 3;
    const [tx, ty] = CHAT;
    const [dx, dy] = DIAL;
    const dialTop = iso(dx - DIAL_R * 0.7, dy - DIAL_R * 0.7, DIAL_Z);
    const dialFront = iso(dx + DIAL_R * 0.7, dy + DIAL_R * 0.7, 0);
    return (
        <Scene view={[CX - 270, CY - 236, 540, 304]} label="Ama writes on WhatsApp, which opens a 24-hour window, and Efua replies freely from the inbox. Campaigns and automations go out from the same number.">
            <Trace points={[[tx + 20, ty - 20], [dx - 36, dy + 36]]} lit={open} play={play} />

            {/* The 24-hour window. */}
            <WindowDial open={open} play={play} />
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: MESSAGING_TIMES[1] })}>
                <Pill x={dialTop[0] - 24} y={dialTop[1] - 24} text="Reply freely · 24h" tone="live" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: MESSAGING_TIMES[3] })}>
                <Pill x={dialFront[0] + 10} y={dialFront[1] + 22} text="After that, a template" tone="muted" />
            </motion.g>

            {/* What goes out from the number. */}
            {USES.map((use, index) => (
                <motion.g key={use} {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.2 + index * 0.1 })}>
                    <Pill x={CX + 200} y={CY - 216 + index * 34} text={index === 0 ? `${use} ✓` : use} tone={index === 0 ? "live" : "plain"} />
                </motion.g>
            ))}

            {/* Ama's thread in the inbox. */}
            <Tile x={tx} y={ty} Icon={IconBrandWhatsapp} lit={asked} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright x={tx - THREAD_W / 2 + 20} y={ty} z={42} w={THREAD_W} h={146}>
                    <Avatar cx={24} cy={24} r={12} initials="AB" />
                    <Label x={44} y={21} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={44} y={35} className={cn("text-[10.5px]", open ? "fill-primary" : "fill-muted-foreground")}>
                        {open ? "Window open · 24h" : "WhatsApp"}
                    </Label>
                    <path d={`M0 46H${THREAD_W}`} className="stroke-border" />
                    {asked && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <ChatBubble x={16} y={56} text="Can I move to 14:00?" side="in" />
                        </motion.g>
                    )}
                    {replied && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <Label x={THREAD_W - 16} y={102} anchor="end" className="fill-muted-foreground text-[10px]">
                                Efua
                            </Label>
                            <ChatBubble x={THREAD_W - 18} y={108} text="Done, see you Sat!" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const whatsappHero = HeroScene;
export const whatsappScenes = [ConnectScene, ApprovalScene, MessagingScene] as const;
