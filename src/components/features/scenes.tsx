"use client";

import { CX, CY, floorPlane, frontPlane, hull, iso, line, rounded } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Hub, Pill, reveal, Scene, SETTLE, Tile, TILE, TileGlow, Wire } from "@/components/how-it-works/scenes";
import { cn } from "@/lib/utils";
import { IconBrandInstagram, IconBrandWhatsapp, IconFilter, IconMessage, IconQrcode, IconUserCheck, type TablerIcon } from "@tabler/icons-react";
import { motion, useInView } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/*
 * The Features section's scenes, drawn with the same isometric hairline kit as the
 * hero and How it works. Each takes `play`: true runs its little story from the
 * start, false shows the finished frame.
 */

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

/* ---------- Automations (the lead, full width) ---------- */

const FLOW: { label: string; Icon: TablerIcon }[] = [
    { label: "New QR enquiry", Icon: IconQrcode },
    { label: "Asks which service", Icon: IconMessage },
    { label: "Braids? Offers slots", Icon: IconFilter },
    { label: "Assigns front desk", Icon: IconUserCheck },
];
const LAST_STEP = FLOW.length - 1;
const STEP_HALF = 32; // half a step tile's side
const STEP_Z = 10; // step tile height
const STEP_SECONDS = 2.2;
const HOLD_SECONDS = 3.2; // the finished run stays up this long before it starts again

type StepState = "todo" | "active" | "done";

/** A step tile: grey until reached, lifted and orange while it runs, tinted once done. */
function StepTile({ x, y, Icon, state, play }: { x: number; y: number; Icon: TablerIcon; state: StepState; play: boolean }) {
    return (
        <motion.g initial={false} animate={{ y: state === "active" ? -6 : 0 }} transition={SETTLE}>
            <Slab
                x0={x - STEP_HALF}
                y0={y - STEP_HALF}
                x1={x + STEP_HALF}
                y1={y + STEP_HALF}
                r={11}
                z0={0}
                z1={STEP_Z}
                top={state === "active" ? "stroke-primary" : state === "done" ? "stroke-[color-mix(in_oklab,var(--primary)_45%,var(--background))]" : undefined}
            />
            <g transform={floorPlane(STEP_Z)}>
                <g transform={`translate(${x - 16} ${y - 16})`}>
                    <Icon
                        size={32}
                        stroke={1.2}
                        className={cn("transition-[color,opacity] duration-500", state === "active" ? "text-primary" : state === "done" ? "text-primary opacity-60" : "text-foreground opacity-45")}
                    />
                </g>
                {state === "active" && play && (
                    <motion.rect
                        x={x - STEP_HALF}
                        y={y - STEP_HALF}
                        width={STEP_HALF * 2}
                        height={STEP_HALF * 2}
                        rx="11"
                        className="stroke-primary"
                        initial={{ opacity: 0, scale: 1 }}
                        animate={{ opacity: [0, 0.9, 0], scale: [1, 1, 1.4] }}
                        transition={{ duration: 0.9, delay: 0.5, ease: "easeOut" }}
                    />
                )}
            </g>
        </motion.g>
    );
}

/* The thread card that rises from the hub, drawn in the hero card's style (a thin slab with a hairline
   inside its face, a header, iMessage-style bubbles) but set larger, so it reads at the scene's size. */
const THREAD_W = 240;
const THREAD_H = 232;
const THREAD_DEPTH = 5;
const THREAD_SCALE = 1;
const THREAD_FACE = rounded(0, 0, THREAD_W, THREAD_H, 16);
const THREAD_SHELL = `${line(hull([...THREAD_FACE, ...THREAD_FACE.map(([u, v]) => [u + THREAD_DEPTH, v - THREAD_DEPTH] as const)]))}Z`;
const POP = { type: "spring", stiffness: 420, damping: 26 } as const;
const BUBBLE_CHAR = 7; // average glyph width at text-[13.5px]
const CHIPS: [string, number, number][] = [
    ["Braids", 16, 58],
    ["Nails", 80, 48],
    ["Lashes", 134, 60],
];

