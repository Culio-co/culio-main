"use client";

import { openCulioSetupBookingWhenVisible } from "@/components/common/cal-trigger";
import { MarketingDither } from "@/components/common/marketing-dither";
import { Button, buttonVariants } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { ArrowSwap } from "@/components/common/arrow-swap";
import { cn } from "@/lib/utils";
import {
    ArrowRightIcon as ArrowRight,
    BooksIcon as Library,
    CaretDownIcon as ChevronDown,
} from "@phosphor-icons/react/ssr";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import {
    announcement,
    feature as featured,
    navLinks as links,
    productColumns,
    resourceColumns,
    resourceFeature,
    type NavigationColumn,
    type NavigationIcon,
    type NavigationItem,
} from "./navigation-content";

type MenuId = "products" | "resources";
type NavigationTag = NonNullable<NavigationItem["tags"]>[number];
type NavigationLink = (typeof links)[number];
type NavigationFeatured = typeof featured;
type NavigationResourceFeature = typeof resourceFeature;

// Let the app host check the session and route signed-out users to sign-in.
const signInHref = appHref("/dashboard");
const frame = "mx-auto w-full max-w-[calc(100%-2rem)] md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312";
const panelScroll = "h-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
// The open mobile menu stops this far above the bottom of the screen, so the page stays visible under it.
const MOBILE_MENU_GAP = 96;

const HEIGHT_SPRING = { type: "spring" as const, bounce: 0.16, visualDuration: 0.52 };
// A touch of overshoot so the hover pill settles with a small bounce as it slides between items.
const HOVER_SPRING = { type: "spring" as const, stiffness: 380, damping: 26, mass: 0.8 };
const PANEL_TRANSITION = { duration: 0.2, ease: "easeOut" } as const;


function ColumnLabel({ children }: { children: ReactNode }) {
    return (
        <div className="border-b border-dashed border-border px-6 py-4 text-sm text-foreground/55 lg:px-10">
            {children}
        </div>
    );
}

function MenuTag({ tag, onNavigate }: { tag: NavigationTag; onNavigate: () => void }) {
    return (
        <Link
            href={tag.href}
            onClick={onNavigate}
            className={cn("group/arrow relative z-10 inline-flex items-center gap-1 rounded-md bg-foreground/5 px-2 py-0.5 text-[0.8125rem] leading-5 text-foreground/60 transition-colors hover:bg-foreground/10")}
        >
            {tag.label}
            {tag.arrow ? <ArrowSwap className="size-3" /> : null}
        </Link>
    );
}

// One highlight per menu column: it springs from row to row as the pointer moves down the column
// (shared layoutId), and fades in and out as the pointer enters and leaves the column.
function MenuRowHover({
    active,
    layoutId,
    reducedMotion,
}: {
    active: boolean;
    layoutId: string;
    reducedMotion: boolean | null;
}) {
    return (
        <AnimatePresence initial={false}>
            {active && (
                <motion.span
                    aria-hidden="true"
                    layoutId={reducedMotion ? undefined : layoutId}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={reducedMotion ? { duration: 0 } : HOVER_SPRING}
                    className="pointer-events-none absolute inset-0 bg-foreground/[0.035]"
                />
            )}
        </AnimatePresence>
    );
}

