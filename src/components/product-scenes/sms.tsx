"use client";

import { C, CX, CY, floorPlane, frontPlane, iso, line, type Pt } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { FloorLayer, Float, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBolt, IconBrandWhatsapp, IconClock, IconDeviceMobile, IconInbox, IconMessage, IconSpeakerphone, type TablerIcon } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * The SMS channel page's scenes, drawn with the home page's isometric hairline kit:
 * a wide hero of the channel as a whole, then one scene per How it works step.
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

/** The SMS channel: two stacked slabs with a message icon on the lid, orange once `lit`. */
function SmsBlock({ x, y, half, lit }: { x: number; y: number; half: number; lit: boolean }) {
    const icon = half * 0.95;
    return (
        <>
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={0} z1={11} />
            <Slab x0={x - half} y0={y - half} x1={x + half} y1={y + half} r={14} z0={15} z1={26} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(26)}>
                <g transform={`translate(${x - icon / 2} ${y - icon / 2})`}>
                    <IconMessage size={icon} stroke={1.25} className={cn("transition-[color,opacity] duration-500", lit ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
        </>
    );
}

/** A round slab lying on the floor with a clock face: ticks round the rim and an orange arc that sweeps once `run`. */
function ClockDial({ x, y, r, z, run, lit, play, sweep = 0.9 }: { x: number; y: number; r: number; z: number; run: boolean; lit: boolean; play: boolean; sweep?: number }) {
    const ring = r - 15;
    const arc = `M${x} ${y - ring}A${ring} ${ring} 0 1 1 ${x - 0.01} ${y - ring}`;
    return (
        <>
            <Slab x0={x - r} y0={y - r} x1={x + r} y1={y + r} r={r} z0={0} z1={z} top={lit ? "stroke-primary" : undefined} />
            <g transform={floorPlane(z)}>
                {Array.from({ length: 12 }, (_, i) => {
                    const a = (i / 12) * Math.PI * 2;
                    const r0 = r - 6,
                        r1 = r - 10;
                    return <path key={i} d={`M${x + r0 * Math.sin(a)} ${y - r0 * Math.cos(a)}L${x + r1 * Math.sin(a)} ${y - r1 * Math.cos(a)}`} className="stroke-foreground/30" />;
                })}
                <path d={arc} strokeWidth="3" className="stroke-foreground/10" />
                <motion.path
                    d={arc}
                    strokeWidth="3"
                    className="stroke-primary"
                    initial={play ? { pathLength: 0 } : false}
                    animate={{ pathLength: run ? sweep : 0 }}
                    transition={{ duration: 1, ease: "linear" }}
                />
                <g transform={`translate(${x - 12} ${y - 12})`}>
                    <IconClock size={24} stroke={1.3} className={cn("transition-[color,opacity] duration-500", lit ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
        </>
    );
}

/* ---------- Hero: the same tools, by text message ---------- */

const SOURCES: { label: string; Icon: TablerIcon }[] = [
    { label: "Inbox", Icon: IconInbox },
    { label: "Campaigns", Icon: IconSpeakerphone },
    { label: "Automations", Icon: IconBolt },
];
const SENDER = 1; // the campaign goes out
const INBOX = 0; // and the reply lands in the inbox
// Sources sit side by side along the back, on the (t, -t) diagonal.
const sourceAt = (index: number): Pt => [-2 + index * 64, -98 - index * 64];
const BUS = -50; // where their traces join, behind the block
const BLOCK: Pt = [40, 40];
const BLOCK_HALF = 44;
const PHONE: Pt = [-50, 215];
const PHONE_W = 216;
const PHONE_H = 184;
const SMS_LINES = ["Glow Studio: 20% off", "braids on Sat. Reply", "STOP to opt out."];
// Beats: the campaign starts, it reaches the SMS channel, the text lands, Ama replies, the reply reaches the inbox.
const HERO_TIMES = [0.5, 0.95, 1.4, 2.2, 2.6] as const;

function HeroScene({ play }: { play: boolean }) {
    const stage = useStage(play, HERO_TIMES);
    const sending = stage >= 1 && stage < 4;
    const sent = stage >= 2;
    const landed = stage >= 3;
    const replied = stage >= 4;
    const inboxed = stage >= 5;
    const [bx, by] = BLOCK;
    const [px, py] = PHONE;
    const lid = iso(bx, by, 26);
    const lit = (index: number) => (index === SENDER && sending) || (index === INBOX && inboxed);
    return (
        <Scene
            view={[CX - 372, CY - 225, 760, 390]}
            label="A Glow Studio campaign goes out as an SMS with STOP wording. Ama replies by text, and her reply lands in the same inbox as WhatsApp chats."
        >
            {/* Inbox, campaigns and automations all reach the SMS channel. */}
            {SOURCES.map(({ label }, index) => {
                const [x, y] = sourceAt(index);
                return <Trace key={label} points={[[x, y + TILE], [x, BUS], [bx, BUS], [bx, by - BLOCK_HALF]]} lit={lit(index)} play={play} />;
            })}
            <Trace points={[[bx, by + BLOCK_HALF], [bx, py], [px + TILE, py]]} lit={sent} play={play} />

            {SOURCES.map(({ label, Icon }, index) => {
                const [x, y] = sourceAt(index);
                const [tx, ty] = iso(x, y, 7);
                const on = lit(index);
                return (
                    <motion.g key={label} {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.1 })}>
                        <motion.g initial={false} animate={{ y: on ? -5 : 0 }} transition={SETTLE}>
                            <Tile x={x} y={y} Icon={Icon} lit={on} />
                        </motion.g>
                        <Pill x={tx} y={ty - 46} text={index === INBOX && inboxed ? "Reply in inbox ✓" : label} tone={on ? "live" : "plain"} />
                    </motion.g>
                );
            })}

            {/* The SMS channel, and what it costs. */}
            <SmsBlock x={bx} y={by} half={BLOCK_HALF} lit={sent} />
            {play && sent && !replied && <LidFlash x={bx} y={by} half={BLOCK_HALF} r={14} z={26} />}
            <Pill x={lid[0] + 108} y={lid[1] + 44} text="Uses credits" tone="muted" />

            {/* Ama's phone, with the text and her reply. */}
            <Tile x={px} y={py} Icon={IconDeviceMobile} lit={landed && !inboxed} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.3 })}>
                <Upright x={px - PHONE_W / 2 - 10} y={py} z={44} w={PHONE_W} h={PHONE_H}>
                    <Label x={PHONE_W / 2} y={22} anchor="middle" className="text-[13px] font-semibold">
                        Glow Studio
                    </Label>
                    <Label x={PHONE_W / 2} y={36} anchor="middle" className="fill-muted-foreground text-[10.5px]">
                        Text message
                    </Label>
                    <path d={`M0 46H${PHONE_W}`} className="stroke-border" />
                    {landed && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <rect x="14" y="56" width="164" height="66" rx="14" className="fill-muted stroke-none" />
                            {SMS_LINES.map((text, index) => (
                                <Label key={text} x={26} y={76 + index * 18} className="text-[12.5px]">
                                    {index === 2 ? (
                                        <>
                                            <tspan className="font-semibold">STOP</tspan> to opt out.
                                        </>
                                    ) : (
                                        text
                                    )}
                                </Label>
                            ))}
                        </motion.g>
                    )}
                    {replied && (
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { type: "spring", stiffness: 420, damping: 26 })}>
                            <ChatBubble x={PHONE_W - 18} y={136} text="Sat 10:00 please" side="out" />
                        </motion.g>
                    )}
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- 1. Add SMS to your workspace ---------- */