/** A chat bubble sized to its text, with the get started section's curled iMessage tail. */
function ChatBubble({ x, y, text, side }: { x: number; y: number; text: string; side: "in" | "out" }) {
    const w = text.length * BUBBLE_CHAR + 28;
    const h = 30;
    const out = side === "out";
    const left = out ? x - w : x;
    const right = left + w,
        bottom = y + h;
    const k = 1.3; // the hero's tail, scaled to this bubble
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

/** Ama's chat with the automation, up to `step`. Each step's part pops in as the run reaches it. */
function ThreadCard({ step, play }: { step: number; play: boolean }) {
    const pop = (delay = 0.15) =>
        play
            ? {
                  initial: { opacity: 0, y: 6 },
                  animate: { opacity: 1, y: 0 },
                  transition: { ...POP, delay },
              }
            : {};
    const picked = step >= 2;
    const clip = `${useId().replace(/[^\w-]/g, "")}-thread`;
    return (
        <>
            <defs>
                <clipPath id={clip}>
                    <rect x="0" y="53" width={THREAD_W} height={THREAD_H - 53} />
                </clipPath>
            </defs>
            {/* The slab: its edge, its face, and a hairline just inside the face. */}
            <path d={THREAD_SHELL} className="fill-background stroke-foreground/45" />
            <rect width={THREAD_W} height={THREAD_H} rx="16" className="fill-background stroke-foreground/75" />
            <rect x="3.5" y="3.5" width={THREAD_W - 7} height={THREAD_H - 7} rx="12.5" className="stroke-foreground/8" />

            {/* Header: who, and where they came from. */}
            <g className="stroke-none">
                <circle cx="29" cy="26" r="14" className="fill-muted" />
                <text x="29" y="30" textAnchor="middle" className="fill-foreground text-[10.5px] font-semibold">
                    AB
                </text>
                <circle cx="39" cy="36" r="4" className="fill-emerald-500 stroke-background" strokeWidth="2" />
                <text x="52" y="23" className="fill-foreground text-[14px] font-semibold">
                    Ama Boateng
                </text>
                <text x="52" y="38" className="fill-muted-foreground text-[10.5px]">
                    via QR poster
                </text>
            </g>
            <path d={`M0 52H${THREAD_W}`} className="stroke-border" />

            {/* The thread, which scrolls up under the header when the hand-over lands. */}
            <g clipPath={`url(#${clip})`}>
                <motion.g initial={false} animate={{ y: step >= 3 ? -50 : 0 }} transition={{ type: "spring", bounce: 0, visualDuration: 0.5 }}>
                    {/* 1. The enquiry comes in, and Culio starts typing. */}
                    <ChatBubble x={16} y={64} text="Hi! Saw your poster 👋" side="in" />
                    {step === 0 && play && (
                        <motion.g className="stroke-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
                            <rect x={THREAD_W - 66} y="104" width="48" height="24" rx="12" className="fill-primary" />
                            {[0, 1, 2].map((i) => (
                                <motion.circle
                                    key={i}
                                    cx={THREAD_W - 54 + i * 12}
                                    cy="116"
                                    r="2.6"
                                    className="fill-primary-foreground"
                                    animate={{ opacity: [0.3, 1, 0.3] }}
                                    transition={{
                                        duration: 0.7,
                                        repeat: Infinity,
                                        delay: i * 0.12,
                                    }}
                                />
                            ))}
                        </motion.g>
                    )}

                    {/* 2. It asks which service, with quick replies. */}
                    {step >= 1 && (
                        <motion.g {...pop()}>
                            <ChatBubble x={THREAD_W - 18} y={102} text="Which service?" side="out" />
                            {CHIPS.map(([chip, x, w], index) => {
                                const on = picked && index === 0;
                                return (
                                    <g key={chip}>
                                        <rect
                                            x={x}
                                            y="142"
                                            width={w}
                                            height="22"
                                            rx="11"
                                            className={cn("transition-colors duration-300", on ? "fill-primary stroke-primary" : "fill-background stroke-foreground/25")}
                                        />
                                        <text
                                            x={x + w / 2}
                                            y="157"
                                            textAnchor="middle"
                                            className={cn(
                                                "stroke-none text-[11.5px] transition-colors duration-300",
                                                on ? "fill-primary-foreground font-medium" : "fill-foreground",
                                            )}
                                        >
                                            {chip}
                                        </text>
                                    </g>
                                );
                            })}
                        </motion.g>
                    )}

                    {/* 3. Braids picked: it offers the open slots. */}
                    {step >= 2 && (
                        <motion.g {...pop(0.6)}>
                            <ChatBubble x={THREAD_W - 18} y={174} text="Sat 10:00 or 14:00?" side="out" />
                        </motion.g>
                    )}
                </motion.g>
            </g>

            {/* 4. Handed to the front desk. */}
            {step >= 3 && (
                <motion.g {...pop(0.35)}>
                    <rect x="12" y="172" width={THREAD_W - 24} height="46" rx="12" className="fill-background stroke-[color-mix(in_oklab,var(--primary)_50%,var(--background))]" />
                    <g className="stroke-none">
                        <circle cx="34" cy="195" r="11" className="fill-foreground" />
                        <text x="34" y="198.5" textAnchor="middle" className="fill-background text-[9px] font-semibold">
                            EK
                        </text>
                        <text x="53" y="191" className="fill-foreground text-[12.5px] font-semibold">
                            Efua has it
                        </text>
                        <text x="53" y="206" className="fill-muted-foreground text-[10.5px]">
                            Front desk · Sat 10:00 held
                        </text>
                    </g>
                    <circle cx={THREAD_W - 32} cy="195" r="9" className="fill-primary stroke-none" />
                    <path d={`M${THREAD_W - 36.5} 195l3 3 5.5-6`} strokeWidth="1.8" className="stroke-primary-foreground" />
                </motion.g>
            )}
        </>
    );
}

/** The automation's run on a loop: which step is live, and how many runs have gone by. Pauses out of view. */
function useRun(play: boolean, ref: React.RefObject<Element | null>) {
    const inView = useInView(ref, { amount: 0.3 });
    const [{ step, run }, setRun] = useState({
        step: play ? 0 : LAST_STEP,
        run: 0,
    });
    useEffect(() => {
        if (!play || !inView) return;
        const timer = setTimeout(
            () => setRun((r) => (r.step < LAST_STEP ? { ...r, step: r.step + 1 } : { step: 0, run: r.run + 1 })),
            (step < LAST_STEP ? STEP_SECONDS : HOLD_SECONDS) * 1000,
        );
        return () => clearTimeout(timer);
    }, [play, inView, step]);
    const stateOf = (index: number): StepState => (index < step ? "done" : index === step ? "active" : "todo");
    return { step, run, stateOf };
}

/** A trace between two board points; it fills in orange once the run has passed it. */
function Trace({ points, z, lit, dashed }: { points: [number, number][]; z: number; lit: boolean; dashed?: boolean }) {
    const d = line(points.map(([x, y]) => iso(x, y, z)));
    return (
        <g>
            <path d={d} strokeWidth="1.2" strokeDasharray={dashed ? "3 4" : undefined} className="stroke-foreground/35" />
            <motion.path
                d={d}
                strokeWidth="3"
                className="stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]"
                initial={false}
                animate={lit ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                transition={lit ? { duration: 0.6, ease: [0.45, 0, 0.25, 1] } : { duration: 0.4 }}
            />
        </g>
    );
}

/* The loop: a ring on the floor around the hub. The steps sit on its front arc; the back arc runs behind the hub. */
const RING = 230;
const HUB_HALF = 54;
const THREAD_Z = 48; // the thread card floats this high over the hub
// Angles on the ring (world space, degrees), front arc from the screen's left round to its right.
const STEP_ANGLES = [135, 75, 15, -45];
const ringAt = (deg: number): [number, number] => [RING * Math.cos((deg * Math.PI) / 180), RING * Math.sin((deg * Math.PI) / 180)];
/** Points along the ring from one angle to another, stepping the short way round unless told otherwise. */
function arc(from: number, to: number, steps = 24): [number, number][] {
    return Array.from({ length: steps + 1 }, (_, i) => ringAt(from + ((to - from) * i) / steps));
}

/** The wide lead scene: the Culio hub at the centre of a loop, running each step in turn. */
function AutomationLoop({ play }: { play: boolean }) {
    const ref = useRef<SVGGElement>(null);
    const { step, run, stateOf } = useRun(play, ref);
    const segments = STEP_ANGLES.slice(0, -1).map((deg, index) => arc(deg, STEP_ANGLES[index + 1]));
    // The way home: from the last step, round behind the hub, back to the trigger.
    const home = arc(STEP_ANGLES[LAST_STEP], STEP_ANGLES[0] - 360, 48);
    // Steps paint back to front.
    const order = STEP_ANGLES.map((_, index) => index).sort((a, b) => {
        const [ax, ay] = ringAt(STEP_ANGLES[a]);
        const [bx, by] = ringAt(STEP_ANGLES[b]);
        return ax + ay - (bx + by);
    });

    return (
        <Scene
            view={[CX - 537, CY - 390, 1074, 604]}
            label="The Culio hub at the centre of an automation loop: a QR enquiry, a question about the service, an offer of braid slots and an assignment to the front desk light up in turn, while the chat at each step rises from the hub."
        >
            <g ref={ref}>
                {/* The loop. */}
                <Trace points={home} z={0} lit={false} dashed />
                {segments.map((points, index) => (
                    <Trace key={index} points={points} z={0} lit={index < step} />
                ))}

                {/* Steps behind the hub's middle paint first, then the hub, then the rest. */}
                {order
                    .filter((index) => {
                        const [x, y] = ringAt(STEP_ANGLES[index]);
                        return x + y < 0;
                    })
                    .map((index) => (
                        <LoopStep key={index} index={index} state={stateOf(index)} play={play} />
                    ))}
                <motion.g {...reveal(play, { opacity: 0, y: -20 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0 })}>
                    <Hub half={HUB_HALF} />
                    {play && (
                        <g transform={floorPlane(26)}>
                            <motion.rect
                                key={`${run}-${step}`}
                                x={-HUB_HALF + 7}
                                y={-HUB_HALF + 7}
                                width={(HUB_HALF - 7) * 2}
                                height={(HUB_HALF - 7) * 2}
                                rx="8"
                                className="stroke-primary"
                                initial={{ opacity: 0, scale: 1 }}
                                animate={{ opacity: [0, 1, 0], scale: [1, 1, 1.25] }}
                                transition={{ duration: 0.8, ease: "easeOut" }}
                            />
                        </g>
                    )}
                </motion.g>
                {order
                    .filter((index) => {
                        const [x, y] = ringAt(STEP_ANGLES[index]);
                        return x + y >= 0;
                    })
                    .map((index) => (
                        <LoopStep key={index} index={index} state={stateOf(index)} play={play} />
                    ))}

                {/* The chat so far, rising from the hub on an upright card like the hero's. */}
                <motion.g {...reveal(play, { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.6 })}>
                    <motion.g animate={play ? { y: [0, -4, 0] } : { y: 0 }} transition={play ? { duration: 4.5, ease: "easeInOut", repeat: Infinity } : { duration: 0 }}>
                        <g transform={frontPlane(0)}>
                            <g transform={`translate(${(-THREAD_W * THREAD_SCALE) / 2} ${-(THREAD_Z + THREAD_H * THREAD_SCALE)}) scale(${THREAD_SCALE})`}>
                                <ThreadCard key={run} step={step} play={play} />
                            </g>
                        </g>
                    </motion.g>
                </motion.g>
            </g>
        </Scene>
    );
}

/** One step on the loop: its tile and its label above it. */
function LoopStep({ index, state, play }: { index: number; state: StepState; play: boolean }) {
    const [x, y] = ringAt(STEP_ANGLES[index]);
    const [px, py] = iso(x, y, STEP_Z);
    const { label, Icon } = FLOW[index];
    return (
        <motion.g {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.2 + index * 0.1 })}>
            <StepTile x={x} y={y} Icon={Icon} state={state} play={play} />
            {/* A solid pill even when dimmed, so the loop never shows through it. */}
            <Pill x={px} y={py - 54} text={state === "done" ? `${label} ✓` : label} tone={state === "active" ? "live" : state === "todo" ? "muted" : "plain"} />
        </motion.g>
    );
}

