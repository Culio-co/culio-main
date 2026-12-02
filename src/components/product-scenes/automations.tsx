"use client";

import { CX, CY, floorPlane, iso, line, type Pt } from "@/components/hero-scene/geometry";
import { Slab } from "@/components/hero-scene/parts";
import { Float, Pill, reveal, Scene, SETTLE } from "@/components/how-it-works/scenes";
import {
    IconBolt,
    IconBrandWhatsapp,
    IconCake,
    IconCalendarTime,
    IconHeartHandshake,
    IconHourglass,
    IconMagnet,
    IconMessageQuestion,
    IconMoon,
    IconPlus,
    IconReceipt,
    IconRefresh,
    IconStar,
    IconTag,
    IconUsersPlus,
    type TablerIcon,
} from "@tabler/icons-react";
import { motion } from "motion/react";

/*
 * The Automations product page's How it works scenes, drawn with the home page's
 * isometric hairline kit. Each takes `play`: true runs its little story from the
 * start, false shows the finished frame.
 */

/* ---------- Shared pieces ---------- */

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

/** Motion props for a pill that rises into place. */
const rise = (play: boolean, delay: number) => reveal(play, { opacity: 0, y: 6 }, { opacity: 1, y: 0 }, { ...SETTLE, delay });

/* ---------- 1. Pick a ready-made flow ---------- */

const FLOWS: TablerIcon[] = [
    IconMagnet, // lead capture
    IconMessageQuestion, // enquiry follow-up
    IconRefresh, // winback
    IconCalendarTime, // appointment reminder
    IconStar, // review request
    IconUsersPlus, // referral
    IconCake, // birthday offer
    IconReceipt, // payment reminder
    IconHeartHandshake, // post-service follow-up
];
const BOARD: Pt = [-10, 0];
const SPACING = 64;
const FLOW_HALF = 24;
const BOARD_Z = 10;
const WINBACK = 2;
// The highlight browses along the back row before settling on the winback.
const BROWSE = [0, 1, 2];
const BROWSE_AT = 1;
const BROWSE_SECONDS = 1.1;
const PICKED = BROWSE_AT + BROWSE_SECONDS;

const flowAt = (index: number): Pt => [BOARD[0] + ((index % 3) - 1) * SPACING, BOARD[1] + (Math.floor(index / 3) - 1) * SPACING];