const PANEL = { x0: -130, x1: 110, y0: -96, y1: 96 };
const PANEL_Z = 8;
const ROWS: { label: string; Icon: TablerIcon; y: number }[] = [
    { label: "WhatsApp", Icon: IconBrandWhatsapp, y: -48 },
    { label: "SMS", Icon: IconMessage, y: 48 },
];
const ROW_TILE = 24;
const TRACK = { x0: 16, x1: 88, half: 17 };
const KNOB = 13;
const KNOB_OFF = TRACK.x0 + KNOB + 4;
const KNOB_ON = TRACK.x1 - KNOB - 4;
const SWITCH_AT = 0.9;

/** A channel row on the settings panel: its tile, and a switch lying on the floor. `active` marks the one being turned on. */
function ChannelRow({ index, on, active }: { index: number; on: boolean; active: boolean }) {
    const { Icon, y } = ROWS[index];
    const x = PANEL.x0 + 42;
    const top = PANEL_Z + 8;
    const shift = KNOB_ON - KNOB_OFF;
    return (
        <g>
            <Slab x0={x - ROW_TILE} y0={y - ROW_TILE} x1={x + ROW_TILE} y1={y + ROW_TILE} r={9} z0={PANEL_Z} z1={top} top={active && on ? "stroke-primary" : undefined} />
            <g transform={floorPlane(top)}>
                <g transform={`translate(${x - 12} ${y - 12})`}>
                    <Icon size={24} stroke={1.3} className={cn("transition-[color,opacity] duration-500", active && on ? "text-primary" : "text-foreground opacity-55")} />
                </g>
            </g>
            {/* The name, as short bars, between the tile and the switch. */}
            <g transform={floorPlane(PANEL_Z)}>
                <rect x={x + 36} y={y - 7} width="50" height="5" rx="2.5" className="fill-foreground/30 stroke-none" />
                <rect x={x + 36} y={y + 3} width="32" height="4" rx="2" className="fill-foreground/12 stroke-none" />
            </g>
            {/* The switch: a track, and a knob that slides across when it's turned on. */}
            <Slab
                x0={TRACK.x0}
                y0={y - TRACK.half}
                x1={TRACK.x1}
                y1={y + TRACK.half}
                r={TRACK.half}
                z0={PANEL_Z}
                z1={PANEL_Z + 5}
                top={on ? (active ? "stroke-primary fill-primary/15" : "fill-foreground/8") : undefined}
            />
            <motion.g
                initial={false}
                animate={on ? { x: shift * C, y: shift / 2 } : { x: 0, y: 0 }}
                transition={SETTLE}
            >
                <Slab x0={KNOB_OFF - KNOB} y0={y - KNOB} x1={KNOB_OFF + KNOB} y1={y + KNOB} r={KNOB} z0={PANEL_Z + 5} z1={PANEL_Z + 12} top={active && on ? "stroke-primary" : undefined} />
            </motion.g>
        </g>
    );
}