/**
 * The lead scene. Wide screens get the hub and its loop; narrow ones the steps down a
 * stepped column with their labels, lighting in the same loop.
 */
export function AutomationScene({ play, vertical = false }: { play: boolean; vertical?: boolean }) {
    if (!vertical) return <AutomationLoop play={play} />;
    return <AutomationColumn play={play} />;
}

function AutomationColumn({ play }: { play: boolean }) {
    const ref = useRef<SVGGElement>(null);
    const { step, stateOf } = useRun(play, ref);
    const spots = FLOW.map((_, index): [number, number] => [-150 + index * 100, -150 + index * 100]);
    return (
        <Scene
            view={[CX - 268, CY - 215, 400, 430]}
            label="An automation running on a loop: a new QR enquiry, a question about the service, an offer of braid slots, and a hand-over to the front desk."
        >
            <g ref={ref}>
                {/* A straight spine: each step sits directly below the last on screen. */}
                {spots.slice(0, -1).map(([x, y], index) => {
                    const [nx, ny] = spots[index + 1];
                    return (
                        <Trace
                            key={index}
                            points={[
                                [x, y],
                                [nx, ny],
                            ]}
                            z={0}
                            lit={index < step}
                        />
                    );
                })}
                {FLOW.map(({ label, Icon }, index) => {
                    const [x, y] = spots[index];
                    const [px, py] = iso(x, y, STEP_Z);
                    const state = stateOf(index);
                    return (
                        <motion.g key={label} {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.1 + index * 0.08 })}>
                            <StepTile x={x} y={y} Icon={Icon} state={state} play={play} />
                            <Pill x={px - 130} y={py} text={label} tone={state === "active" ? "live" : state === "todo" ? "muted" : "plain"} />
                        </motion.g>
                    );
                })}
            </g>
        </Scene>
    );
}

