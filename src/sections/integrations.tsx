"use client";

import { cn } from "@/lib/utils";
import { IconCode, IconFileTypeCsv, IconMessageDots, IconPuzzleFilled, IconQrcode, IconWebhook } from "@tabler/icons-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { PiGlobeSimpleBold } from "react-icons/pi";
import { SiInstagram, SiMeta, SiWhatsapp } from "react-icons/si";

type LogoProps = { size?: number; className?: string };

interface Integration {
    name: string;
    Logo: ComponentType<LogoProps>;
    /** Logo size on the key. Outline icons carry padding inside their box, so they get more room. */
    logoClassName: string;
}

function GoogleLogo({ size, className }: LogoProps) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className} aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
            <path d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" />
        </svg>
    );
}

function CulioMark({ className }: LogoProps) {
    return (
        <svg viewBox="14 14 52 52" fill="currentColor" className={className} aria-hidden="true">
            <path d="M46.1926 17.2646L41.473 16L37.4957 30.8435L33.905 17.4427L29.1852 18.7073L33.0648 33.1859L23.4017 23.5228L19.9466 26.9778L30.5459 37.5772L17.3462 34.0403L16.0815 38.7599L30.5039 42.6244C30.3388 41.9122 30.2514 41.1701 30.2514 40.4077C30.2514 35.0105 34.6266 30.6353 40.0238 30.6353C45.4209 30.6353 49.7961 35.0105 49.7961 40.4077C49.7961 41.1652 49.7098 41.9027 49.5468 42.6107L62.654 46.1228L63.9186 41.4032L49.4389 37.5233L62.6395 33.9862L61.3748 29.2666L46.8957 33.1462L56.5589 23.4831L53.1038 20.0281L42.6515 30.4804L46.1926 17.2646Z" />
            <path d="M49.533 42.6657C49.1283 44.3764 48.274 45.9133 47.1019 47.1446L56.5975 56.6403L60.0525 53.1853L49.533 42.6657Z" />
            <path d="M47.006 47.2439C45.8197 48.4555 44.3205 49.3597 42.6393 49.8257L46.0946 62.7209L50.8142 61.4562L47.006 47.2439Z" />
            <path d="M42.463 49.8729C41.683 50.0734 40.8655 50.1799 40.023 50.1799C39.1203 50.1799 38.2462 50.0575 37.4164 49.8285L33.958 62.7354L38.6776 64L42.463 49.8729Z" />
            <path d="M37.2496 49.7809C35.594 49.2917 34.1215 48.376 32.9594 47.1609L23.4404 56.6799L26.8955 60.135L37.2496 49.7809Z" />
            <path d="M32.881 47.0768C31.7388 45.854 30.9069 44.3376 30.5109 42.6533L17.3608 46.1769L18.6254 50.8965L32.881 47.0768Z" />
        </svg>
    );
}

/** Placeholder customer logo for the testimonial. */
function PlaceholderLogo({ className }: { className?: string }) {
    return (
        <span className={cn("inline-flex items-center gap-1.5 text-lg font-semibold tracking-tight", className)}>
            <svg viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="3.2" className="h-5 w-10" aria-hidden="true">
                <path d="M3 3v14l10-7C17 6.5 21 3 26.5 3a7 7 0 1 1 0 14c-5.5 0-9.5-3.5-13.5-7" strokeLinejoin="round" />
            </svg>
            Openloop
        </span>
    );
}