function AddScene({ play }: { play: boolean }) {
    const [on, setOn] = useState(!play);
    useEffect(() => {
        if (!play) return;
        const timer = setTimeout(() => setOn(true), SWITCH_AT * 1000);
        return () => clearTimeout(timer);
    }, [play]);
    const smsOn = play ? on : true;
    const wa = iso(TRACK.x1, ROWS[0].y, PANEL_Z);
    const sms = iso(TRACK.x1, ROWS[1].y, PANEL_Z);
    const front = iso(PANEL.x1, PANEL.y1, 0);
    return (
        <Scene view={[CX - 237, CY - 136, 520, 296]} label="Glow Studio's channel settings: WhatsApp is already on, and the SMS switch slides on beside it.">
            <Slab x0={PANEL.x0} y0={PANEL.y0} x1={PANEL.x1} y1={PANEL.y1} r={18} z0={0} z1={PANEL_Z} />
            <g transform={floorPlane(PANEL_Z)}>
                <path d={`M${PANEL.x0 + 16} 0H${PANEL.x1 - 16}`} strokeDasharray="2 3" className="stroke-foreground/20" />
            </g>
            <ChannelRow index={0} on active={false} />
            <ChannelRow index={1} on={smsOn} active />
            {play && smsOn && <LidFlash x={PANEL.x0 + 42} y={ROWS[1].y} half={ROW_TILE} r={9} z={PANEL_Z + 8} delay={0.3} />}

            <Pill x={wa[0] + 70} y={wa[1] - 22} text="WhatsApp · on" />
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: SWITCH_AT + 0.35 })}>
                <Pill x={sms[0] + 72} y={sms[1] - 22} text="SMS · on ✓" tone="live" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: SWITCH_AT + 0.7 })}>
                <Pill x={front[0] - 10} y={front[1] + 22} text="Same inbox, uses credits" tone="muted" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Write a short version ---------- */