/* ---------- AI replies ---------- */

export function RepliesScene({ play }: { play: boolean }) {
    const ask: [number, number] = [-150, 40];
    const [hx, hy] = [40, -40];
    return (
        <Scene view={[CX - 280, CY - 255, 530, 398]} label="A customer asks on Instagram whether parking is available, and Culio drafts a reply ready to send or edit.">
            <Wire
                points={[
                    [ask[0] + TILE, ask[1]],
                    [hx, ask[1]],
                    [hx, hy + 44],
                ]}
                live
                play={play}
                delay={0.7}
                duration={1}
            />
            <Tile x={ask[0]} y={ask[1]} Icon={IconBrandInstagram} lit />
            <Hub x={hx} y={hy} />

            {/* The customer's question, floating above their channel. */}
            <motion.g {...reveal(play, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.15 })}>
                <Upright x={-229} y={ask[1]} z={68} w={158} h={38} bare>
                    <rect width="158" height="38" rx="19" className="fill-muted stroke-none" />
                    <Label x={16} y={24} className="text-[14px]">
                        Is parking available?
                    </Label>
                </Upright>
            </motion.g>

            {/* The hub thinks, then the suggestion rises above it. */}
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
                <Upright x={-20} y={hy} z={80} w={204} h={112} bare>
                    <rect width="204" height="112" rx="14" className="fill-background stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" />
                    <rect width="204" height="112" rx="14" className="fill-primary/6 stroke-none" />
                    <Label x={14} y={24} className="fill-primary text-[12px] font-semibold">
                        ✦ Suggested reply
                    </Label>
                    <Label x={14} y={48} className="text-[13.5px]">
                        Yes, free parking right
                    </Label>
                    <Label x={14} y={66} className="text-[13.5px]">
                        behind the salon.
                    </Label>
                    <motion.rect
                        x="14"
                        y="80"
                        width="52"
                        height="22"
                        rx="7"
                        className="fill-primary stroke-none"
                        {...reveal(play, { opacity: 0.55 }, { opacity: 1 }, { duration: 0.3, delay: 2.7 })}
                    />
                    <Label x={40} y={95} anchor="middle" className="fill-primary-foreground text-[11.5px] font-medium">
                        Send
                    </Label>
                    <rect x="72" y="80" width="46" height="22" rx="7" className="fill-background stroke-foreground/40" />
                    <Label x={95} y={95} anchor="middle" className="text-[11.5px]">
                        Edit
                    </Label>
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- Shared inbox ---------- */

const CHANNELS: { Icon: TablerIcon; y: number }[] = [
    { Icon: IconBrandWhatsapp, y: -100 },
    { Icon: IconMessage, y: 0 },
    { Icon: IconBrandInstagram, y: 100 },
];

const CHATS = [
    { initials: "AB", name: "Ama B.", text: "Can I come Saturday?", owner: "EK" },
    { initials: "KM", name: "Kofi M.", text: "On my way!", owner: "AB" },
    { initials: "YB", name: "Yaw B.", text: "Braids on Saturday?", owner: null },
];

export function InboxScene({ play }: { play: boolean }) {
    const at = (index: number) => 0.3 + index * 0.5;
    const tx = -200;
    const [hx, hy] = [20, 0];
    return (
        <Scene view={[CX - 310, CY - 235, 540, 405]} label="WhatsApp, SMS and Instagram piped into one inbox, where each chat shows who owns it and one waits to be assigned.">
            {CHANNELS.map(({ y }, index) => (
                <Wire
                    key={y}
                    points={[
                        [tx + TILE, y],
                        [-100, y],
                        [-100, hy],
                        [hx - 40, hy],
                    ]}
                    live
                    play={play}
                    delay={at(index)}
                    duration={0.9}
                />
            ))}
            {CHANNELS.map(({ Icon, y }, index) => (
                <g key={y}>
                    <Tile x={tx} y={y} Icon={Icon} />
                    <TileGlow x={tx} y={y} play={play} delay={at(index)} />
                </g>
            ))}
            <Hub x={hx} y={hy} half={40} />

            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.5 })}>
                <Upright x={-40} y={hy} z={70} w={232} h={128}>
                    {["All", "Mine", "Unassigned"].map((tab, index) => (
                        <Label key={tab} x={14 + [0, 30, 68][index]} y={22} className={cn("text-[11px]", index === 0 ? "font-semibold" : "fill-muted-foreground")}>
                            {tab}
                        </Label>
                    ))}
                    <path d="M0 32H232" strokeDasharray="2 3" className="stroke-foreground/20" />
                    {CHATS.map(({ initials, name, text, owner }, index) => {
                        const top = 34 + index * 31;
                        return (
                            <motion.g key={name} {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: at(index) + 0.9 })}>
                                <circle cx="25" cy={top + 15} r="10" className="fill-muted stroke-none" />
                                <Label x={25} y={top + 18} anchor="middle" className="text-[7.5px] font-semibold">
                                    {initials}
                                </Label>
                                <Label x={42} y={top + 12} className="text-[11.5px] font-medium">
                                    {name}
                                </Label>
                                <Label x={42} y={top + 25} className="fill-muted-foreground text-[10.5px]">
                                    {text}
                                </Label>
                                {owner ? (
                                    <>
                                        <circle cx="210" cy={top + 15} r="8" className="fill-foreground stroke-none" />
                                        <Label x={210} y={top + 18} anchor="middle" className="fill-background text-[6.5px] font-semibold">
                                            {owner}
                                        </Label>
                                    </>
                                ) : (
                                    <>
                                        <rect x="180" y={top + 6} width="40" height="18" rx="5" strokeDasharray="2 2" className="stroke-primary" />
                                        <Label x={200} y={top + 19} anchor="middle" className="fill-primary text-[10px] font-medium">
                                            Assign
                                        </Label>
                                    </>
                                )}
                                {index < CHATS.length - 1 && <path d={`M14 ${top + 31}H218`} strokeDasharray="2 3" className="stroke-foreground/15" />}
                            </motion.g>
                        );
                    })}
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- Segments ---------- */

