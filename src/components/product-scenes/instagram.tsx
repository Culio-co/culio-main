"use client";

import { CX, CY, floorPlane, frontPlane, iso } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandInstagram, IconBrandWhatsapp, IconCopy, IconLink } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The Instagram links page's scenes, drawn with the home page's isometric hairline kit.
 * Culio never reads Instagram DMs: it gives the business a tracked short link for its bio,
 * stories and highlights, and a tap opens a WhatsApp chat with a message ready to send.
 * Each takes `play`: true runs its story from the start, false shows the finished frame.
 */

/* ---------- Shared pieces ---------- */

const SHORT_LINK = "culio.co/l/glow";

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

/** A round avatar with initials; `ring` adds the dashed ring of a profile with a story up. */
function Avatar({ cx, cy, r, initials, dark, ring }: { cx: number; cy: number; r: number; initials: string; dark?: boolean; ring?: boolean }) {
    return (
        <g>
            {ring && <circle cx={cx} cy={cy} r={r + 3.5} strokeDasharray="3 2" className="stroke-foreground/45" />}
            <g className="stroke-none">
                <circle cx={cx} cy={cy} r={r} className={dark ? "fill-foreground" : "fill-muted"} />
                <text x={cx} y={cy + r * 0.3} textAnchor="middle" className={cn("font-semibold", dark ? "fill-background" : "fill-foreground")} fontSize={r * 0.78}>
                    {initials}
                </text>
            </g>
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

/** The link in a profile's bio: a chain and the short link, orange once it's live. */
function BioLink({ x, y, on }: { x: number; y: number; on: boolean }) {
    return (
        <g>
            <g transform={`translate(${x} ${y - 9})`}>
                <IconLink size={11} stroke={1.5} className={cn("transition-colors duration-300", on ? "text-primary" : "text-foreground opacity-40")} />
            </g>
            <text x={x + 15} y={y} className={cn("stroke-none text-[10.5px] font-medium transition-colors duration-300", on ? "fill-primary" : "fill-muted-foreground")}>
                {SHORT_LINK}
            </text>
        </g>
    );
}

/* ---------- Hero: from the bio link to a counted WhatsApp lead ---------- */

const PROFILE = { x: -186, y: 211, z: 10, w: 150, h: 236 };
const WA: [number, number] = [20, 90];
const CHAT = { w: 196, h: 112, z: 40 };
const BASE = { x0: 146, y0: -168, x1: 238, y1: -76 };
const BAR = 15; // half a column's footprint
const COLUMNS = [
    { label: "312 taps", at: [172, -102] as [number, number], height: 116 },
    { label: "48 leads", at: [212, -142] as [number, number], height: 46 },
];
// Beats: the bio link is tapped, WhatsApp opens with the message ready, it's sent, the tap is counted, the lead is counted.
const HERO_TIMES = [0.6, 1.3, 2.1, 2.8, 3.3] as const;

/** An Instagram profile on a phone: avatar, name, bio, the short link, highlights and a few posts. */
function ProfilePhone({ on, tapAt, play }: { on: boolean; tapAt?: number; play: boolean }) {
    const { w } = PROFILE;
    return (
        <Upright {...PROFILE} r={22}>
            <rect x={w / 2 - 18} y="9" width="36" height="5" rx="2.5" className="fill-foreground/15 stroke-none" />
            <Label x={w / 2} y={34} anchor="middle" className="text-[11.5px] font-semibold">
                @glowstudio
            </Label>
            <Avatar cx={32} cy={66} r={17} initials="GS" ring />
            {[
                ["212", "posts"],
                ["4.1k", "followers"],
            ].map(([n, label], index) => (
                <g key={label}>
                    <Label x={82 + index * 44} y={64} anchor="middle" className="text-[11px] font-semibold">
                        {n}
                    </Label>
                    <Label x={82 + index * 44} y={76} anchor="middle" className="fill-muted-foreground text-[8.5px]">
                        {label}
                    </Label>
                </g>
            ))}
            <Label x={14} y={106} className="text-[11px] font-semibold">
                Glow Studio
            </Label>
            <Label x={14} y={120} className="fill-muted-foreground text-[10px]">
                Braids · Nails · Lashes
            </Label>
            <BioLink x={14} y={136} on={on} />
            {play && tapAt !== undefined && <TapRing cx={62} cy={132} delay={tapAt} />}
            {["Prices", "Hair", "Book"].map((name, index) => (
                <g key={name}>
                    <circle cx={28 + index * 38} cy="160" r="11" className="stroke-foreground/40" />
                    <Label x={28 + index * 38} y={182} anchor="middle" className="fill-muted-foreground text-[8.5px]">
                        {name}
                    </Label>
                </g>
            ))}
            {[0, 1, 2].map((col) => (
                <rect key={col} x={8 + col * 45.5} y="192" width="43" height="34" rx="3" className="fill-foreground/[0.05] stroke-none" />
            ))}
        </Upright>
    );
}

function HeroScene({ play }: { play: boolean }) {
    const stage = useStage(play, HERO_TIMES);
    const [wx, wy] = WA;
    const pop = (delay: number) => reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay });
    const toWa: [number, number][] = [
        [PROFILE.x + PROFILE.w / 2 + 52, PROFILE.y],
        [PROFILE.x + PROFILE.w / 2 + 52, wy],
        [wx - TILE, wy],
    ];
    const toCount: [number, number][] = [
        [wx + TILE, wy],
        [100, wy],
        [100, (BASE.y0 + BASE.y1) / 2],
        [BASE.x0, (BASE.y0 + BASE.y1) / 2],
    ];
    const sent = stage >= 3;
    return (
        <Scene view={[CX - 360, CY - 226, 710, 352]} label="A follower taps the short link in Glow Studio's Instagram bio, WhatsApp opens with a message ready to send, and Culio counts the tap and the new lead from Instagram.">
            <Wire points={toWa} live play={play} delay={HERO_TIMES[0] + 0.1} duration={0.7} />
            <Wire points={toCount} live play={play} delay={HERO_TIMES[2] + 0.1} duration={0.8} />

            {/* The Instagram profile, with the short link in its bio. */}
            <Stand x={PROFILE.x + PROFILE.w / 2} y={PROFILE.y} half={52} z={PROFILE.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <ProfilePhone on={stage >= 1} tapAt={HERO_TIMES[0]} play={play} />
            </motion.g>

            {/* WhatsApp opens on the follower's phone with the message written; they send it. */}
            <Tile x={wx} y={wy} Icon={IconBrandWhatsapp} lit={stage >= 2} />
            <TileGlow x={wx} y={wy} play={play} delay={HERO_TIMES[1]} />
            <motion.g {...pop(HERO_TIMES[1])}>
                <Upright x={wx - CHAT.w / 2} y={wy} z={CHAT.z} w={CHAT.w} h={CHAT.h}>
                    <Avatar cx={24} cy={22} r={11} initials="GS" />
                    <Label x={42} y={20} className="text-[11.5px] font-semibold">
                        Glow Studio
                    </Label>
                    <Label x={42} y={33} className="fill-muted-foreground text-[9.5px]">
                        WhatsApp
                    </Label>
                    <path d={`M0 42H${CHAT.w}`} className="stroke-border" />
                    {sent && (
                        <motion.g {...reveal(play, { opacity: 0, y: 8 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <ChatBubble x={CHAT.w - 14} y={50} text="Hi! Saw your Instagram" side="out" small />
                        </motion.g>
                    )}
                    {/* The message box: filled in by the link until it's sent. */}
                    <rect x="10" y={CHAT.h - 32} width={CHAT.w - 48} height="22" rx="11" className="stroke-foreground/35" />
                    <Label x={20} y={CHAT.h - 17} className={cn("text-[10.5px]", sent ? "fill-muted-foreground" : "fill-foreground")}>
                        {sent ? "Message" : "Hi! Saw your Instagram"}
                    </Label>
                    <circle cx={CHAT.w - 21} cy={CHAT.h - 21} r="11" className={cn("stroke-none transition-colors duration-300", sent ? "fill-foreground/15" : "fill-primary")} />
                    <path d={`M${CHAT.w - 25} ${CHAT.h - 21}h8m-3.5 -3.5l3.5 3.5l-3.5 3.5`} strokeWidth="1.5" className="stroke-background" />
                    {play && <TapRing cx={CHAT.w - 21} cy={CHAT.h - 21} delay={HERO_TIMES[2] - 0.1} />}
                </Upright>
            </motion.g>

            {/* Culio's count: taps on the link, and the leads they turned into, tagged Instagram. */}
            <Slab {...BASE} r={12} z0={0} z1={6} />
            {COLUMNS.map(({ label, at: [x, y], height }, index) => {
                const lit = index === COLUMNS.length - 1;
                const tip = iso(x, y, 6 + height);
                return (
                    <g key={label}>
                        <motion.g {...reveal(play, { opacity: 0, y: 24 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: HERO_TIMES[3 + index] })}>
                            <Slab x0={x - BAR} y0={y - BAR} x1={x + BAR} y1={y + BAR} r={5} z0={6} z1={6 + height} top={lit ? "stroke-primary fill-primary/15" : undefined} />
                        </motion.g>
                        <motion.g {...pop(HERO_TIMES[3 + index] + 0.2)}>
                            <Pill x={tip[0]} y={tip[1] - 34} text={label} tone={lit ? "live" : "plain"} />
                        </motion.g>
                    </g>
                );
            })}
            <motion.g {...pop(HERO_TIMES[4] + 0.4)}>
                <Pill x={iso(BASE.x1, BASE.y1, 0)[0] - 10} y={iso(BASE.x1, BASE.y1, 0)[1] + 28} text="Tag · Instagram" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 1. Create an Instagram link ---------- */

// The link lies on the floor as a wide slab; the opening message stands on its back edge.
const LINK = { x0: -170, y0: -30, x1: 70, y1: 56, z: 12 };
const MESSAGE = { x: -143, y: -20, z: LINK.z, w: 214, h: 78 };
const TAGS: { name: string; x0: number; x1: number }[] = [
    { name: "Instagram", x0: -150, x1: -92 },
    { name: "New lead", x0: -84, x1: -32 },
];
const TAG_Y0 = 26,
    TAG_Y1 = 42;
// Beats: the message is written, the tags drop on, the link is made.
const LINK_TIMES = [0.5, 1.2, 1.5, 2.3] as const;

function LinkScene({ play }: { play: boolean }) {
    const stage = useStage(play, LINK_TIMES);
    const ready = stage >= 4;
    const pill = iso(LINK.x1, LINK.y0, LINK.z);
    return (
        <Scene view={[CX - 262, CY - 196, 540, 304]} label="An Instagram link being made in Culio: an opening message, the Instagram and New lead tags, then the short link is ready to copy.">
            {/* The link itself. */}
            <Slab x0={LINK.x0} y0={LINK.y0} x1={LINK.x1} y1={LINK.y1} r={14} z0={0} z1={LINK.z} top={ready ? "stroke-primary" : undefined} />
            <g transform={floorPlane(LINK.z)}>
                <g transform={`translate(${LINK.x0 + 18} -2)`}>
                    <IconLink size={14} stroke={1.3} className={cn("transition-[color,opacity] duration-300", ready ? "text-primary" : "text-foreground opacity-55")} />
                </g>
                {ready ? (
                    <motion.text
                        x={LINK.x0 + 38}
                        y={10}
                        className="fill-primary stroke-none text-[12.5px] font-semibold"
                        {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3 })}
                    >
                        {SHORT_LINK}
                    </motion.text>
                ) : (
                    <rect x={LINK.x0 + 38} y={2} width="96" height="7" rx="3.5" className="fill-foreground/10 stroke-none" />
                )}
                {/* Copy, once there's something to copy. */}
                <rect x={LINK.x1 - 58} y={-4} width="44" height="18" rx="6" className={cn("transition-colors duration-300", ready ? "stroke-foreground/50" : "stroke-foreground/15")} />
                <g transform={`translate(${LINK.x1 - 53} -0.5)`}>
                    <IconCopy size={11} stroke={1.4} className={cn("text-foreground transition-opacity duration-300", ready ? "opacity-70" : "opacity-25")} />
                </g>
                <text x={LINK.x1 - 39} y={8.5} className={cn("stroke-none text-[9.5px] transition-colors duration-300", ready ? "fill-foreground" : "fill-muted-foreground")}>
                    Copy
                </text>
                {TAGS.map(({ name, x0, x1 }) => (
                    <rect key={name} x={x0} y={TAG_Y0} width={x1 - x0} height={TAG_Y1 - TAG_Y0} rx="8" strokeDasharray="2 3" className="stroke-foreground/25" />
                ))}
            </g>

            {/* Tags drop into their places on the link. */}
            {TAGS.map(({ name, x0, x1 }, index) => (
                <motion.g key={name} {...reveal(play, { opacity: 0, y: -40 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.2, visualDuration: 0.5, delay: LINK_TIMES[1 + index] })}>
                    <Slab x0={x0} y0={TAG_Y0} x1={x1} y1={TAG_Y1} r={8} z0={LINK.z} z1={LINK.z + 5} />
                    <g transform={floorPlane(LINK.z + 5)}>
                        <text x={(x0 + x1) / 2} y={TAG_Y1 - 4.5} textAnchor="middle" className="fill-foreground stroke-none text-[9px] font-medium">
                            {name}
                        </text>
                    </g>
                </motion.g>
            ))}

            {/* The opening message, standing on the link's back edge. */}
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright {...MESSAGE}>
                    <Label x={14} y={22} className="fill-muted-foreground text-[10.5px]">
                        Opening message
                    </Label>
                    {stage >= 1 && (
                        <motion.g {...reveal(play, { opacity: 0, x: -8 }, { opacity: 1, x: 0 }, { ...SETTLE })}>
                            <ChatBubble x={MESSAGE.w - 16} y={34} text="Hi! Saw your Instagram" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: LINK_TIMES[3] + 0.3 })}>
                <path d={`M${pill[0] + 4} ${pill[1] - 4}V${pill[1] - 34}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={pill[0] + 52} y={pill[1] - 48} text="Instagram link ✓" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Add it to your bio, stories and highlights ---------- */

const SOURCE: [number, number] = [-150, 80];
const SPOTS = [
    { name: "Bio", at: [-84, -24] as [number, number], w: 150, h: 92 },
    { name: "Story", at: [-8, -100] as [number, number], w: 84, h: 148 },
    { name: "Highlight", at: [68, -176] as [number, number], w: 140, h: 86 },
];
const SPOT_Z = 9;
const placeAt = (index: number) => 0.9 + index * 0.6;

function PlacementCard({ index, on }: { index: number; on: boolean }) {
    const { name, at, w, h } = SPOTS[index];
    const [x, y] = at;
    const card = { x: x - w / 2, y, z: SPOT_Z, w, h };
    return (
        <Upright {...card} className={on ? "stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" : undefined}>
            {name === "Bio" && (
                <>
                    <Avatar cx={24} cy={26} r={12} initials="GS" />
                    <Label x={44} y={24} className="text-[11.5px] font-semibold">
                        @glowstudio
                    </Label>
                    <Label x={44} y={37} className="fill-muted-foreground text-[9.5px]">
                        Braids · Nails · Lashes
                    </Label>
                    <path d={`M12 52H${w - 12}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    <BioLink x={14} y={72} on={on} />
                </>
            )}
            {name === "Story" && (
                <>
                    <rect x="8" y="8" width={w - 16} height="3" rx="1.5" className="fill-foreground/15 stroke-none" />
                    <Avatar cx={18} cy={24} r={7} initials="GS" />
                    <rect x="16" y="46" width={w - 32} height="5" rx="2.5" className="fill-foreground/15 stroke-none" />
                    <rect x="24" y="56" width={w - 48} height="5" rx="2.5" className="fill-foreground/15 stroke-none" />
                    {/* The link sticker. */}
                    <rect x="10" y={h - 44} width={w - 20} height="24" rx="8" className={cn("transition-colors duration-300", on ? "fill-primary stroke-primary" : "fill-background stroke-foreground/30")} strokeDasharray={on ? undefined : "2 3"} />
                    <g transform={`translate(17 ${h - 38})`}>
                        <IconLink size={12} stroke={1.5} className={cn("transition-[color,opacity] duration-300", on ? "text-primary-foreground" : "text-foreground opacity-35")} />
                    </g>
                    <Label x={33} y={h - 28} className={cn("text-[10.5px] font-medium transition-colors duration-300", on ? "fill-primary-foreground" : "fill-muted-foreground")}>
                        Book
                    </Label>
                </>
            )}
            {name === "Highlight" && (
                <>
                    {["Prices", "Book", "Hair"].map((label, i) => {
                        const lit = on && i === 1;
                        return (
                            <g key={label}>
                                <circle cx={28 + i * 42} cy="34" r="15" className={cn("transition-colors duration-300", lit ? "stroke-primary" : "stroke-foreground/40")} strokeWidth={lit ? 1.5 : 1} />
                                {i === 1 && (
                                    <g transform={`translate(${28 + i * 42 - 7} 27)`}>
                                        <IconLink size={14} stroke={1.4} className={cn("transition-[color,opacity] duration-300", lit ? "text-primary" : "text-foreground opacity-35")} />
                                    </g>
                                )}
                                <Label x={28 + i * 42} y={66} anchor="middle" className={cn("text-[9.5px]", lit ? "fill-primary font-medium" : "fill-muted-foreground")}>
                                    {label}
                                </Label>
                            </g>
                        );
                    })}
                </>
            )}
        </Upright>
    );
}

function PlaceScene({ play }: { play: boolean }) {
    const stage = useStage(play, [placeAt(0), placeAt(1), placeAt(2)]);
    const [sx, sy] = SOURCE;
    const [px, py] = iso(sx, sy, 7);
    return (
        <Scene view={[CX - 262, CY - 250, 560, 315]} label="One tracked Culio link placed in Glow Studio's Instagram bio, a story's link sticker and a highlight.">
            {/* One link, wired to every place it's used: a trunk from the link, then a riser to each. */}
            <Wire
                points={[
                    [sx + TILE, sy],
                    [SPOTS[SPOTS.length - 1].at[0], sy],
                ]}
                live
                play={play}
                delay={placeAt(0) - 0.8}
                duration={1.6}
            />
            {SPOTS.map(({ name, at: [x, y] }, index) => (
                <Wire
                    key={name}
                    points={[
                        [x, sy],
                        [x, y + 12],
                    ]}
                    live
                    play={play}
                    delay={placeAt(index) - 0.45}
                    duration={0.45}
                />
            ))}
            <Tile x={sx} y={sy} Icon={IconLink} lit />
            <Pill x={px} y={py + 44} text={SHORT_LINK} />

            {SPOTS.map(({ name, at: [x, y], w }, index) => {
                const on = stage > index;
                const [lx, ly] = iso(x, y, 0);
                return (
                    <g key={name}>
                        <Stand x={x} y={y} half={Math.min(40, w / 2 - 8)} z={SPOT_Z} />
                        <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.12 })}>
                            <PlacementCard index={index} on={on} />
                        </motion.g>
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: placeAt(index) + 0.1 })}>
                            <Pill x={lx + 4} y={ly + 40} text={`${name} ✓`} tone="live" />
                        </motion.g>
                    </g>
                );
            })}
        </Scene>
    );
}

