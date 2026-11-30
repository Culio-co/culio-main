"use client";

import { CARD_H, CARD_W, CardBody } from "@/components/hero-scene/card";
import { CX, CY, floorPlane, frontPlane, hull, iso, line, rounded, VIEW, type Pt } from "@/components/hero-scene/geometry";
import { CHANNEL_IDS, CHANNELS, PLINTH, story, TILE, type ChannelId, type HeroGoal } from "@/components/hero-scene/story";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

export type { HeroGoal };

/*
 * Hairline isometric scene: the Culio hub on a floor grid, piped to its
 * channels, with a stack of cards floating above it. Each step of the goal's
 * story sends a message along one pipe (out to a channel, or back in to the
 * hub), the far end answers with a pulse, and the card for that step comes to
 * the front and plays out.
 */

const EASE = [0.32, 0.72, 0, 1] as const;
const STEP_SECONDS = 4.4;
const TRAVEL = 1; // seconds a message takes along its pipe

// The card stack floats in an upright plane above the hub.
const PLANE_Y = 10;
const CARD_U = PLANE_Y - CARD_W / 2;
const CARD_BOTTOM = 104;
// Screen offsets for the front card, the one waiting behind it, and the one leaving.
const SLOTS = [
    { x: 0, y: 0, opacity: 1 },
    { x: 26, y: -40, opacity: 0.9 },
    { x: 52, y: -80, opacity: 0 },
];
// The hub: a plinth the pipes leave from, three slabs, and a lid carrying the Culio mark.
const PLINTH_TOP = 5;
const HUB = 70;
const LEVELS = [PLINTH_TOP, PLINTH_TOP + 20, PLINTH_TOP + 40];
const LID_Z = PLINTH_TOP + 54;

// The Culio mark, from public/assets/culio-logo-icon.svg (80 × 80); its sunburst is centred on (40.02, 40.41).
const MARK = [
    "M46.1926 17.2646L41.473 16L37.4957 30.8435L33.905 17.4427L29.1852 18.7073L33.0648 33.1859L23.4017 23.5228L19.9466 26.9778L30.5459 37.5772L17.3462 34.0403L16.0815 38.7599L30.5039 42.6244C30.3388 41.9122 30.2514 41.1701 30.2514 40.4077C30.2514 35.0105 34.6266 30.6353 40.0238 30.6353C45.4209 30.6353 49.7961 35.0105 49.7961 40.4077C49.7961 41.1652 49.7098 41.9027 49.5468 42.6107L62.654 46.1228L63.9186 41.4032L49.4389 37.5233L62.6395 33.9862L61.3748 29.2666L46.8957 33.1462L56.5589 23.4831L53.1038 20.0281L42.6515 30.4804L46.1926 17.2646Z",
    "M49.533 42.6657C49.1283 44.3764 48.274 45.9133 47.1019 47.1446L56.5975 56.6403L60.0525 53.1853L49.533 42.6657Z",
    "M47.006 47.2439C45.8197 48.4555 44.3205 49.3597 42.6393 49.8257L46.0946 62.7209L50.8142 61.4562L47.006 47.2439Z",
    "M42.463 49.8729C41.683 50.0734 40.8655 50.1799 40.023 50.1799C39.1203 50.1799 38.2462 50.0575 37.4164 49.8285L33.958 62.7354L38.6776 64L42.463 49.8729Z",
    "M37.2496 49.7809C35.594 49.2917 34.1215 48.376 32.9594 47.1609L23.4404 56.6799L26.8955 60.135L37.2496 49.7809Z",
    "M32.881 47.0768C31.7388 45.854 30.9069 44.3376 30.5109 42.6533L17.3608 46.1769L18.6254 50.8965L32.881 47.0768Z",
];