const COLS = 6;
const ROWS = 4;
const CELL = 36;
// Contacts that match every rule: [col, row].
const MATCHES: [number, number][] = [
    [0, 1],
    [1, 3],
    [2, 0],
    [2, 2],
    [3, 1],
    [4, 3],
    [5, 0],
    [5, 2],
];
const RULES = ["Last visit over 60 days", "Tag is VIP", "Marketing consent ✓"];

export function SegmentScene({ play }: { play: boolean }) {
    const x0 = -(COLS * CELL) / 2;
    const y0 = -(ROWS * CELL) / 2;
    return (
        <Scene view={[CX - 215, CY - 212, 430, 323]} label="A grid of contacts where three plain-language rules light up the 124 who match.">
            <Slab x0={x0 - 16} y0={y0 - 16} x1={-x0 + 16} y1={-y0 + 16} r={14} z0={0} z1={8} />
            <g transform={floorPlane(8)}>
                {Array.from({ length: COLS * ROWS }, (_, i) => {
                    const col = i % COLS,
                        row = Math.floor(i / COLS);
                    const x = x0 + col * CELL + CELL / 2,
                        y = y0 + row * CELL + CELL / 2;
                    return (
                        <g key={i} className="stroke-foreground/25">
                            <rect x={x - 13} y={y - 13} width="26" height="26" rx="6" strokeDasharray="2 3" className="stroke-foreground/15" />
                            <circle cx={x} cy={y - 3} r="3.5" />
                            <path d={`M${x - 6} ${y + 7}a6 5 0 0 1 12 0`} />
                        </g>
                    );
                })}
            </g>

            {/* Contacts that match rise and light up, back to front. */}
            {MATCHES.slice()
                .sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
                .map(([col, row], index) => {
                    const x = x0 + col * CELL + CELL / 2,
                        y = y0 + row * CELL + CELL / 2;
                    return (
                        <motion.g key={`${col}-${row}`} {...reveal(play, { opacity: 0, y: -14 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1.5 + index * 0.08 })}>
                            <Slab x0={x - 13} y0={y - 13} x1={x + 13} y1={y + 13} r={6} z0={8} z1={16} top="stroke-primary fill-background" />
                            <g transform={floorPlane(16)} className="stroke-primary">
                                <circle cx={x} cy={y - 3} r="3.5" />
                                <path d={`M${x - 6} ${y + 7}a6 5 0 0 1 12 0`} />
                            </g>
                        </motion.g>
                    );
                })}

            {/* The rules, then the count. */}
            {RULES.map((rule, index) => (
                <motion.g key={rule} {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.3 + index * 0.35 })}>
                    <Pill x={CX - 110} y={CY - 168 + index * 36} text={rule} />
                </motion.g>
            ))}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.3 })}>
                <Pill x={CX + 118} y={CY - 78} text="124 contacts match" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- Campaigns ---------- */