/* ---------- 3. Follow up ---------- */

const TRAY = { x0: -200, y0: -60, x1: -56, y1: 96 };
const ROWS = [
    { source: "Bio", name: "Kofi M." },
    { source: "Story", name: "Esi A." },
    { source: "Bio", name: "Ama B." },
];
const ROW_HALF = 17;
const rowY = (index: number) => TRAY.y0 + 30 + index * 46;
const THREAD = { x: -10, y: -40, z: 10, w: 226, h: 172 };
const rowAt = (index: number) => 0.3 + index * 0.45;
// Beats: Ama's chat opens, a welcome goes out, Efua follows up.
const FOLLOW_TIMES = [1.7, 2.4, 3.2] as const;

/** One new chat in the inbox list: a thin slab with its WhatsApp mark, a name line and which Instagram link it came from. */
function InboxRow({ index, lit, play }: { index: number; lit: boolean; play: boolean }) {
    const y = rowY(index);
    const x0 = TRAY.x0 + 12,
        x1 = TRAY.x1 - 12;
    const { source } = ROWS[index];
    // The preview lines stop 8 units short of the source chip, however narrow the row is.
    const room = x1 - 52 - 8 - (x0 + 32);
    return (
        <motion.g {...reveal(play, { opacity: 0, y: -26 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.5, delay: rowAt(index) })}>
            <Slab x0={x0} y0={y - ROW_HALF} x1={x1} y1={y + ROW_HALF} r={8} z0={8} z1={13} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(13)}>
                <g transform={`translate(${x0 + 8} ${y - 8})`}>
                    <IconBrandWhatsapp size={16} stroke={1.3} className={lit ? "text-primary" : "text-foreground opacity-55"} />
                </g>
                <rect x={x0 + 32} y={y - 6} width={Math.min(50, room)} height="5" rx="2.5" className="fill-foreground/30 stroke-none" />
                <rect x={x0 + 32} y={y + 3} width={Math.min(34, room * 0.65)} height="4" rx="2" className="fill-foreground/12 stroke-none" />
                <rect x={x1 - 52} y={y - 8} width="44" height="16" rx="8" className={cn("fill-background", lit ? "stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" : "stroke-foreground/30")} />
                <g transform={`translate(${x1 - 47} ${y - 5})`}>
                    <IconBrandInstagram size={10} stroke={1.5} className={lit ? "text-primary" : "text-foreground opacity-55"} />
                </g>
                <text x={x1 - 35} y={y + 3.5} className={cn("stroke-none text-[8.5px] font-medium", lit ? "fill-primary" : "fill-foreground")}>
                    {source}
                </text>
            </g>
        </motion.g>
    );
}