// Mobile money marks, traced from the providers' logos.
const MOMO_MARK = "M387.5 13L390.5 14L399.5 26L419.5 58L442.5 106L461.5 160L473.5 219L475.5 244L476.5 292L475.5 306L473 310.5L470.5 307L470.5 302L455.5 257L442.5 227L425.5 195L406.5 165L387.5 140L367.5 117L338.5 89L340.5 83L353.5 65L383.5 16ZM257.5 88L261 87.5L283 100.5L304 115.5L332 139.5L376.5 188L409.5 238L431.5 286L448.5 346L453.5 376L456.5 424L455.5 453L454 454.5L435 454.5L408 426.5L361 386.5L331 365.5L290 341.5L255 324.5L223 311.5L216 310.5L193 301.5L130.5 287L132.5 280ZM276.5 171L290 170.5L301 172.5L320 182.5L335.5 199L342.5 216L344.5 227L342.5 247L337.5 260L330.5 270L317 282.5L307 287.5L287 292.5L265 289.5L246 279.5L234.5 268L229.5 260L225.5 251L222.5 236L223.5 217L227.5 206L235.5 193L254 177.5L266 172.5Z";
const TELECEL_CASH_NOTES = "M448.5 26L521 25.5L522.5 27L523.5 89L515.5 172L514 174.5L511 174.5L388 124.5L374.5 121L373.5 157L369.5 200L358.5 263L337.5 342L310.5 414L278.5 480L240.5 543L196.5 603L146 659.5L145.5 657L157.5 638L180.5 593L196.5 555L212.5 510L232.5 433L244.5 363L251.5 277L251.5 193L245.5 112L238.5 61L231.5 29L233 27.5ZM183.5 132L185 131.5L187.5 135L196.5 178L206.5 263L208.5 344L203.5 416L193.5 479L175.5 546L152.5 605L133.5 643L123 658.5L133.5 584L138.5 517L139.5 437L137.5 392L130.5 325L122.5 280L107.5 222L92.5 182L92.5 178ZM418.5 185L422 184.5L700 319.5L702.5 323L680.5 371L643.5 432L618.5 465L597.5 489L572 514.5L538 543.5L518 558.5L476 585.5L450 599.5L404 620.5L353 638.5L321 647.5L279 656.5L239 662.5L192 666.5L161 666.5L160.5 665L164 661.5L196 635.5L234.5 597L253.5 575L295.5 518L328.5 462L358.5 399L386.5 324L409.5 239ZM525.5 786L552 786.5L561 790.5L567.5 797L571.5 810L572 846.5L580 838.5L591 832.5L603 829.5L620 829.5L639 836.5L653.5 850L660.5 863L664.5 880L664.5 971L663 972.5L634 971.5L625 967.5L619.5 961L616.5 947L616.5 887L612.5 876L603 868.5L585 869.5L576.5 876L573.5 883L572.5 971L571 972.5L544 971.5L536 968.5L530.5 964L524.5 949ZM169.5 830L185 829.5L202 835.5L213.5 846L218.5 857L218.5 877L217 878.5L207 872.5L196 869.5L176 869.5L160 876.5L151.5 888L149.5 894L150.5 913L156.5 925L166 932.5L176 935.5L195 935.5L205 933.5L216 928.5L218.5 930L217.5 950L212.5 959L205 966.5L196 971.5L178 975.5L159 974.5L147 971.5L127 960.5L116.5 950L107.5 935L101.5 909L102.5 889L105.5 877L115.5 858L135 840.5L154 832.5ZM285.5 830L316 830.5L335 837.5L350.5 851L359.5 871L361.5 883L361.5 920L358.5 942L352.5 956L344 965.5L326 973.5L299 976.5L282 975.5L263 970.5L244.5 958L235.5 941L235.5 922L237.5 915L242.5 906L250 898.5L263 891.5L277 887.5L313 885.5L314.5 884L313.5 873L309 868.5L300 865.5L266 866.5L257 869.5L244 878.5L240.5 879L240.5 858L244.5 849L253 840.5L264 834.5ZM435.5 830L458 829.5L474 833.5L485 839.5L489.5 844L495.5 857L495.5 875L494 876.5L476 867.5L456 864.5L436 866.5L428.5 873L428.5 879L434 882.5L466 888.5L481 894.5L493.5 906L498.5 918L498.5 937L495.5 947L488.5 958L483 963.5L469 971.5L445 976.5L428 976.5L405 971.5L391.5 961L386.5 950L387 929.5L399 935.5L420 940.5L439 940.5L447 938.5L452.5 934L453.5 928L447 921.5L409 914.5L396 908.5L388.5 901L383.5 889L383.5 870L391.5 852L406 839.5L425 831.5ZM304.5 915L314 914.5L315.5 916L315.5 931L313.5 936L304 942.5L292 942.5L285 939.5L280.5 933L281.5 923L290 916.5Z";
const TELECEL_CASH_ARROW = "M699.5 549L701 548.5L701.5 551L690.5 578L674.5 631L667.5 668L665.5 672L660 675.5L650.5 672L636.5 643L633 641.5L585 675.5L552 693.5L511 711.5L468 725.5L440 732.5L399 739.5L356 743.5L286 743.5L219 736.5L155 722.5L141 717.5L135.5 711L135.5 699L145 690.5L154 690.5L178 697.5L219 705.5L267 711.5L304 713.5L359 712.5L389 709.5L417 705.5L469 693.5L521 674.5L552 659.5L587 638.5L609 622.5L610 618.5L581 606.5L576.5 603L574.5 598L575.5 594L579 590.5L636 575.5Z";