export function CampaignScene({ play }: { play: boolean }) {
    const [hx, hy] = [-60, -60];
    const sends = [
        {
            Icon: IconBrandWhatsapp,
            x: 110,
            y: hy,
            label: "WhatsApp · 614",
            wire: [
                [hx + 44, hy],
                [110 - TILE, hy],
            ] as [number, number][],
        },
        {
            Icon: IconMessage,
            x: hx,
            y: 110,
            label: "SMS fallback · 218",
            wire: [
                [hx, hy + 44],
                [hx, 110 - TILE],
            ] as [number, number][],
        },
    ];
    return (
        <Scene view={[CX - 250, CY - 290, 500, 375]} label="A rainy day promo scheduled for 11:00 going out to 614 people on WhatsApp and 218 by SMS.">
            {sends.map(({ wire, label }, index) => (
                <Wire key={label} points={wire} live play={play} delay={1.2 + index * 0.3} duration={0.9} />
            ))}
            <Hub x={hx} y={hy} />
            {sends.map(({ Icon, x, y, label }, index) => {
                const [px, py] = iso(x, y, 7);
                const at = 2 + index * 0.3;
                return (
                    <motion.g key={label} {...reveal(play, { y: 0 }, { y: -4 }, { ...SETTLE, delay: at })}>
                        <Tile x={x} y={y} Icon={Icon} />
                        <TileGlow x={x} y={y} play={play} delay={at} />
                        <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: at + 0.1 })}>
                            <Pill x={px} y={py - 44} text={label} tone="live" />
                        </motion.g>
                    </motion.g>
                );
            })}

            <motion.g {...reveal(play, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.2 })}>
                <Upright x={-160} y={hy} z={60} w={200} h={108}>
                    <Label x={14} y={24} className="text-[13px] font-semibold">
                        Rainy day promo
                    </Label>
                    <rect x="124" y="11" width="64" height="18" rx="9" className="fill-primary/10 stroke-none" />
                    <Label x={156} y={24} anchor="middle" className="fill-primary text-[10px] font-medium">
                        Scheduled
                    </Label>
                    <Label x={14} y={50} className="fill-muted-foreground text-[11.5px]">
                        Audience <tspan className="fill-foreground font-semibold">832</tspan>
                    </Label>
                    <Label x={104} y={50} className="fill-muted-foreground text-[11.5px]">
                        Est. <tspan className="fill-foreground font-semibold">GH₵ 96</tspan>
                    </Label>
                    <rect x="14" y="66" width="172" height="28" rx="8" className="fill-primary stroke-none" />
                    <Label x={100} y={84} anchor="middle" className="fill-primary-foreground text-[12px] font-medium">
                        Send at 11:00
                    </Label>
                </Upright>
            </motion.g>
        </Scene>
    );
}