function MenuRow({
    item,
    accent = false,
    hovered,
    hoverLayoutId,
    reducedMotion,
    onHover,
    onNavigate,
}: {
    item: NavigationItem;
    accent?: boolean;
    hovered: boolean;
    hoverLayoutId: string;
    reducedMotion: boolean | null;
    onHover: () => void;
    onNavigate: () => void;
}) {
    const Icon = item.icon;

    return (
        <div className="relative border-b border-dashed border-border last:border-b-0" onMouseEnter={onHover}>
            <MenuRowHover active={hovered} layoutId={hoverLayoutId} reducedMotion={reducedMotion} />
            <Link
                href={item.href}
                aria-label={item.title}
                onClick={onNavigate}
                className={cn("absolute inset-0 z-0 transition-colors focus-visible:bg-foreground/[0.035]")}
            />
            <div className="pointer-events-none relative flex gap-3 px-6 py-4 lg:px-10">
                <Icon
                    className={cn("size-5 shrink-0", accent && "text-primary")}
                    weight={accent ? "duotone" : "regular"}
                />
                <div className="min-w-0">
                    <div className="text-base leading-5 font-medium text-foreground">
                        {item.title}
                    </div>
                    <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
                        {item.description}
                    </p>
                    {item.tags && item.tags.length > 0 ? (
                        <div className="pointer-events-auto relative z-10 mt-2.5 flex flex-wrap gap-1.5">
                            {item.tags.map((tag) => (
                                <MenuTag key={tag.label} tag={tag} onNavigate={onNavigate} />
                            ))}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}

function ItemColumn({
    column,
    accent = false,
    onNavigate,
}: {
    column: NavigationColumn;
    accent?: boolean;
    onNavigate: () => void;
}) {
    const reducedMotion = useReducedMotion();
    const hoverLayoutId = useId();
    const [hovered, setHovered] = useState<string | null>(null);

    return (
        <div
            className="flex min-w-0 flex-col border-b border-dashed border-border lg:border-r lg:border-b-0"
        >
            <div>
                <ColumnLabel>{column.title || "\u00A0"}</ColumnLabel>
            </div>
            <div onMouseLeave={() => setHovered(null)}>
                {column.items.map((item) => (
                    <MenuRow
                        key={item.title}
                        item={item}
                        accent={accent}
                        hovered={hovered === item.title}
                        hoverLayoutId={hoverLayoutId}
                        reducedMotion={reducedMotion}
                        onHover={() => setHovered(item.title)}
                        onNavigate={() => {
                            setHovered(null);
                            onNavigate();
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

function ProductsPanel({
    columns,
    featured,
    showDither,
    onNavigate,
}: {
    columns: NavigationColumn[];
    featured: NavigationFeatured;
    showDither: boolean;
    onNavigate: () => void;
}) {
    const endpoints = columns[0];
    const surfaces = columns[1];

    return (
        <div
            className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(18rem,22.5rem)]"
        >
            {endpoints ? (
                <ItemColumn
                    column={endpoints}
                    accent
                    onNavigate={onNavigate}
                />
            ) : null}
            {surfaces ? (
                <ItemColumn column={surfaces} onNavigate={onNavigate} />
            ) : null}
            <div className="flex flex-col">
                <div>
                    <ColumnLabel>Featured</ColumnLabel>
                </div>
                <div className="flex flex-1 flex-col gap-2">
                    <div>
                        <Link
                            href={featured.href}
                            onClick={onNavigate}
                            className={cn("group/arrow relative block overflow-hidden bg-primary px-4 pt-4 pb-5 text-primary-foreground transition-[filter] hover:brightness-110")}
                        >
                            <span className="flex items-center gap-2">
                                <span className="rounded-md bg-primary-foreground/15 px-2 py-1 text-xs leading-4">
                                    {featured.eyebrow}
                                </span>
                                <span className="rounded-md bg-primary-foreground px-2 py-1 text-xs leading-4 font-semibold text-primary">
                                    {featured.badge}
                                </span>
                                <ArrowSwap className="ml-auto opacity-90" />
                            </span>
                            <span className="mt-8 block max-w-66 text-[1.2375rem] leading-tight font-medium tracking-tight">
                                {featured.title}
                            </span>
                        </Link>
                    </div>
                    <div className="relative overflow-hidden px-4">
                        {showDither ? (
                            <MarketingDither className="left-[45%] opacity-20 mask-[linear-gradient(to_right,transparent,black_35%)]" />
                        ) : null}
                        <Link
                            href={featured.storyHref}
                            onClick={onNavigate}
                            className={cn("group/arrow relative z-10 flex flex-1 flex-col py-4")}
                        >
                            <span className="flex items-center">
                                <span className="rounded-md bg-primary/12 px-2 py-1 text-xs font-medium text-primary backdrop-blur-sm">
                                    {featured.storyLabel}
                                </span>
                                <ArrowSwap className="ml-auto text-muted-foreground" />
                            </span>
                            <span className="mt-8 block">
                                <Image src="/assets/culio-wordmark.svg" alt="Culio" width={90} height={32} className="h-7 w-auto dark:hidden" />
                                <Image src="/assets/culio-wordmark-dark.svg" alt="Culio" width={90} height={32} className="hidden h-7 w-auto dark:block" />
                                <span className="mt-2 block text-2xl leading-tight font-medium tracking-tight text-foreground">
                                    {featured.storyTitleLead}
                                    <br />
                                    <span className="text-primary">
                                        {featured.storyTitleAccent}
                                    </span>{" "}
                                    {featured.storyTitleMiddle}
                                    <br />
                                    {featured.storyTitleTail}
                                </span>
                            </span>
                        </Link>
                    </div>
                </div>
                <div>
                    <Link
                        href={featured.storiesHref}
                        onClick={onNavigate}
                        className={cn("group flex items-start gap-3 border-t border-dashed border-border px-6 py-4 transition-colors hover:bg-foreground/[0.035] lg:px-8")}
                    >
                        <ArrowRight className="size-5 text-foreground/70 transition-transform duration-300 group-hover:translate-x-0.5" weight="bold" />
                        <span>
                            <span className="block text-sm font-medium text-foreground">
                                {featured.storiesLabel}
                            </span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">
                                {featured.storiesDescription}
                            </span>
                        </span>
                    </Link>
                </div>
            </div>
        </div>
    );
}

function ResourcesPanel({
    columns,
    resourceFeature,
    showDither,
    onNavigate,
}: {
    columns: NavigationColumn[];
    resourceFeature: NavigationResourceFeature;
    showDither: boolean;
    onNavigate: () => void;
}) {
    return (
        <div
            className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(18rem,22.5rem)]"
        >
            {columns.map((column, index) => (
                <ItemColumn
                    key={`${column.title}-${index}`}
                    column={column}
                    onNavigate={onNavigate}
                />
            ))}
            <div className="relative flex h-full flex-col overflow-hidden">
                <div>
                    <ColumnLabel>Talk to us</ColumnLabel>
                </div>
                <div className="relative overflow-hidden px-6 pt-8 pb-8 lg:px-8">
                    {showDither ? (
                        <MarketingDither className="left-[45%] opacity-20 mask-[linear-gradient(to_right,transparent,black_35%)]" />
                    ) : null}
                    <Image
                        src={resourceFeature.logoSrc}
                        alt={resourceFeature.logoAlt}
                        width={48}
                        height={52}
                        className="relative z-10 h-auto w-12"
                    />
                    <p className="relative z-10 mt-3 max-w-[16rem] text-xl leading-tight font-medium tracking-tight text-foreground">
                        {resourceFeature.title}
                        <br />
                        {resourceFeature.description}
                    </p>
                </div>
                <div>
                    <Link
                        href={resourceFeature.href}
                        onClick={onNavigate}
                        className={cn("group relative flex items-start gap-3 border-t border-r border-dashed border-border bg-background px-6 py-4 transition-colors hover:bg-foreground/[0.035] lg:px-8")}
                    >
                        <ArrowRight className="size-5 text-foreground/70 transition-transform duration-300 group-hover:translate-x-0.5" weight="bold" />
                        <span>
                            <span className="block text-sm font-medium text-foreground">
                                {resourceFeature.linkLabel}
                            </span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">
                                {resourceFeature.linkDescription}
                            </span>
                        </span>
                    </Link>
                </div>
                <div className="relative min-h-8 flex-1 bg-background border-r border-dashed border-border" />
            </div>
        </div>
    );
}

function zipColumnItems(columns: NavigationColumn[]) {
    const lists = columns.map((column) => column.items);
    const length = Math.max(0, ...lists.map((items) => items.length));
    const items: NavigationItem[] = [];

    for (let index = 0; index < length; index += 1) {
        for (const list of lists) {
            const item = list[index];
            if (item) items.push(item);
        }
    }

    return items;
}

function MobileItemLink({
    href,
    title,
    icon: Icon,
    accent = false,
    onNavigate,
}: {
    href: string;
    title: string;
    icon: NavigationIcon;
    accent?: boolean;
    onNavigate: () => void;
}) {
    return (
        <Link
            href={href}
            onClick={onNavigate}
            className={cn("flex items-center gap-3 border-b border-dashed border-border px-5 py-4 text-base text-foreground")}
        >
            <Icon className={cn("size-5 shrink-0", accent && "text-primary")} weight={accent ? "duotone" : "regular"} />
            {title}
        </Link>
    );
}

function MobileSectionLabel({ children }: { children: ReactNode }) {
    return (
        <div className="border-b border-dashed border-border px-5 py-4 text-sm text-foreground/55">{children}</div>
    );
}

function MobileMenu({
    links,
    productColumns,
    resourceColumns,
    featured,
    resourceFeature,
    section,
    onToggle,
    onNavigate,
    onBook,
    bookingDemo,
    accountLabel,
    menuId,
}: {
    links: NavigationLink[];
    productColumns: NavigationColumn[];
    resourceColumns: NavigationColumn[];
    featured: NavigationFeatured;
    resourceFeature: NavigationResourceFeature;
    section: MenuId | null;
    onToggle: (next: MenuId) => void;
    onNavigate: () => void;
    onBook: () => void;
    bookingDemo: boolean;
    accountLabel: string;
    menuId: string;
}) {
    const resourceItems = zipColumnItems(resourceColumns);

    return (
        <div className="flex flex-col bg-background">
            <button
                type="button"
                className={cn("flex w-full cursor-pointer items-center justify-between border-b border-dashed border-border px-5 py-5 text-left text-base text-foreground")}
                aria-expanded={section === "products"}
                aria-controls={`${menuId}-mobile-products`}
                onClick={() => onToggle("products")}
            >
                Product
                <ChevronDown
                    className={cn(
                        "size-6 text-foreground/60 motion-safe:transition-transform motion-safe:duration-300",
                        section === "products" && "rotate-180",
                    )}
                    weight="bold"
                />
            </button>
            <div id={`${menuId}-mobile-products`} hidden={section !== "products"}>
                {section === "products" && <>
                    {productColumns.map((column, columnIndex) => (
                        <div key={column.title || columnIndex}>
                            {column.title ? <MobileSectionLabel>{column.title}</MobileSectionLabel> : null}
                            {column.items.map((item) => (
                                <div key={item.title}>
                                    <MobileItemLink
                                        href={item.href}
                                        title={item.title}
                                        icon={item.icon}
                                        accent={columnIndex === 0}
                                        onNavigate={onNavigate}
                                    />
                                    {item.tags?.filter((tag) => tag.label !== item.title).map((tag) => (
                                        <MobileItemLink
                                            key={tag.label}
                                            href={tag.href}
                                            title={tag.label}
                                            icon={item.icon}
                                            accent={columnIndex === 0}
                                            onNavigate={onNavigate}
                                        />
                                    ))}
                                </div>
                            ))}
                        </div>
                    ))}
                    <MobileSectionLabel>Featured</MobileSectionLabel>
                    <MobileItemLink
                        href={featured.href}
                        title={featured.eyebrow}
                        icon={Library}
                        onNavigate={onNavigate}
                    />
                    <MobileItemLink
                        href={featured.storiesHref}
                        title={featured.storiesLabel}
                        icon={ArrowRight}
                        onNavigate={onNavigate}
                    />
                </>}
            </div>
            <button
                type="button"
                className={cn("flex w-full cursor-pointer items-center justify-between border-b border-dashed border-border px-5 py-5 text-left text-base text-foreground")}
                aria-expanded={section === "resources"}
                aria-controls={`${menuId}-mobile-resources`}
                onClick={() => onToggle("resources")}
            >
                Resources
                <ChevronDown
                    className={cn(
                        "size-6 text-foreground/60 motion-safe:transition-transform motion-safe:duration-300",
                        section === "resources" && "rotate-180",
                    )}
                    weight="bold"
                />
            </button>
            <div id={`${menuId}-mobile-resources`} hidden={section !== "resources"}>
                {section === "resources" && <>
                    {resourceItems.map((item) => (
                        <MobileItemLink
                            key={item.title}
                            href={item.href}
                            title={item.title}
                            icon={item.icon}
                            onNavigate={onNavigate}
                        />
                    ))}
                    <MobileSectionLabel>Talk to us</MobileSectionLabel>
                    <MobileItemLink
                        href={resourceFeature.href}
                        title={resourceFeature.linkLabel}
                        icon={ArrowRight}
                        onNavigate={onNavigate}
                    />
                </>}
            </div>
            {links.map((link) => (
                <Link
                    key={link.label}
                    href={link.href}
                    onClick={onNavigate}
                    className={cn("border-b border-dashed border-border px-5 py-5 text-base text-foreground")}
                >
                    {link.label}
                </Link>
            ))}
            <div className="mb-2 grid gap-2 px-4 py-4">
                <Link
                    href={signInHref}
                    prefetch={false}
                    onClick={onNavigate}
                    className={buttonVariants({ variant: "secondary", className: "h-11 rounded-xl text-base" })}
                >
                    {accountLabel}
                </Link>
                <Button type="button" aria-haspopup="dialog" onClick={onBook} loading={bookingDemo} className="h-11 rounded-xl text-base">
                    Book Demo
                </Button>
            </div>
        </div>
    );
}


// One pill shared by every desktop nav item: it springs from item to item on hover (shared layoutId),
// and fades in when the pointer enters the nav and out when it leaves.
function NavHoverBackground({ active, reducedMotion }: { active: boolean; reducedMotion: boolean | null }) {
    return (
        <AnimatePresence initial={false}>
            {active && (
                <motion.span
                    aria-hidden="true"
                    layoutId={reducedMotion ? undefined : "marketing-nav-hover"}
                    initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.9 }}
                    transition={reducedMotion ? { duration: 0 } : HOVER_SPRING}
                    className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-foreground/5"
                />
            )}
        </AnimatePresence>
    );
}

function MenuTrigger({
    label,
    open,
    controls,
    background,
    onOpen,
    onToggle,
    onEnter,
}: {
    label: string;
    open: boolean;
    controls: string;
    background: ReactNode;
    onOpen: (trigger: HTMLButtonElement) => void;
    onToggle: (trigger: HTMLButtonElement, keyboard: boolean) => void;
    onEnter: (trigger: HTMLButtonElement) => void;
}) {
    return (
        <button
            type="button"
            aria-expanded={open}
            aria-controls={controls}
            onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onOpen(event.currentTarget);
            }}
            onClick={(event) => onToggle(event.currentTarget, event.detail === 0)}
            onKeyDown={(event) => {
                if (event.key !== "ArrowDown") return;
                event.preventDefault();
                onEnter(event.currentTarget);
            }}
            className="relative inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-sm text-foreground"
        >
            {background}
            {label}
            <ChevronDown aria-hidden="true" className={cn("size-3.5 shrink-0 text-foreground/70 motion-safe:transition-transform motion-safe:duration-300", open && "rotate-180")} weight="bold" />
        </button>
    );
}

export default function Navigation() {
    const reduceMotion = useReducedMotion();
    const menuId = useId();
    const header = useRef<HTMLElement>(null);
    const products = useRef<HTMLDivElement>(null);
    const resources = useRef<HTMLDivElement>(null);
    const mobilePanel = useRef<HTMLElement>(null);
    const desktopScroller = useRef<HTMLDivElement>(null);
    const mobileScroller = useRef<HTMLDivElement>(null);
    const desktopTrigger = useRef<HTMLButtonElement | null>(null);
    const mobileTrigger = useRef<HTMLButtonElement>(null);
    const focusPanel = useRef<MenuId | null>(null);
    const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [desktopMenu, setDesktopMenu] = useState<MenuId | null>(null);
    const [shown, setShown] = useState<MenuId | null>(null);
    const [hoveredNavItem, setHoveredNavItem] = useState<string | null>(null);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [mobileSection, setMobileSection] = useState<MenuId | null>(null);
    const [bookingDemo, setBookingDemo] = useState(false);
    const [bookingError, setBookingError] = useState(false);
    const [heights, setHeights] = useState({ products: 0, resources: 0, mobile: 0, viewport: 0 });
    const [signedIn, setSignedIn] = useState(false);
    const accountLabel = signedIn ? "Open Dashboard" : "Sign in";
    const open = desktopMenu !== null || mobileOpen;

    useEffect(() => {
        let request: AbortController | undefined;

        const refreshSession = async () => {
            request?.abort();
            const controller = new AbortController();
            request = controller;

            try {
                const response = await fetch(appHref("/api/marketing-session"), {
                    credentials: "include",
                    signal: controller.signal,
                });
                const session = response.ok ? await response.json() : null;
                if (!controller.signal.aborted) setSignedIn(session?.signedIn === true);
            } catch {
                if (!controller.signal.aborted) setSignedIn(false);
            }
        };

        void refreshSession();
        window.addEventListener("focus", refreshSession);
        window.addEventListener("pageshow", refreshSession);
        return () => {
            request?.abort();
            window.removeEventListener("focus", refreshSession);
            window.removeEventListener("pageshow", refreshSession);
        };
    }, []);

    const measurePanels = useCallback(() => {
        const next = {
            products: products.current?.offsetHeight ?? 0,
            resources: resources.current?.offsetHeight ?? 0,
            mobile: mobilePanel.current?.offsetHeight ?? 0,
            viewport: Math.max(0, window.innerHeight - (header.current?.getBoundingClientRect().bottom ?? 0) - 8),
        };
        setHeights((current) => (
            current.products === next.products && current.resources === next.resources &&
            current.mobile === next.mobile && current.viewport === next.viewport ? current : next
        ));
    }, []);

    useLayoutEffect(() => {
        const observer = new ResizeObserver(measurePanels);
        for (const element of [header.current, products.current, resources.current, mobilePanel.current]) {
            if (element) observer.observe(element);
        }
        window.addEventListener("resize", measurePanels);
        measurePanels();
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", measurePanels);
        };
    }, [measurePanels]);

    useLayoutEffect(() => {
        if (mobileOpen) measurePanels();
    }, [measurePanels, mobileOpen, mobileSection]);

    const cancelClose = useCallback(() => {
        if (closeTimer.current !== null) clearTimeout(closeTimer.current);
        closeTimer.current = null;
    }, []);

    const close = useCallback(() => {
        cancelClose();
        focusPanel.current = null;
        setDesktopMenu(null);
        setMobileOpen(false);
    }, [cancelClose]);

    useEffect(() => cancelClose, [cancelClose]);

    useEffect(() => {
        if (!open) return;

        function handleEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            event.preventDefault();
            const trigger = mobileOpen ? mobileTrigger.current : desktopTrigger.current;
            trigger?.focus({ preventScroll: true });
            close();
        }

        const desktopBreakpoint = window.matchMedia("(min-width: 1024px)");
        desktopBreakpoint.addEventListener("change", close);
        window.addEventListener("keydown", handleEscape);
        return () => {
            desktopBreakpoint.removeEventListener("change", close);
            window.removeEventListener("keydown", handleEscape);
        };
    }, [close, mobileOpen, open]);

    useEffect(() => {
        if (!desktopMenu) return;
        window.addEventListener("scroll", close, { passive: true });
        return () => window.removeEventListener("scroll", close);
    }, [close, desktopMenu]);

    useEffect(() => {
        if (!desktopMenu || desktopMenu !== focusPanel.current) return;
        const panel = desktopMenu === "products" ? products.current : resources.current;
        panel?.querySelector<HTMLAnchorElement>("a")?.focus({ preventScroll: true });
        focusPanel.current = null;
    }, [desktopMenu]);

    function showDesktopMenu(menu: MenuId, trigger: HTMLButtonElement, focusFirst = false) {
        cancelClose();
        desktopTrigger.current = trigger;
        if (desktopMenu === menu) {
            if (focusFirst) {
                const panel = menu === "products" ? products.current : resources.current;
                panel?.querySelector<HTMLAnchorElement>("a")?.focus({ preventScroll: true });
            }
            return;
        }

        focusPanel.current = focusFirst ? menu : null;
        desktopScroller.current?.scrollTo({ top: 0, behavior: "instant" });
        measurePanels();
        setMobileOpen(false);
        setShown(menu);
        setDesktopMenu(menu);
    }

    function scheduleClose() {
        if (!desktopMenu || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        cancelClose();
        closeTimer.current = setTimeout(close, 160);
    }

    function toggleMobileMenu() {
        close();
        if (mobileOpen) return;
        mobileScroller.current?.scrollTo({ top: 0, behavior: "instant" });
        setMobileSection(null);
        setMobileOpen(true);
    }

    async function bookDemo() {
        if (bookingDemo) return;
        if (mobileOpen) mobileTrigger.current?.focus();
        else close();
        setBookingError(false);
        setBookingDemo(true);

        try {
            await openCulioSetupBookingWhenVisible();
            close();
        } catch {
            setBookingError(true);
        } finally {
            setBookingDemo(false);
        }
    }

    const panelId = menuId + "-panel";
    const highlightedNavItem = hoveredNavItem ?? desktopMenu;
    const heightTransition = reduceMotion ? { duration: 0 } : HEIGHT_SPRING;
    const panelTransition = reduceMotion ? { duration: 0 } : PANEL_TRANSITION;
    const desktopHeight = desktopMenu ? Math.min(heights[desktopMenu], heights.viewport) : 0;
    const mobileHeight = mobileOpen ? Math.min(heights.mobile, Math.max(0, heights.viewport - MOBILE_MENU_GAP)) : 0;

    function navHoverBackground(item: string) {
        return <NavHoverBackground active={highlightedNavItem === item} reducedMotion={reduceMotion} />;
    }

    return (
        <>
            <motion.button
                type="button"
                aria-label="Dismiss navigation menu"
                aria-hidden={!open}
                disabled={!open}
                tabIndex={-1}
                className={cn("fixed inset-0 z-40 bg-black/15 dark:bg-black/45", !open && "pointer-events-none")}
                initial={false}
                animate={{ opacity: open ? 1 : 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.28 }}
                onClick={close}
            />

            <div className="relative z-51 w-full bg-background" onMouseEnter={cancelClose} onMouseLeave={scheduleClose}>
                <div className={cn(frame, "border-x border-dashed border-border px-3 py-2.5")}>
                    <Link
                        href={announcement.href}
                        onClick={close}
                        className="block rounded-[10px] bg-primary px-4 py-1.75 text-center text-sm leading-snug text-balance text-primary-foreground"
                    >
                        {announcement.parts.map((part) => (
                            <span key={part.text} className={part.emphasize ? "underline decoration-current/80 underline-offset-2" : undefined}>
                                {part.text}
                            </span>
                        ))}
                    </Link>
                </div>
            </div>

            {/* The rule above the header rides with it, so it stays in place once the announcement scrolls away. */}
            <header
                ref={header}
                data-marketing-mobile-menu-open={mobileOpen ? "" : undefined}
                data-marketing-desktop-menu-open={desktopMenu ? "" : undefined}
                className="sticky top-0 z-50 w-full border-t border-dashed border-border bg-background"
                onMouseEnter={cancelClose}
                onMouseLeave={scheduleClose}
                onBlur={(event) => {
                    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
                }}
            >
                <div className={cn(frame, "relative grid grid-cols-[1fr_auto] items-center gap-3 border-x border-dashed border-border px-4 py-3 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:px-8")}>
                    <Link
                        href="/"
                        aria-label="Culio home"
                        className="flex min-h-10 items-center justify-self-start rounded-sm md:min-h-9"
                        onClick={close}
                        onMouseEnter={close}
                    >
                        <Image src="/assets/culio-wordmark.svg" alt="" width={90} height={32} loading="eager" className="h-8.5 w-auto md:h-7.5 dark:hidden" />
                        <Image src="/assets/culio-wordmark-dark.svg" alt="" width={90} height={32} loading="eager" className="hidden h-8.5 w-auto md:h-7.5 dark:block" />
                    </Link>

                    <nav aria-label="Primary" onMouseLeave={() => setHoveredNavItem(null)} className="isolate hidden items-center gap-1 lg:flex">
                        {([["products", "Product"], ["resources", "Resources"]] as const).map(([menu, label]) => (
                            <MenuTrigger
                                key={menu}
                                label={label}
                                open={desktopMenu === menu}
                                controls={panelId + "-" + menu}
                                background={navHoverBackground(menu)}
                                onOpen={(trigger) => {
                                    setHoveredNavItem(menu);
                                    showDesktopMenu(menu, trigger);
                                }}
                                onEnter={(trigger) => showDesktopMenu(menu, trigger, true)}
                                onToggle={(trigger, keyboard) => {
                                    if (desktopMenu === menu) close();
                                    else showDesktopMenu(menu, trigger, keyboard);
                                }}
                            />
                        ))}
                        {links.map(({ label, href }) => (
                            <Link
                                key={href}
                                href={href}
                                onClick={close}
                                onMouseEnter={() => {
                                    setHoveredNavItem(href);
                                    close();
                                }}
                                className="relative inline-flex h-8 items-center rounded-lg px-2.5 text-sm text-foreground"
                            >
                                {navHoverBackground(href)}
                                {label}
                            </Link>
                        ))}
                    </nav>

                    <div className="flex items-center justify-end gap-1.5">
                        <Link
                            href={signInHref}
                            prefetch={false}
                            onClick={close}
                            onMouseEnter={close}
                            className={buttonVariants({ variant: "ghost", className: "hidden h-8 rounded-lg px-3 lg:inline-flex" })}
                        >
                            {accountLabel}
                        </Link>
                        <Button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={bookDemo}
                            onMouseEnter={close}
                            loading={bookingDemo}
                            variant="secondary"
                            className="hidden h-8 rounded-lg px-3 lg:inline-flex"
                        >
                            Book Demo
                        </Button>
                        <button
                            ref={mobileTrigger}
                            type="button"
                            aria-label={mobileOpen ? "Close menu" : "Open menu"}
                            aria-expanded={mobileOpen}
                            aria-controls={panelId + "-mobile"}
                            onClick={toggleMobileMenu}
                            className="group relative -my-2 -mr-1.75 grid size-12 cursor-pointer place-items-center overflow-hidden rounded-md lg:hidden"
                        >
                            {/* One stroke: two bars that unwind into an X as the icon turns an eighth. */}
                            <svg
                                aria-hidden="true"
                                viewBox="-10 -10 120 120"
                                fill="none"
                                className="size-12 stroke-foreground transition-[translate,rotate] duration-1000 group-aria-expanded:translate-x-[1.9px] group-aria-expanded:-translate-y-[1.9px] group-aria-expanded:rotate-45 motion-reduce:transition-none"
                            >
                                <path
                                    d="m 20 40 h 60 a 1 1 0 0 1 0 20 h -60 a 1 1 0 0 1 0 -40 h 30 v 70"
                                    strokeWidth={6}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="transition-[stroke-dasharray,stroke-dashoffset] duration-1000 [stroke-dasharray:60_31_60_300] group-aria-expanded:[stroke-dasharray:60_105_60_300] group-aria-expanded:[stroke-dashoffset:-90] motion-reduce:transition-none"
                                />
                            </svg>
                        </button>
                    </div>
                </div>

                <div aria-hidden="true" className="border-t border-dashed border-border" />

                {bookingError && (
                    <p role="status" className={cn(frame, "border-b border-dashed border-border px-4 py-2 text-right text-sm text-destructive sm:px-6 lg:px-12")}>
                        Couldn’t open the booking calendar. Please try again.
                    </p>
                )}

                <motion.div
                    id={panelId}
                    aria-hidden={!desktopMenu}
                    inert={!desktopMenu}
                    animate={{ height: desktopHeight }}
                    initial={false}
                    transition={heightTransition}
                    className={cn(
                        "absolute inset-x-0 top-full z-20 hidden h-0 overflow-hidden bg-background lg:block",
                        !desktopMenu && "pointer-events-none",
                    )}
                >
                    <div
                        ref={desktopScroller}
                        className={panelScroll}
                        onWheel={(event) => {
                            const { clientHeight, scrollHeight, scrollTop } = event.currentTarget;
                            if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

                            // Let the dropdown scroll natively until Lenis can take over at its edge.
                            const canScroll = event.deltaY > 0
                                ? scrollTop < scrollHeight - clientHeight - 1
                                : scrollTop > 1;
                            if (canScroll) event.stopPropagation();
                        }}
                    >
                        <div className={cn(frame, "relative min-h-full border-x border-dashed border-border")}>
                            {([["products", products], ["resources", resources]] as const).map(([menu, ref]) => {
                                const active = desktopMenu === menu;
                                const selected = shown === menu;

                                return (
                                    <div key={menu} className={selected ? "relative z-10" : "pointer-events-none absolute inset-0 overflow-clip"}>
                                        <motion.div
                                            id={panelId + "-" + menu}
                                            ref={ref}
                                            inert={!active}
                                            initial={false}
                                            animate={{ opacity: active ? 1 : 0, y: active || reduceMotion ? 0 : -4 }}
                                            transition={panelTransition}
                                            className="bg-background"
                                        >
                                            {menu === "products"
                                                ? <ProductsPanel columns={productColumns} featured={featured} showDither={selected} onNavigate={close} />
                                                : <ResourcesPanel columns={resourceColumns} resourceFeature={resourceFeature} showDither={selected} onNavigate={close} />}
                                        </motion.div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    aria-hidden={!mobileOpen}
                    inert={!mobileOpen}
                    animate={{ height: mobileHeight }}
                    initial={false}
                    transition={heightTransition}
                    className={cn(
                        "absolute inset-x-0 top-full z-20 h-0 overflow-hidden bg-background lg:hidden",
                        !mobileOpen && "pointer-events-none",
                    )}
                >
                    <div ref={mobileScroller} className={cn(panelScroll, "overscroll-contain")} data-lenis-prevent>
                        <nav ref={mobilePanel} id={panelId + "-mobile"} aria-label="Primary" className={cn(frame, "border-x border-dashed border-border")}>
                            <MobileMenu
                                links={links}
                                productColumns={productColumns}
                                resourceColumns={resourceColumns}
                                featured={featured}
                                resourceFeature={resourceFeature}
                                section={mobileSection}
                                menuId={menuId}
                                onToggle={(menu) => setMobileSection((current) => current === menu ? null : menu)}
                                onNavigate={close}
                                onBook={bookDemo}
                                bookingDemo={bookingDemo}
                                accountLabel={accountLabel}
                            />
                        </nav>
                    </div>
                </motion.div>
            </header>
        </>
    );
}