// Painted back to front: farther tiles (smaller x + y) first.
const TILE_ORDER = CHANNEL_IDS.slice().sort((a, b) => CHANNELS[a].x + CHANNELS[a].y - (CHANNELS[b].x + CHANNELS[b].y));
/** Where a connection's two port dots sit: just off the plinth and just off the tile, on the floor. */
function ports(id: ChannelId): [number, number][] {
    const pipe = CHANNELS[id].pipe;
    const step = ([x, y]: [number, number], [nx, ny]: [number, number]): [number, number] => [x + Math.sign(nx - x) * 6, y + Math.sign(ny - y) * 6];
    return [step(pipe[0], pipe[1]), step(pipe[pipe.length - 1], pipe[pipe.length - 2])];
}

/**
 * A connection's route on the floor, sampled densely in screen space: the pipe's
 * world polyline with each turn rounded (a quadratic through the corner, which
 * stays true under the isometric projection).
 */
function route(id: ChannelId, radius = 16): Pt[] {
    // Start and end at the port dots, so each wire finishes under its port instead of running past it.
    const [start, end] = ports(id);
    const pipe = CHANNELS[id].pipe;
    const pts: [number, number][] = [start, ...pipe.slice(1, -1), end];
    const out: Pt[] = [iso(pts[0][0], pts[0][1], 0)];
    for (let i = 1; i < pts.length - 1; i++) {
        const [px, py] = pts[i - 1], [cx, cy] = pts[i], [nx, ny] = pts[i + 1];
        const r = Math.min(radius, Math.hypot(cx - px, cy - py) / 2, Math.hypot(nx - cx, ny - cy) / 2);
        const a = [cx - Math.sign(cx - px) * r, cy - Math.sign(cy - py) * r];
        const b = [cx + Math.sign(nx - cx) * r, cy + Math.sign(ny - cy) * r];
        for (let k = 0; k <= 8; k++) {
            const t = k / 8, u = 1 - t;
            out.push(iso(u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1], 0));
        }
    }
    const last = pts[pts.length - 1];
    out.push(iso(last[0], last[1], 0));
    return out;
}
const PIPES = Object.fromEntries(CHANNEL_IDS.map((id) => [id, route(id)])) as Record<ChannelId, Pt[]>;


/** A rounded slab standing from z0 to z1: silhouette, top face, and one crease just inside the lid. */
function Slab({ x0, y0, x1, y1, r, z0, z1, top }: { x0: number; y0: number; x1: number; y1: number; r: number; z0: number; z1: number; top?: string }) {
    const ring = rounded(x0, y0, x1, y1, r);
    const shell = `${line(hull([...ring.map(([x, y]) => iso(x, y, z0)), ...ring.map(([x, y]) => iso(x, y, z1))]))}Z`;
    return (
        <>
            <path d={shell} className="fill-background stroke-foreground/45" />
            <g transform={floorPlane(z1)}>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={r} className={cn("fill-background stroke-foreground/45 transition-colors duration-500", top)} />
                <rect x={x0 + 3.5} y={y0 + 3.5} width={x1 - x0 - 7} height={y1 - y0 - 7} rx={r - 3.5} className="stroke-foreground/10" />
            </g>
        </>
    );
}

function subscribeToVisibility(callback: () => void) {
    document.addEventListener("visibilitychange", callback);
    return () => document.removeEventListener("visibilitychange", callback);
}

/** Where a label's pill goes: sized to its text, and kept inside the drawing's box. */
function pillFor(x: number, textWidth: number) {
    const width = textWidth + 30;
    return { width, cx: Math.min(Math.max(x, VIEW.x + width / 2 + 4), VIEW.x + VIEW.w - width / 2 - 4) };
}

/** A pill naming a channel. It renders from an estimate of its text width, then fits itself to the measured one. */
function ChannelLabel({ x, y, name, detail, live }: { x: number; y: number; name: string; detail: string; live: boolean }) {
    const pillRef = useRef<SVGRectElement>(null);
    const textRef = useRef<SVGTextElement>(null);
    const estimate = pillFor(x, (name.length + detail.length + 3) * 6.6);
    useLayoutEffect(() => {
        const pill = pillRef.current, text = textRef.current;
        const measured = text?.getComputedTextLength();
        if (!pill || !text || !measured) return;
        const { width, cx } = pillFor(x, measured);
        pill.setAttribute("x", String(cx - width / 2));
        pill.setAttribute("width", String(width));
        text.setAttribute("x", String(cx));
    }, [x, name, detail]);
    return (
        <>
            <rect ref={pillRef} x={estimate.cx - estimate.width / 2} y={y - 34} width={estimate.width} height="28" rx="14" className={cn("fill-background", live ? "stroke-primary" : "stroke-foreground/40")} />
            <text ref={textRef} x={estimate.cx} y={y - 15.5} textAnchor="middle" className="fill-foreground stroke-none text-[12.5px] font-semibold">
                {name}
                <tspan className="fill-muted-foreground font-normal"> · {detail}</tspan>
            </text>
        </>
    );
}