/* ---------- QR codes ---------- */

const QR = 15; // modules a side
const MOD = 6;
const finder = (i: number, j: number) => (i < 6 && j < 6) || (i > QR - 7 && j < 6) || (i < 6 && j > QR - 7);
const MODULES = Array.from({ length: QR * QR }, (_, k) => [k % QR, Math.floor(k / QR)] as const).filter(([i, j]) => !finder(i, j) && (i * 31 + j * 17 + i * j * 7) % 11 < 5);

export function QrScene({ play }: { play: boolean }) {
    const [fx, fy] = [-90, 0];
    const half = (QR * MOD) / 2;
    const q0 = fx - half,
        r0 = fy - half;
    const [hx, hy] = [110, 0];
    const lid = iso(hx, hy, 26);
    return (
        <Scene view={[CX - 210, CY - 180, 430, 323]} label="A QR code on a front desk poster: each scan opens a chat that arrives in Culio already tagged.">
            <Wire
                points={[
                    [fx + 60, fy],
                    [hx - 40, hy],
                ]}
                live
                play={play}
                delay={1.6}
                duration={0.9}
                repeat
            />
            <Slab x0={fx - 60} y0={fy - 60} x1={fx + 60} y1={fy + 60} r={12} z0={0} z1={6} />
            <g transform={floorPlane(6)}>
                {MODULES.map(([i, j]) => (
                    <rect
                        key={`${i}-${j}`}
                        x={q0 + i * MOD + 0.6}
                        y={r0 + j * MOD + 0.6}
                        width={MOD - 1.2}
                        height={MOD - 1.2}
                        rx="0.8"
                        className="fill-foreground/55 stroke-none"
                    />
                ))}
                {[
                    [0, 0],
                    [QR - 5, 0],
                    [0, QR - 5],
                ].map(([i, j]) => (
                    <g key={`${i}-${j}`}>
                        <rect
                            x={q0 + i * MOD + 0.7}
                            y={r0 + j * MOD + 0.7}
                            width={MOD * 5 - 1.4}
                            height={MOD * 5 - 1.4}
                            rx="4"
                            strokeWidth="1.4"
                            className="stroke-foreground/70"
                        />
                        <rect x={q0 + (i + 1.5) * MOD} y={r0 + (j + 1.5) * MOD} width={MOD * 2} height={MOD * 2} rx="2" className="fill-foreground/70 stroke-none" />
                    </g>
                ))}
                {/* The scan sweeps the code. */}
                {play && (
                    <motion.line
                        x1={q0 - 6}
                        x2={q0 + QR * MOD + 6}
                        strokeWidth="2"
                        className="stroke-primary"
                        initial={{ y1: r0, y2: r0, opacity: 0 }}
                        animate={{
                            y1: [r0, r0 + QR * MOD],
                            y2: [r0, r0 + QR * MOD],
                            opacity: [0, 1, 1, 0],
                        }}
                        transition={{
                            duration: 1.2,
                            delay: 0.3,
                            ease: "easeInOut",
                            repeat: Infinity,
                            repeatDelay: 1.3,
                        }}
                    />
                )}
            </g>
            <Hub x={hx} y={hy} half={40} />

            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.4 })}>
                <Pill x={lid[0] + 30} y={lid[1] - 96} text="New chat · Front desk poster" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 2.7 })}>
                <Pill x={lid[0] + 30} y={lid[1] - 60} text="23 leads this week" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- Analytics ---------- */