function MomoLogo({ size, className }: LogoProps) {
    return (
        <svg viewBox="126 9 355 450" width={size} height={size} fill="currentColor" className={className} aria-hidden="true">
            <path d={MOMO_MARK} fillRule="evenodd" />
        </svg>
    );
}

function TelecelCashLogo({ size, className }: LogoProps) {
    return (
        <svg viewBox="88 21 619 960" width={size} height={size} fill="currentColor" className={className} aria-hidden="true">
            <path d={TELECEL_CASH_NOTES} fillRule="evenodd" />
            <path d={TELECEL_CASH_ARROW} />
        </svg>
    );
}

// Tabler outline icons at the hairline weight the landing page illustrations use.
const outline = (Icon: typeof IconQrcode) => {
    function Outline({ size, className }: LogoProps) {
        return <Icon size={size} stroke={1.6} className={className} />;
    }
    return Outline;
};
const QrLogo = outline(IconQrcode);
const CsvLogo = outline(IconFileTypeCsv);
const WebhookLogo = outline(IconWebhook);
const ApiLogo = outline(IconCode);
const SmsLogo = outline(IconMessageDots);

// Only what Culio supports today. Two rows, 6 over 7, so they sit staggered on their own; Culio is
// in the middle of the front row with Meta on its left and WhatsApp on its right.
const CULIO = "Culio";
const ICON = "size-1/2";
const OUTLINE_ICON = "size-3/5";
const ROWS: Integration[][] = [
    [
        { name: "Instagram", Logo: SiInstagram, logoClassName: ICON },
        { name: "Website form", Logo: PiGlobeSimpleBold, logoClassName: OUTLINE_ICON },
        { name: "QR codes", Logo: QrLogo, logoClassName: OUTLINE_ICON },
        { name: "CSV import", Logo: CsvLogo, logoClassName: "size-2/3" },
        { name: "Webhooks", Logo: WebhookLogo, logoClassName: OUTLINE_ICON },
        { name: "API", Logo: ApiLogo, logoClassName: "size-2/3" },
    ],
    [
        { name: "MTN MoMo", Logo: MomoLogo, logoClassName: "h-3/5 w-auto -translate-x-[8%]" },
        { name: "Google Business Profile", Logo: GoogleLogo, logoClassName: ICON },
        { name: "Meta ads", Logo: SiMeta, logoClassName: ICON },
        { name: CULIO, Logo: CulioMark, logoClassName: "size-3/5" },
        { name: "WhatsApp Business", Logo: SiWhatsapp, logoClassName: ICON },
        { name: "SMS", Logo: SmsLogo, logoClassName: OUTLINE_ICON },
        { name: "Telecel Cash", Logo: TelecelCashLogo, logoClassName: "h-[72%] w-auto" },
    ],
];

interface CustomerQuote {
    /** Customer's business logo or name, shown above the quote. */
    logo?: ReactNode;
    /** Quote text without quotation marks. */
    quote: string;
    /** Part of the quote to highlight. Must appear in `quote`. */
    highlight?: string;
    author: string;
    role?: string;
    /** Path under /public. Initials are shown when missing. */
    avatar?: string;
}