const LONG = ["Hi Ama! Glow Studio has", "20% off braids this", "Saturday. Grab a slot?"];
const SHORT = ["Glow Studio: 20% off", "braids Sat. Reply STOP", "to opt out."];
// The two bodies stand side by side: WhatsApp in front on the left, SMS behind on the right.
const LONG_AT = { x: -196, y: 64, w: 204, h: 150 };
const SHORT_AT = { x: -34, y: -64, w: 196, h: 130 };
const FOOT = 14; // half the depth of the plinth under each card
// Beats: each line of the SMS body is typed, then the opt-out wording is checked.
const WRITE_TIMES = [0.8, 1.3, 1.8, 2.4] as const;

/** A thin plinth on the floor for a card to stand on. */
function Plinth({ x, y, w }: { x: number; y: number; w: number }) {
    return <Slab x0={x - 8} y0={y - FOOT} x1={x + w + 8} y1={y + FOOT} r={10} z0={0} z1={8} />;
}

function ShortScene({ play }: { play: boolean }) {
    const stage = useStage(play, WRITE_TIMES);
    const typed = Math.min(stage, SHORT.length);
    const checked = stage >= 4;
    const count = SHORT.slice(0, typed).join(" ").length;
    const { w: lw } = LONG_AT;
    const { w: sw } = SHORT_AT;
    return (
        <Scene view={[CX - 276, CY - 240, 524, 300]} label="One Weekend offer template with two bodies: the WhatsApp version with a Book now button goes to Meta's review, and a shorter SMS version with STOP wording needs no approval.">
            <Trace points={[[LONG_AT.x + lw + 8, LONG_AT.y], [SHORT_AT.x - 20, LONG_AT.y], [SHORT_AT.x - 20, SHORT_AT.y], [SHORT_AT.x - 8, SHORT_AT.y]]} lit={checked} play={play} />

            {/* The SMS body, behind on the right, being written. */}
            <Plinth x={SHORT_AT.x} y={SHORT_AT.y} w={sw} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.3 })}>
                <Upright x={SHORT_AT.x} y={SHORT_AT.y} z={8} w={sw} h={SHORT_AT.h}>
                    <g transform="translate(13 9)">
                        <IconMessage size={15} stroke={1.3} className="text-primary" />
                    </g>
                    <Label x={34} y={21} className="fill-primary text-[12.5px] font-semibold">
                        SMS
                    </Label>
                    <Label x={sw - 14} y={21} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        No approval
                    </Label>
                    <path d={`M0 31H${sw}`} className="stroke-border" />
                    {SHORT.map((text, index) =>
                        index < typed ? (
                            <motion.g key={text} {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.25 })}>
                                <Label x={14} y={52 + index * 18} className="text-[13px]">
                                    {text}
                                </Label>
                            </motion.g>
                        ) : null,
                    )}
                    {/* A caret on the next line while writing. */}
                    {play && typed < SHORT.length && (
                        <motion.rect
                            x="14"
                            y={40 + typed * 18}
                            width="1.5"
                            height="15"
                            className="fill-primary stroke-none"
                            animate={{ opacity: [1, 0, 1] }}
                            transition={{ duration: 0.8, repeat: Infinity }}
                        />
                    )}
                    <path d={`M14 106H${sw - 14}`} strokeDasharray="2 3" className="stroke-foreground/20" />
                    <Label x={14} y={121} className={cn("text-[10.5px] font-medium transition-colors duration-300", checked ? "fill-primary" : "fill-muted-foreground")}>
                        {checked ? "STOP wording ✓" : "Needs STOP wording"}
                    </Label>
                    <Label x={sw - 14} y={121} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        {count} / 160
                    </Label>
                </Upright>
            </motion.g>

            {/* The WhatsApp body, in front on the left. */}
            <Plinth x={LONG_AT.x} y={LONG_AT.y} w={lw} />
            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 })}>
                <Upright x={LONG_AT.x} y={LONG_AT.y} z={8} w={lw} h={LONG_AT.h}>
                    <g transform="translate(13 9)">
                        <IconBrandWhatsapp size={15} stroke={1.3} className="text-foreground opacity-55" />
                    </g>
                    <Label x={34} y={21} className="text-[12.5px] font-semibold">
                        WhatsApp
                    </Label>
                    <Label x={lw - 14} y={21} anchor="end" className="fill-muted-foreground text-[10.5px]">
                        Meta review
                    </Label>
                    <path d={`M0 31H${lw}`} className="stroke-border" />
                    {LONG.map((text, index) => (
                        <Label key={text} x={14} y={52 + index * 18} className="text-[13px]">
                            {text}
                        </Label>
                    ))}
                    <rect x="14" y="110" width={lw - 28} height="22" rx="7" className="stroke-foreground/35" />
                    <Label x={lw / 2} y={125} anchor="middle" className="text-[11.5px] font-medium">
                        Book now
                    </Label>
                </Upright>
            </motion.g>

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.5 })}>
                <Pill x={CX - 4} y={CY - 214} text="One template, two bodies" tone="muted" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Send or fall back ---------- */