function FollowScene({ play }: { play: boolean }) {
    const stage = useStage(play, FOLLOW_TIMES);
    const newest = ROWS.length - 1;
    const pop = reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 });
    const trayFront = iso(TRAY.x1, TRAY.y1, 0);
    return (
        <Scene view={[CX - 275, CY - 190, 560, 315]} label="New WhatsApp chats from Glow Studio's Instagram bio and story links arrive in the shared inbox, and Ama's gets a welcome and a follow-up from Efua.">
            {/* The trace from Ama's row to her open chat. */}
            <Wire
                points={[
                    [TRAY.x1, rowY(newest)],
                    [THREAD.x + THREAD.w / 2, rowY(newest)],
                    [THREAD.x + THREAD.w / 2, THREAD.y + 12],
                ]}
                live
                play={play}
                delay={FOLLOW_TIMES[0] - 0.5}
                duration={0.6}
            />

            {/* The shared inbox: one list, each chat marked with the Instagram link it came from. */}
            <Slab x0={TRAY.x0} y0={TRAY.y0} x1={TRAY.x1} y1={TRAY.y1} r={16} z0={0} z1={8} />
            {ROWS.map((row, index) => (
                <InboxRow key={row.name} index={index} lit={index === newest && stage >= 1} play={play} />
            ))}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: rowAt(newest) + 0.5 })}>
                <Pill x={trayFront[0]} y={trayFront[1] + 30} text="3 new from Instagram" />
            </motion.g>

            {/* Ama's chat. */}
            <Stand x={THREAD.x + THREAD.w / 2} y={THREAD.y} half={56} z={THREAD.z} />
            <motion.g {...reveal(play, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: FOLLOW_TIMES[0] - 0.2 })}>
                <Upright {...THREAD}>
                    <Avatar cx={26} cy={25} r={13} initials="AB" />
                    <Label x={46} y={22} className="text-[13px] font-semibold">
                        Ama B.
                    </Label>
                    <Label x={46} y={36} className="fill-muted-foreground text-[10.5px]">
                        WhatsApp · Instagram bio
                    </Label>
                    <Avatar cx={THREAD.w - 24} cy={25} r={10} initials="EK" dark />
                    <path d={`M0 46H${THREAD.w}`} className="stroke-border" />
                    <ChatBubble x={16} y={56} text="Hi! Saw your Instagram" side="in" />
                    {stage >= 2 && (
                        <motion.g {...pop}>
                            <Label x={THREAD.w - 18} y={102} anchor="end" className="fill-muted-foreground text-[10px]">
                                Welcome message
                            </Label>
                            <ChatBubble x={THREAD.w - 18} y={108} text="Hi Ama! Which service?" side="out" small />
                        </motion.g>
                    )}
                    {stage >= 3 && (
                        <motion.g {...pop}>
                            <ChatBubble x={THREAD.w - 18} y={140} text="Efua here. Sat at 10?" side="out" small />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

export const instagramHero = HeroScene;
export const instagramScenes = [LinkScene, PlaceScene, FollowScene] as const;