export interface HeroIllustrationProps {
    goal: HeroGoal;
    /** The business name the visitor typed, or the sample name. */
    business: string;
}

export function HeroIllustration({ goal, business }: HeroIllustrationProps) {
    const root = useRef<HTMLDivElement>(null);
    const id = useId().replace(/:/g, "");
    const inView = useInView(root, { amount: 0.2 });
    const seen = useInView(root, { amount: 0.3, once: true });
    const reduced = useReducedMotion() ?? false;
    const visible = useSyncExternalStore(subscribeToVisibility, () => document.visibilityState === "visible", () => false);
    const built = seen || reduced;
    const playing = built && inView && visible && !reduced;

    const name = business.length > 20 ? `${business.slice(0, 19)}…` : business;
    const cards = story(goal, name);
    const [{ step, forGoal }, setStep] = useState({ step: 0, forGoal: goal });
    // A new goal starts its story from the first card.
    const current = forGoal === goal ? step : 0;
    if (forGoal !== goal) setStep({ step: 0, forGoal: goal });
    const [hovered, setHovered] = useState<ChannelId | null>(null);

    useEffect(() => {
        if (!playing) return;
        const timer = setInterval(() => setStep((s) => ({ ...s, step: (s.step + 1) % 3 })), STEP_SECONDS * 1000);
        return () => clearInterval(timer);
    }, [playing, goal]);

    const card = cards[current];
    const active = card.channel;
    const run = `${goal}-${current}`;
    const slotOf = (i: number) => (i - current + 3) % 3;
    const order = [0, 1, 2].sort((a, b) => slotOf(b) - slotOf(a));

    const labelFor = hovered ?? active;
    const label = CHANNELS[labelFor];
    // Above the tile and nudged away from the hub, so the label never sits on its own pipe.
    const [tx, ty] = iso(label.x, label.y, 0);
    const lx = tx + Math.sign(tx - CX) * 34;
    const ly = ty - (labelFor === active ? 50 : 44);
    const labelText = hovered && hovered !== active ? "Connected" : card.tag;

    // The build-in on first view: hub, then pipes, then tiles, then cards.
    const rise = (delay: number, from = 16) =>
        reduced ? {} : { initial: { opacity: 0, y: from }, animate: built ? { opacity: 1, y: 0 } : { opacity: 0, y: from }, transition: { duration: 0.7, ease: EASE, delay } };

    return (
        <div
            ref={root}
            role="img"
            aria-label={`Culio's hub piped to WhatsApp, SMS, Instagram, a website, QR codes and a calendar. Cards above it show a ${goal.toLowerCase()} campaign going out, the customer replying, and a booking landing on the calendar.`}
            className="relative size-full"
        >
            <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" aria-hidden="true" className="block size-full overflow-visible">
                <defs>
                    <radialGradient id={`${id}-fade`} cx={CX} cy={CY + 20} r="380" gradientUnits="userSpaceOnUse">
                        <stop offset="0.35" stopColor="white" />
                        <stop offset="1" stopColor="black" />
                    </radialGradient>
                    <mask id={`${id}-floor`} maskUnits="userSpaceOnUse" x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h}>
                        <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill={`url(#${id}-fade)`} />
                    </mask>
                </defs>

                {/* Floor grid */}
                <motion.g
                    mask={`url(#${id}-floor)`}
                    className="stroke-border"
                    strokeDasharray="2 4"
                    {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: built ? 1 : 0 }, transition: { duration: 1 } })}
                >
                    {Array.from({ length: 19 }, (_, i) => -360 + i * 40).map((k) => (
                        <path key={k} d={`${line([iso(k, -360, 0), iso(k, 360, 0)])}${line([iso(-360, k, 0), iso(360, k, 0)])}`} />
                    ))}
                </motion.g>

                {/* Connections: one hairline each. The live one becomes a soft 3px wire with a faint depth line under it,
                    and a bright segment runs along it in the direction the message travels. */}
                {CHANNEL_IDS.map((key, index) => {
                    const d = line(PIPES[key]);
                    const on = key === active;
                    const lit = key === hovered;
                    const draw = reduced ? {} : { initial: { pathLength: 0 }, animate: { pathLength: built ? 1 : 0 }, transition: { duration: 0.8, ease: EASE, delay: 0.35 + index * 0.07 } };
                    return (
                        <g key={key}>
                            {on && <path d={d} transform="translate(0 3)" strokeWidth="1" className="stroke-primary/20" />}
                            <motion.path
                                d={d}
                                strokeWidth={on ? 3 : 1.2}
                                className={cn("transition-colors duration-500", on ? "stroke-primary/45" : lit ? "stroke-foreground/70" : "stroke-foreground/35")}
                                {...draw}
                            />
                            {on && playing && (
                                <motion.path
                                    key={run}
                                    d={line(card.flow === "out" ? PIPES[key] : PIPES[key].slice().reverse())}
                                    strokeWidth="3"
                                    className="stroke-primary"
                                    initial={{ pathLength: 0.2, pathOffset: -0.2, opacity: 0 }}
                                    animate={{ pathOffset: [-0.2, 1], opacity: [0, 1, 1, 0] }}
                                    transition={{
                                        pathOffset: { duration: TRAVEL, ease: [0.45, 0, 0.25, 1], delay: 0.15, repeat: Infinity, repeatDelay: 0.7 },
                                        opacity: { duration: TRAVEL, times: [0, 0.12, 0.85, 1], delay: 0.15, repeat: Infinity, repeatDelay: 0.7 },
                                    }}
                                />
                            )}
                        </g>
                    );
                })}
                {/* Port dots at both ends of every connection. */}
                {CHANNEL_IDS.map((key) => (
                    <motion.g key={key} transform={floorPlane(0)} {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: built ? 1 : 0 }, transition: { duration: 0.4, delay: 0.9 } })}>
                        {/* Opaque, so each wire and its depth line end cleanly underneath. */}
                        {ports(key).map(([x, y], i) => (
                            <circle
                                key={i}
                                cx={x}
                                cy={y}
                                r="5"
                                strokeWidth="1.2"
                                className={cn(
                                    "transition-colors duration-500",
                                    key === active ? "fill-primary stroke-primary" : "fill-background stroke-foreground/50",
                                )}
                            />
                        ))}
                    </motion.g>
                ))}

                {/* Channel tiles; the live one lifts off its port. */}
                {TILE_ORDER.map((key, index) => {
                    const { x, y, Icon } = CHANNELS[key];
                    const on = key === active;
                    const lit = key === hovered;
                    return (
                        <motion.g key={key} {...rise(0.6 + index * 0.07)}>
                            <g className="cursor-default" onPointerEnter={() => setHovered(key)} onPointerLeave={() => setHovered((h) => (h === key ? null : h))}>
                                <g transform={floorPlane(0)}>
                                    <rect
                                        x={x - TILE - 4}
                                        y={y - TILE - 4}
                                        width={TILE * 2 + 8}
                                        height={TILE * 2 + 8}
                                        rx="16"
                                        strokeDasharray="2 3"
                                        className={cn("transition-colors duration-500", on ? "stroke-primary/50" : "stroke-transparent")}
                                    />
                                </g>
                                <motion.g initial={false} animate={{ y: on ? -6 : lit ? -3 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}>
                                    <Slab x0={x - TILE} y0={y - TILE} x1={x + TILE} y1={y + TILE} r={12} z0={0} z1={8} top={on ? "stroke-primary" : lit ? "stroke-foreground/70" : undefined} />
                                    <g transform={floorPlane(8)}>
                                        <g transform={`translate(${x - 15} ${y - 15})`}>
                                            <Icon size={30} stroke={1.2} className={cn("transition-colors duration-500", on ? "text-primary" : lit ? "text-foreground" : "text-foreground/55")} />
                                        </g>
                                        {on && card.flow === "out" && playing && (
                                            <motion.rect
                                                key={run}
                                                x={x - TILE}
                                                y={y - TILE}
                                                width={TILE * 2}
                                                height={TILE * 2}
                                                rx="12"
                                                className="stroke-primary"
                                                initial={{ opacity: 0, scale: 1 }}
                                                animate={{ opacity: [0, 0.9, 0], scale: [1, 1, 1.45] }}
                                                transition={{ duration: 0.8, delay: TRAVEL + 0.1, ease: "easeOut" }}
                                            />
                                        )}
                                    </g>
                                </motion.g>
                            </g>
                        </motion.g>
                    );
                })}

                {/* Hub: three stacked slabs, the Culio mark on the lid. */}
                <motion.g {...rise(0)}>
                    <Slab x0={-PLINTH} y0={-PLINTH} x1={PLINTH} y1={PLINTH} r={26} z0={0} z1={PLINTH_TOP} />
                </motion.g>
                {LEVELS.map((z0, i) => (
                    <motion.g key={z0} {...rise(0.1 + i * 0.12, -24)}>
                        <Slab x0={-HUB} y0={-HUB} x1={HUB} y1={HUB} r={18} z0={z0} z1={z0 + 14} />
                    </motion.g>
                ))}
                <motion.g {...rise(0.46, -24)}>
                    <g transform={floorPlane(LID_Z)}>
                        <rect x="-58" y="-58" width="116" height="116" rx="10" className="stroke-primary/60" />
                        <g transform="translate(-32.02 -32.33) scale(0.8)">
                            {MARK.map((d) => (
                                <path key={d} d={d} className="fill-primary stroke-none" />
                            ))}
                        </g>
                        {card.flow === "in" && playing && (
                            <motion.rect
                                key={run}
                                x="-58"
                                y="-58"
                                width="116"
                                height="116"
                                rx="10"
                                className="stroke-primary"
                                initial={{ opacity: 0, scale: 1 }}
                                animate={{ opacity: [0, 1, 0], scale: [1, 1, 1.22] }}
                                transition={{ duration: 0.9, delay: TRAVEL + 0.1, ease: "easeOut" }}
                            />
                        )}
                    </g>
                </motion.g>

                {/* Cards, bobbing gently above the hub. */}
                <motion.g {...rise(1.05, 20)}>
                    <motion.g initial={false} animate={playing ? { y: [0, -5, 0] } : { y: 0 }} transition={playing ? { duration: 4.5, ease: "easeInOut", repeat: Infinity } : { duration: 0 }}>
                        {order.map((i) => {
                            const slot = SLOTS[slotOf(i)];
                            const live = slotOf(i) === 0 && playing;
                            return (
                                <motion.g key={`${goal}-${i}`} initial={false} animate={{ x: slot.x, y: slot.y, opacity: slot.opacity }} transition={{ duration: reduced ? 0 : 0.7, ease: EASE }}>
                                    <g transform={frontPlane(PLANE_Y)}>
                                        <g transform={`translate(${CARD_U} ${-(CARD_BOTTOM + CARD_H)})`}>
                                            <CardBody key={`${i}-${live}-${run}`} card={cards[i]} play={live} />
                                        </g>
                                    </g>
                                </motion.g>
                            );
                        })}
                    </motion.g>
                </motion.g>

                {/* The live channel's name, floating above its tile; hovering a tile names that one instead. */}
                <AnimatePresence>
                    {built && (
                        <motion.g
                            key={`${labelFor}-${labelText}`}
                            initial={reduced ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.35, ease: EASE }}
                            className="pointer-events-none"
                        >
                            <ChannelLabel x={lx} y={ly} name={label.name} detail={labelText} live={labelFor === active} />
                        </motion.g>
                    )}
                </AnimatePresence>
            </svg>
        </div>
    );
}