// TODO: sample copy. Replace with a real customer quote before launch, or set to null to hide.
const TESTIMONIAL: CustomerQuote | null = {
    logo: <PlaceholderLogo />,
    quote: "We connected WhatsApp, Instagram and the QR poster at the till in one afternoon. Now every enquiry lands in one inbox.",
    highlight: "every enquiry lands in one inbox",
    author: "Naa Adjeley",
    role: "Operations lead, Openloop",
    avatar: "/assets/avatar-placeholder.svg",
};

const PRESS_INTERVAL = 450;
const PRESS_DURATION = 180;

const fadeUp: Variants = {
    hidden: { opacity: 0, y: 16, filter: "blur(6px)" },
    show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
};

const stagger: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08 } },
};

// Keys rise out of the tilted plane in a ripple from the centre, overshoot, then settle.
const keycapRise: Variants = {
    hidden: { opacity: 0, z: -160, y: 36, rotateX: -55, scale: 0.9 },
    show: (delay: number) => ({
        opacity: 1,
        z: 0,
        y: 0,
        rotateX: 0,
        scale: 1,
        transition: {
            type: "spring",
            stiffness: 210,
            damping: 15,
            mass: 0.9,
            delay,
            opacity: { duration: 0.3, ease: "easeOut", delay },
        },
    }),
};

/** Delay for a key, growing with its distance from the centre of the layout. */
function rippleDelay(rowIndex: number, tileIndex: number, rowLength: number, rowCount: number) {
    const dx = tileIndex - (rowLength - 1) / 2;
    const dy = (rowIndex - (rowCount - 1) / 2) * 1.6;
    const jitter = (((rowIndex + 1) * 7 + tileIndex * 13) % 5) * 0.012;
    return 0.15 + Math.hypot(dx, dy) * 0.07 + jitter;
}

/**
 * A key in the hairline style of the landing page illustrations: background-filled with thin outlines,
 * an inner ring on the face and a grey logo. A press or hover turns the outline and logo orange.
 * Culio's key is solid orange with a white mark.
 */
function Keycap({ tile, pressed, pulse, delay }: { tile: Integration; pressed: boolean; pulse: number; delay: number }) {
    const [landing, setLanding] = useState(false);
    const landingTimeout = useRef<number | undefined>(undefined);
    const culio = tile.name === CULIO;
    const { Logo } = tile;

    useEffect(() => () => window.clearTimeout(landingTimeout.current), []);

    // Tap the key once as it lands.
    const handleAnimationComplete = (definition: unknown) => {
        if (definition !== "show") return;
        setLanding(true);
        window.clearTimeout(landingTimeout.current);
        landingTimeout.current = window.setTimeout(() => setLanding(false), 160);
    };

    const outline = culio
        ? "border-primary bg-primary"
        : "border-foreground/40 group-hover:border-primary group-data-pressed:border-primary";

    return (
        <motion.div
            role="img"
            aria-label={tile.name}
            data-pressed={pressed || landing ? "" : undefined}
            variants={keycapRise}
            custom={delay}
            onAnimationComplete={handleAnimationComplete}
            className="group relative block size-14.75 shrink-0 sm:size-16.25 lg:size-25.25"
        >
            {/* Thump: a soft halo that swells out from the key and fades each time it presses itself. */}
            {pulse > 0 && (
                <motion.span
                    key={pulse}
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1.5 rounded-[1.375rem] bg-foreground/10 lg:-inset-2 lg:rounded-4xl"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.92, 1, 1.05] }}
                    transition={{ duration: 0.75, times: [0, 0.2, 1], ease: "easeOut" }}
                />
            )}
            <span className="relative block size-full transition-transform duration-300 ease-out group-hover:-translate-y-2 motion-reduce:transition-none">
                {/* Keycap side */}
                <span
                    aria-hidden="true"
                    className={cn(
                        "absolute inset-0 translate-y-2 rounded-2xl border bg-background transition-[translate,border-color] duration-300 ease-out group-hover:translate-y-3.5 lg:rounded-3xl motion-reduce:transition-none",
                        culio ? "border-primary bg-primary brightness-75" : "border-foreground/40 group-hover:border-primary/60 group-data-pressed:border-primary/60",
                    )}
                />
                {/* Keycap face */}
                <span
                    className={cn(
                        "relative flex size-full items-center justify-center rounded-2xl border bg-background transition-[translate,border-color] duration-150 ease-out group-data-pressed:translate-y-1.5 lg:rounded-3xl motion-reduce:transition-none",
                        outline,
                    )}
                >
                    <span
                        aria-hidden="true"
                        className={cn(
                            "pointer-events-none absolute inset-1 rounded-[calc(var(--radius-2xl)-4px)] border lg:inset-1.5 lg:rounded-[calc(var(--radius-3xl)-6px)]",
                            culio ? "border-white/30" : "border-foreground/10",
                        )}
                    />
                    <Logo
                        className={cn(
                            "relative transition-[color,opacity] duration-300",
                            tile.logoClassName,
                            // Opacity on the whole logo, not an alpha colour, so overlapping strokes don't darken where they cross.
                            culio
                                ? "text-white"
                                : "text-foreground opacity-55 group-hover:text-primary group-hover:opacity-100 group-data-pressed:text-primary group-data-pressed:opacity-100",
                        )}
                    />
                </span>
            </span>
        </motion.div>
    );
}