const BARS = [42, 58, 50, 72, 64, 90, 108];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BAR = 11; // half a column's footprint
const STEP = 25; // world units between columns, along the screen's left-to-right diagonal

export function AnalyticsScene({ play }: { play: boolean }) {
    // Columns stand on the (t, -t) diagonal, so they sit side by side across the screen at one depth.
    const spots = BARS.map((_, index) => (index - (BARS.length - 1) / 2) * STEP);
    const last = BARS.length - 1;
    const tip = iso(spots[last], -spots[last], BARS[last]);
    const [, floorY] = iso(0, 0, 0);
    return (
        <Scene view={[CX - 215, CY - 220, 430, 323]} label="A week of bookings as columns, rising to 47 this week, 18% up on last week.">
            {BARS.map((height, index) => {
                const t = spots[index];
                const [x] = iso(t, -t, 0);
                return (
                    <g key={index}>
                        <g transform={floorPlane(0)}>
                            <rect x={t - BAR - 5} y={-t - BAR - 5} width={(BAR + 5) * 2} height={(BAR + 5) * 2} rx="6" strokeDasharray="2 3" className="stroke-foreground/20" />
                        </g>
                        <motion.g {...reveal(play, { opacity: 0, y: 24 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.3 + index * 0.1 })}>
                            <Slab
                                x0={t - BAR}
                                y0={-t - BAR}
                                x1={t + BAR}
                                y1={-t + BAR}
                                r={5}
                                z0={0}
                                z1={height}
                                top={index === last ? "stroke-primary fill-primary/15" : undefined}
                            />
                        </motion.g>
                        <text
                            x={x}
                            y={floorY + 36}
                            textAnchor="middle"
                            className={cn("stroke-none text-[11px]", index === last ? "fill-primary font-semibold" : "fill-muted-foreground")}
                        >
                            {DAYS[index]}
                        </text>
                    </g>
                );
            })}
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1.2 })}>
                <path d={`M${tip[0]} ${tip[1] - 14}V${tip[1] - 30}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={tip[0] - 20} y={tip[1] - 42} text="+18% vs last week" tone="live" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 1.4 })}>
                <Pill x={CX - 110} y={CY - 150} text="47 bookings this week" />
            </motion.g>
        </Scene>
    );
}