const WA: Pt = [-122, 102];
const WAIT: Pt = [0, 0];
const WAIT_R = 40;
const TEXT: Pt = [122, -102];
const MODES = ["SMS only", "WhatsApp, then SMS"];
const MODE = 1;
// Beats: WhatsApp is tried, it isn't delivered, the wait runs, the SMS goes out.
const FALLBACK_TIMES = [0.5, 1.3, 1.4, 2.5, 2.8] as const;

function FallbackScene({ play }: { play: boolean }) {
    const stage = useStage(play, FALLBACK_TIMES);
    const trying = stage >= 1;
    const missed = stage >= 2;
    const waiting = stage >= 3;
    const sending = stage >= 4;
    const sent = stage >= 5;
    const [wx, wy] = WA;
    const [tx, ty] = TEXT;
    const wa = iso(wx, wy, 7);
    const wait = iso(WAIT[0], WAIT[1], 10);
    const text = iso(tx, ty, 7);
    return (
        <Scene view={[CX - 280, CY - 222, 560, 312]} label="A message is sent on WhatsApp first. It isn't delivered, so after a 10 minute wait Culio sends it by SMS instead.">
            <Trace points={[[wx + 20, wy - 20], [WAIT[0] - 28, WAIT[1] + 28]]} lit={trying && !missed} play={play} />
            <Trace points={[[WAIT[0] + 28, WAIT[1] - 28], [tx - 20, ty + 20]]} lit={sending} play={play} />

            {/* How it's sent: SMS only, or WhatsApp first with SMS as the fallback. */}
            {MODES.map((mode, index) => (
                <motion.g key={mode} {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.1 })}>
                    <Pill x={CX - 170} y={CY - 192 + index * 36} text={index === MODE ? `${mode} ✓` : mode} tone={index === MODE ? "live" : "muted"} />
                </motion.g>
            ))}

            {/* WhatsApp first: tried, then marked not delivered. */}
            <motion.g initial={false} animate={{ y: trying && !missed ? -5 : 0 }} transition={SETTLE}>
                <Tile x={wx} y={wy} Icon={IconBrandWhatsapp} lit={trying && !missed} />
            </motion.g>
            <Pill x={wa[0]} y={wa[1] - 44} text="WhatsApp first" />
            {missed && (
                <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, SETTLE)}>
                    <Pill x={wa[0]} y={wa[1] + 50} text="Not delivered" tone="muted" />
                </motion.g>
            )}

            {/* The delay you set. */}
            <ClockDial x={WAIT[0]} y={WAIT[1]} r={WAIT_R} z={10} run={waiting} lit={waiting && !sending} play={play} />
            <Pill x={wait[0]} y={wait[1] - 52} text="Wait 10 min" tone={waiting && !sending ? "live" : "plain"} />

            {/* Then SMS. */}
            <motion.g {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: FALLBACK_TIMES[4] })}>
                <Tile x={tx} y={ty} Icon={IconMessage} />
                <TileGlow x={tx} y={ty} play={play} delay={FALLBACK_TIMES[4]} />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: FALLBACK_TIMES[4] + 0.1 })}>
                <Pill x={text[0]} y={text[1] - 44} text="Sent by SMS ✓" tone="live" />
            </motion.g>
            {play && sent && <LidFlash x={tx} y={ty} half={TILE} r={10} z={7} />}
        </Scene>
    );
}

export const smsHero = HeroScene;
export const smsScenes = [AddScene, ShortScene, FallbackScene] as const;