function HighlightedQuote({ quote, highlight }: { quote: string; highlight?: string }) {
    const index = highlight ? quote.indexOf(highlight) : -1;
    if (!highlight || index === -1) return <>{quote}</>;

    return (
        <>
            {quote.slice(0, index)}
            <mark className="bg-primary text-white">{highlight}</mark>
            {quote.slice(index + highlight.length)}
        </>
    );
}

function Testimonial({ testimonial, inView }: { testimonial: CustomerQuote; inView: object }) {
    return (
        <motion.figure {...inView} variants={stagger} className="mx-auto mt-14 flex max-w-2xl flex-col items-center text-center sm:mt-16">
            {testimonial.logo && (
                <motion.div variants={fadeUp} className="text-foreground">
                    {testimonial.logo}
                </motion.div>
            )}
            <motion.blockquote variants={fadeUp} className="mt-6 text-xl font-medium tracking-tight text-balance sm:text-2xl">
                &ldquo;
                <HighlightedQuote quote={testimonial.quote} highlight={testimonial.highlight} />
                &rdquo;
            </motion.blockquote>
            <motion.figcaption variants={fadeUp} className="mt-6 flex items-center gap-3 text-left">
                {testimonial.avatar ? (
                    <Image
                        src={testimonial.avatar}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="size-10 rounded-full object-cover"
                    />
                ) : (
                    <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-secondary text-sm font-medium">
                        {testimonial.author.charAt(0)}
                    </span>
                )}
                <div className="text-sm">
                    <p className="font-medium text-foreground">{testimonial.author}</p>
                    {testimonial.role && <p className="text-muted-foreground">{testimonial.role}</p>}
                </div>
            </motion.figcaption>
        </motion.figure>
    );
}