export function FlowLibraryScene({ play }: { play: boolean }) {
    const half = SPACING + FLOW_HALF + 16;
    const [wx, wy] = flowAt(WINBACK);
    const lid = iso(wx, wy, BOARD_Z + 8 + 10);
    const blank: Pt = [150, 36];
    const blankAt = iso(blank[0], blank[1], 0);
    const corner = iso(BOARD[0] - half, BOARD[1] - half, BOARD_Z);
    return (
        <Scene
            view={[CX - 235, CY - 160, 490, 300]}
            label="Nine ready-made flows laid out as tiles: a highlight moves along them and lifts the winback flow, beside an empty slot for building from blank."
        >
            <Slab x0={BOARD[0] - half} y0={BOARD[1] - half} x1={BOARD[0] + half} y1={BOARD[1] + half} r={18} z0={0} z1={BOARD_Z} />
            {FLOWS.map((Icon, index) => {
                const [x, y] = flowAt(index);
                const picked = index === WINBACK;
                const order = (index % 3) + Math.floor(index / 3);
                return (
                    <motion.g key={index} {...reveal(play, { opacity: 0, y: -12 }, { opacity: 1, y: 0 }, { ...SETTLE, delay: 0.15 + order * 0.09 })}>
                        <motion.g {...(picked ? reveal(play, { y: 0 }, { y: -10 }, { ...SETTLE, delay: PICKED }) : {})}>
                            <LidTile x={x} y={y} z={BOARD_Z} half={FLOW_HALF} Icon={Icon} play={play} glow={picked ? PICKED : undefined} />
                        </motion.g>
                    </motion.g>
                );
            })}

            {/* A highlight browsing the back row, handing over to the lifted winback tile. */}
            {play && (
                <g transform={floorPlane(BOARD_Z + 8)}>
                    <motion.rect
                        width={FLOW_HALF * 2}
                        height={FLOW_HALF * 2}
                        rx="9"
                        strokeWidth="1.5"
                        className="stroke-primary"
                        initial={{ opacity: 0, x: flowAt(BROWSE[0])[0] - FLOW_HALF, y: flowAt(BROWSE[0])[1] - FLOW_HALF }}
                        animate={{
                            opacity: [0, 1, 1, 1, 0],
                            x: [...BROWSE, WINBACK].map((index) => flowAt(index)[0] - FLOW_HALF).concat(flowAt(WINBACK)[0] - FLOW_HALF),
                            y: [...BROWSE, WINBACK].map((index) => flowAt(index)[1] - FLOW_HALF).concat(flowAt(WINBACK)[1] - FLOW_HALF),
                        }}
                        transition={{ duration: BROWSE_SECONDS + 0.2, delay: BROWSE_AT, ease: "easeInOut", times: [0, 0.35, 0.7, 0.9, 1] }}
                    />
                </g>
            )}

            {/* Or start from blank. */}
            <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.4, delay: 0.9 })}>
                <g transform={floorPlane(0)}>
                    <rect x={blank[0] - FLOW_HALF} y={blank[1] - FLOW_HALF} width={FLOW_HALF * 2} height={FLOW_HALF * 2} rx="9" strokeDasharray="3 3" className="stroke-foreground/45" />
                    <g transform={`translate(${blank[0] - 11} ${blank[1] - 11})`}>
                        <IconPlus size={22} stroke={1.25} className="text-foreground opacity-55" />
                    </g>
                </g>
            </motion.g>
            <motion.g {...rise(play, 1)}>
                <Pill x={blankAt[0] + 92} y={blankAt[1] + 6} text="Or start blank" tone="muted" />
            </motion.g>

            <motion.g {...rise(play, 0.5)}>
                <Pill x={corner[0] - 40} y={corner[1] - 10} text="9 ready-made flows" />
            </motion.g>
            <motion.g {...rise(play, PICKED + 0.2)}>
                <path d={`M${lid[0]} ${lid[1] - 12}V${lid[1] - 58}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={lid[0] + 24} y={lid[1] - 70} text="Winback · inactive 60 days" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 2. Set the timing ---------- */

const DIAL = 112; // the hour ring's radius
const DIAL_Z = 8;
const QUIET: [number, number] = [21, 32]; // 21:00 to 08:00 the next morning
const DUE = 22; // the flow's next message comes due at 22:00
const HOLD_AT = 1.1;
const HOLD_SECONDS = 1.6;

/** A point on the dial at hour h (00:00 at the top, running clockwise on screen) and radius r. */
function onDial(h: number, r: number): Pt {
    const a = (h / 24) * Math.PI * 2;
    return [(r * (Math.sin(a) - Math.cos(a))) / Math.SQRT2, (-r * (Math.sin(a) + Math.cos(a))) / Math.SQRT2];
}

/** An arc of the dial from hour a to hour b. */
function dialArc(a: number, b: number, r: number, steps = 32): Pt[] {
    return Array.from({ length: steps + 1 }, (_, i) => onDial(a + ((b - a) * i) / steps, r));
}

const svgPath = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");

export function TimingScene({ play }: { play: boolean }) {
    const disc = DIAL + 14;
    const band: [number, number] = [DIAL - 34, DIAL - 14];
    const track = DIAL - 24;
    const sweep = Array.from({ length: 21 }, (_, i) => DUE + ((QUIET[1] - DUE) * i) / 20);
    const handTip = (h: number) => onDial(h, DIAL - 44);
    const [tx, ty] = onDial(QUIET[1], track);
    const token = iso(tx, ty, DIAL_Z);
    const moon = onDial((QUIET[0] + QUIET[1]) / 2, DIAL - 58);
    const sent = HOLD_AT + HOLD_SECONDS;
    return (
        <Scene
            view={[CX - 305, CY - 160, 560, 300]}
            label="A 24-hour dial with quiet hours from 21:00 to 08:00: a message due at 22:00 is held, then goes out at 08:00. Beside it, the flow's settings: wait 2 days, quiet hours, re-entry off."
        >
            <Slab x0={-disc} y0={-disc} x1={disc} y1={disc} r={disc} z0={0} z1={DIAL_Z} />
            <g transform={floorPlane(DIAL_Z)}>
                <circle r={DIAL} className="stroke-foreground/25" />
                {Array.from({ length: 24 }, (_, h) => {
                    const major = h % 6 === 0;
                    return <path key={h} d={svgPath([onDial(h, DIAL - (major ? 12 : 6)), onDial(h, DIAL)])} className={major ? "stroke-foreground/60" : "stroke-foreground/30"} />;
                })}

                {/* Quiet hours: a shaded band from 21:00 round to 08:00. */}
                <motion.path
                    d={`${svgPath([...dialArc(QUIET[0], QUIET[1], band[1]), ...dialArc(QUIET[1], QUIET[0], band[0])])}Z`}
                    className="fill-muted stroke-foreground/30"
                    {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.5, delay: 0.55 })}
                />
                <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.5, delay: 0.65 })}>
                    <g transform={`translate(${moon[0] - 11} ${moon[1] - 11})`}>
                        <IconMoon size={22} stroke={1.25} className="text-foreground opacity-55" />
                    </g>
                </motion.g>

                {/* The hand: it starts at 22:00, inside quiet hours, and is held round to 08:00. */}
                {play ? (
                    <>
                        <motion.line
                            x1="0"
                            y1="0"
                            strokeWidth="1.3"
                            className="stroke-foreground/60"
                            initial={{ x2: handTip(DUE)[0], y2: handTip(DUE)[1] }}
                            animate={{ x2: sweep.map((h) => handTip(h)[0]), y2: sweep.map((h) => handTip(h)[1]) }}
                            transition={{ duration: HOLD_SECONDS, delay: HOLD_AT, ease: "easeInOut" }}
                        />
                        <motion.circle
                            r="6.5"
                            strokeWidth="1.5"
                            className="fill-background stroke-primary"
                            initial={{ cx: onDial(DUE, track)[0], cy: onDial(DUE, track)[1], opacity: 0 }}
                            animate={{ cx: sweep.map((h) => onDial(h, track)[0]), cy: sweep.map((h) => onDial(h, track)[1]), opacity: 1 }}
                            transition={{ cx: { duration: HOLD_SECONDS, delay: HOLD_AT, ease: "easeInOut" }, cy: { duration: HOLD_SECONDS, delay: HOLD_AT, ease: "easeInOut" }, opacity: { duration: 0.3, delay: 0.85 } }}
                        />
                        <motion.circle
                            cx={tx}
                            cy={ty}
                            r="6.5"
                            className="stroke-primary"
                            initial={{ opacity: 0, scale: 1 }}
                            animate={{ opacity: [0, 1, 0], scale: [1, 1, 2.2] }}
                            transition={{ duration: 0.8, delay: sent, ease: "easeOut" }}
                        />
                    </>
                ) : (
                    <path d={svgPath([[0, 0], handTip(QUIET[1])])} strokeWidth="1.3" className="stroke-foreground/60" />
                )}
                <motion.circle cx={tx} cy={ty} r="6.5" className="fill-primary stroke-primary" {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.25, delay: sent })} />
                <circle r="3.5" className="fill-foreground/60 stroke-none" />
            </g>

            {/* The hours, in screen space so they stay legible. */}
            {[0, 6, 12, 18].map((h) => {
                const [x, y] = iso(...onDial(h, DIAL + 24), DIAL_Z);
                const drop = h === 12 ? 12 : h === 0 ? -2 : 0; // clear the disc's front edge
                return (
                    <Float key={h} x={x} y={y + drop}>
                        <text x={x} y={y + drop + 4} textAnchor="middle" className="fill-muted-foreground stroke-none text-[11px]">
                            {String(h).padStart(2, "0")}:00
                        </text>
                    </Float>
                );
            })}

            {/* The flow's timing settings. */}
            {["Wait 2 days", "Quiet hours 21:00–08:00", "Re-entry off"].map((setting, index) => (
                <motion.g key={setting} {...rise(play, 0.25 + index * 0.25)}>
                    <Pill x={CX - 205} y={CY - 128 + index * 36} text={setting} />
                </motion.g>
            ))}

            {play && (
                <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: HOLD_SECONDS + 0.1, delay: HOLD_AT, times: [0, 0.15, 0.85, 1] }}>
                    <Pill x={token[0] + 92} y={token[1] + 40} text="Held for quiet hours" tone="muted" />
                </motion.g>
            )}
            <motion.g {...rise(play, sent + 0.1)}>
                <Pill x={token[0] + 92} y={token[1] + 40} text="Sends at 08:00" tone="live" />
            </motion.g>
        </Scene>
    );
}

/* ---------- 3. Publish ---------- */

const NODES: { Icon: TablerIcon; x: number }[] = [
    { Icon: IconBolt, x: -110 },
    { Icon: IconBrandWhatsapp, x: -40 },
    { Icon: IconHourglass, x: 30 },
    { Icon: IconTag, x: 100 }, // added in the edit
];
const NODE_Y = -30;
const NODE_HALF = 22;
const DECK_Z = 8;
const SWITCH: Pt = [-135, 95]; // the knob's off position
const SWITCH_TRAVEL = 50;
const ON_AT = 0.4;
const EDIT_AT = 2;

export function PublishScene({ play }: { play: boolean }) {
    const traces = NODES.slice(0, -1).map(({ x }, index): Pt[] => [
        [x + NODE_HALF, NODE_Y],
        [NODES[index + 1].x - NODE_HALF, NODE_Y],
    ]);
    const lightAt = (index: number) => (index < 2 ? ON_AT + 0.5 + index * 0.35 : EDIT_AT + 0.45);
    const [kx, ky] = SWITCH;
    const shift = iso(kx + SWITCH_TRAVEL, ky, 0);
    const from = iso(kx, ky, 0);
    const knob = { x: shift[0] - from[0], y: shift[1] - from[1] };
    const switchTop = iso(kx + SWITCH_TRAVEL / 2, ky - 25, 10);
    const newNode = iso(NODES[3].x, NODE_Y, DECK_Z + 8);
    const v1 = { x: CX + 40, y: CY - 112 };
    return (
        <Scene
            view={[CX - 270, CY - 165, 500, 300]}
            label="A winback flow is switched on and its steps light up as version 1. An edit adds a tag step, and it publishes as version 2."
        >
            {/* The flow on its deck. */}
            <Slab x0={-150} y0={NODE_Y - 44} x1={140} y1={NODE_Y + 44} r={16} z0={0} z1={DECK_Z} />
            {traces.map((points, index) => {
                const d = line(points.map(([x, y]) => iso(x, y, DECK_Z)));
                const added = index === traces.length - 1;
                return (
                    <motion.g key={index} {...(added ? reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: EDIT_AT + 0.3 }) : {})}>
                        <path d={d} strokeWidth="1.2" className="stroke-foreground/35" />
                        <motion.path d={d} strokeWidth="3" className="stroke-[color-mix(in_oklab,var(--primary)_70%,var(--background))]" {...reveal(play, { pathLength: 0 }, { pathLength: 1 }, { duration: 0.4, ease: "easeOut", delay: lightAt(index) })} />
                    </motion.g>
                );
            })}
            {NODES.map(({ Icon, x }, index) => {
                const added = index === NODES.length - 1;
                const node = <LidTile x={x} y={NODE_Y} z={DECK_Z} half={NODE_HALF} Icon={Icon} play={play} glow={added ? EDIT_AT + 0.35 : undefined} />;
                return added ? (
                    <motion.g key={index} {...reveal(play, { opacity: 0, y: -60 }, { opacity: 1, y: 0 }, { type: "spring", bounce: 0.15, visualDuration: 0.6, delay: EDIT_AT })}>
                        {node}
                    </motion.g>
                ) : (
                    <g key={index}>{node}</g>
                );
            })}

            {/* The switch: the knob slides across and the track lights. */}
            <Slab x0={kx - 25} y0={ky - 25} x1={kx + SWITCH_TRAVEL + 25} y1={ky + 25} r={25} z0={0} z1={10} />
            <g transform={floorPlane(10)}>
                <motion.rect
                    x={kx - 25}
                    y={ky - 25}
                    width={SWITCH_TRAVEL + 50}
                    height="50"
                    rx="25"
                    strokeWidth="1.5"
                    className="fill-primary/15 stroke-primary"
                    {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: ON_AT + 0.2 })}
                />
            </g>
            <motion.g {...reveal(play, { x: 0, y: 0 }, knob, { ...SETTLE, delay: ON_AT })}>
                <Slab x0={kx - 18} y0={ky - 18} x1={kx + 18} y1={ky + 18} r={18} z0={10} z1={22} top="stroke-primary" />
            </motion.g>
            <motion.g {...rise(play, ON_AT + 0.3)}>
                <Pill x={switchTop[0] - 60} y={switchTop[1] - 40} text="On" tone="live" />
            </motion.g>

            {/* Versions: v1 goes live, then the edit publishes as v2. */}
            {play && (
                <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: EDIT_AT + 0.6 - (ON_AT + 0.5), delay: ON_AT + 0.5, times: [0, 0.1, 0.85, 1] }}>
                    <Pill x={v1.x} y={v1.y} text="v1 · Live" tone="live" />
                </motion.g>
            )}
            <motion.g {...reveal(play, { opacity: 0 }, { opacity: 1 }, { duration: 0.3, delay: EDIT_AT + 0.55 })}>
                <Pill x={v1.x} y={v1.y} text="v1" tone="muted" />
                <path d={`M${v1.x + 22} ${v1.y}H${v1.x + 44}`} strokeDasharray="2 2" className="stroke-foreground/40" />
            </motion.g>
            <motion.g {...reveal(play, { opacity: 0, x: -8 }, { opacity: 1, x: 0 }, { ...SETTLE, delay: EDIT_AT + 0.7 })}>
                <Pill x={v1.x + 90} y={v1.y} text="v2 · Live" tone="live" />
            </motion.g>
            <motion.g {...rise(play, EDIT_AT + 0.2)}>
                <path d={`M${newNode[0]} ${newNode[1] - 12}V${newNode[1] - 34}`} strokeDasharray="2 2" className="stroke-[color-mix(in_oklab,var(--primary)_60%,var(--background))]" />
                <Pill x={newNode[0] + 30} y={newNode[1] - 46} text="Edit: add tag" />
            </motion.g>
        </Scene>
    );
}

export const automationsScenes = [FlowLibraryScene, TimingScene, PublishScene] as const;