export function Integrations() {
    const reduceMotion = useReducedMotion();
    const inView = {
        initial: reduceMotion ? false : "hidden",
        whileInView: "show",
        viewport: { once: true, amount: 0.3 },
    } as const;
    const [pressed, setPressed] = useState<Set<string>>(() => new Set());
    // How many times each key has pressed itself; a new count replays its thump.
    const [pulses, setPulses] = useState<Record<string, number>>({});
    const indexedRows = ROWS.map((row, rowIndex) => {
        const start = ROWS.slice(0, rowIndex).reduce((total, previous) => total + previous.length, 0);
        return row.map((tile, tileIndex) => ({ tile, key: String(start + tileIndex) }));
    });
    const tileCount = ROWS.flat().length;

    // Press a random key every so often, never the same one twice in a row.
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const timeouts = new Set<number>();
        let last = -1;

        const press = () => {
            if (document.hidden) return;
            let index = Math.floor(Math.random() * tileCount);
            if (index === last) index = (index + 1) % tileCount;
            last = index;
            const key = String(index);

            setPressed((current) => new Set(current).add(key));
            setPulses((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
            const timeout = window.setTimeout(() => {
                timeouts.delete(timeout);
                setPressed((current) => {
                    const next = new Set(current);
                    next.delete(key);
                    return next;
                });
            }, PRESS_DURATION);
            timeouts.add(timeout);
        };

        const interval = window.setInterval(press, PRESS_INTERVAL);

        return () => {
            window.clearInterval(interval);
            timeouts.forEach((timeout) => window.clearTimeout(timeout));
            setPressed(new Set());
        };
    }, [tileCount]);

    return (
        <section aria-labelledby="integrations-heading" className="overflow-clip">
            <div className="relative mx-auto w-full max-w-[calc(100%-2rem)] border-x border-t border-dashed border-border px-4 py-24 sm:py-28 md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                <motion.div {...inView} variants={stagger} className="mx-auto flex max-w-2xl flex-col items-center text-center">
                    {/* Same eyebrow as the FAQ section on /pricing. */}
                    <motion.p variants={fadeUp} className="flex w-fit items-center gap-2.5 border-b border-dashed border-border pb-3 text-sm font-medium">
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"//"}</span>
                        <IconPuzzleFilled aria-hidden="true" className="size-5 shrink-0 text-primary" />
                        Integrations
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"\\\\"}</span>
                    </motion.p>
                    <motion.h2
                        id="integrations-heading"
                        variants={fadeUp}
                        className="mt-4 text-3xl font-medium tracking-tighter text-balance text-foreground sm:text-4xl lg:text-5xl"
                    >
                        Plugs into your tools.
                        <span className="block">Leads land in one inbox.</span>
                    </motion.h2>
                </motion.div>

                {/* Keycaps on a tilted plane. On phones the frame clips the outer keys, fading them out at its edges;
                    from sm up it breaks out of the frame to the full window width. */}
                <div className="relative -mx-4 mt-2 overflow-x-clip mask-x-from-70% mask-x-to-100% perspective-midrange sm:left-1/2 sm:mx-0 sm:mt-4 sm:w-screen sm:-translate-x-1/2 sm:overflow-x-visible sm:mask-none">
                    {/* The dashed floor the keys sit on, fading out toward its edges. Tilted on its own, outside the keys'
                        3D space, so keys rising from behind the plane during the entrance never pass under it. */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-[max(0px,calc(50%-36rem))] -inset-y-6 grid rotate-x-35 grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] content-center overflow-hidden mask-radial-from-30% mask-radial-to-70% sm:grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))]"
                    >
                        {Array.from({ length: 160 }, (_, index) => (
                            <span key={index} className="aspect-square border-r border-b border-dashed border-border" />
                        ))}
                    </div>
                    <motion.div
                        {...inView}
                        viewport={{ once: true, amount: 0.2 }}
                        className="flex rotate-x-35 flex-col items-center gap-3 py-10 transform-3d sm:gap-3.5 lg:gap-5.5"
                    >
                        {indexedRows.map((row, rowIndex) => (
                            <div key={rowIndex} className="flex justify-center gap-3 transform-3d sm:gap-3.5 lg:gap-5.5">
                                {row.map(({ tile, key }, tileIndex) => (
                                    <Keycap
                                        key={key}
                                        tile={tile}
                                        pressed={pressed.has(key)}
                                        pulse={pulses[key] ?? 0}
                                        delay={rippleDelay(rowIndex, tileIndex, row.length, indexedRows.length)}
                                    />
                                ))}
                            </div>
                        ))}
                    </motion.div>
                </div>

                {TESTIMONIAL && (
                    <>
                        {/* Divides the keys from the quote, edge to edge of the frame. */}
                        <div aria-hidden="true" className="-mx-4 mt-8 border-t border-dashed border-border sm:mt-10" />
                        <Testimonial testimonial={TESTIMONIAL} inView={inView} />
                    </>
                )}
            </div>
        </section>
    );
}
