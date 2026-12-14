import { FRAME } from "@/components/marketing/section-kit";
import { cn } from "@/lib/utils";
import Link from "next/link";
import {
    BarbellIcon,
    BedIcon,
    CakeIcon,
    CameraIcon,
    CarIcon,
    ForkKnifeIcon,
    GraduationCapIcon,
    HouseIcon,
    ScissorsIcon,
    StethoscopeIcon,
    StorefrontIcon,
    WrenchIcon,
} from "@phosphor-icons/react/ssr";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { IconArrowUpRight } from "@tabler/icons-react";

type Industry = {
    label: string;
    Icon: PhosphorIcon;
    /** Set when the industry has its own use-case page: the cell links there, shows the arrow, and gets the underline on hover or focus. */
    href?: string;
};

const INDUSTRIES: Industry[] = [
    { label: "Salons & spas", Icon: ScissorsIcon, href: "/use-cases/salons-and-spas" },
    { label: "Restaurants", Icon: ForkKnifeIcon, href: "/use-cases/restaurants" },
    { label: "Clinics", Icon: StethoscopeIcon, href: "/use-cases/clinics" },
    { label: "Real estate", Icon: HouseIcon, href: "/use-cases/real-estate" },
    { label: "Garages", Icon: CarIcon, href: "/use-cases/garages" },
    { label: "Home services", Icon: WrenchIcon, href: "/use-cases/home-services" },
    { label: "Gyms", Icon: BarbellIcon, href: "/use-cases/fitness" },
    { label: "Schools", Icon: GraduationCapIcon, href: "/use-cases/schools" },
    { label: "Bakeries", Icon: CakeIcon, href: "/use-cases/bakeries" },
    { label: "Guesthouses", Icon: BedIcon, href: "/use-cases/guesthouses" },
    { label: "Shops", Icon: StorefrontIcon, href: "/use-cases/retail" },
    { label: "Photographers", Icon: CameraIcon, href: "/use-cases/photographers" },
];

/** The tinted gutter that shows between the rounded cards. */
const GUTTER = "bg-muted";

const STORY_LABEL = "See use case";

function IndustryCell({ industry, hidden }: { industry: Industry; hidden: boolean }) {
    const { label, Icon, href } = industry;
    const className =
        "group/cell relative flex h-24 w-45 shrink-0 flex-col items-center justify-center gap-2 border-r border-dashed border-border bg-background focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:h-32 sm:gap-3 md:w-48";

    const content = (
        <>
            <Icon aria-hidden="true" weight="duotone" className="size-6 text-primary sm:size-8" />
            <span className="text-base font-medium tracking-tight whitespace-nowrap text-foreground">{label}</span>
            {href && (
                <>
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-primary opacity-0 transition-opacity duration-200 ease-out group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100" />
                    <span aria-hidden="true" className="absolute right-2.5 bottom-2 md:right-3">
                        <span className="absolute right-[calc(100%+0.25rem)] bottom-0 translate-y-1 text-xs leading-none font-medium tracking-tight whitespace-nowrap text-muted-foreground opacity-0 transition-[opacity,translate] duration-200 ease-out group-hover/cell:translate-y-0 group-hover/cell:text-primary group-hover/cell:opacity-100 group-focus-visible/cell:translate-y-0 group-focus-visible/cell:text-primary group-focus-visible/cell:opacity-100">
                            {STORY_LABEL}
                        </span>
                        <IconArrowUpRight
                            className="size-3.5 shrink-0 text-muted-foreground transition-colors duration-200 group-hover/cell:text-primary group-focus-visible/cell:text-primary"
                            stroke={2.25}
                        />
                    </span>
                </>
            )}
        </>
    );

    return (
        <li className="flex shrink-0">
            {href ? (
                <Link href={href} tabIndex={hidden ? -1 : undefined} aria-label={`${label}, ${STORY_LABEL.toLowerCase()}`} className={className}>
                    {content}
                </Link>
            ) : (
                <div className={className}>{content}</div>
            )}
        </li>
    );
}

/**
 * The trades Culio is built for, under the hero: a caption card on the left and an
 * endless row of business-type cells on the right, set into a tinted frame.
 */
export function Industries() {
    return (
        <section aria-label="Built for every business" className="w-full">
            <div className={cn(FRAME, GUTTER)}>
                <div className="h-16 rounded-b-lg border-b border-dashed border-border bg-background" />

                <div className="group/row flex w-full flex-col sm:flex-row">
                    {/* Phones: a one-line caption above a full-width marquee. Wider screens: the caption card on the left. */}
                    <div className="flex shrink-0 items-center rounded-lg border-b-[0.5px] border-dashed border-border bg-background px-5 py-4 sm:w-48 sm:border-r-[0.5px] sm:border-b-0 sm:py-0 md:w-60 md:px-7">
                        <div className="text-sm text-foreground">
                            <p>
                                Built for <span className="text-primary">every business</span>
                            </p>
                            <p className="max-sm:hidden">from salons and clinics to garages and gyms</p>
                        </div>
                    </div>

                    <div className="flex min-w-0 flex-1 overflow-hidden rounded-lg border-t-[0.5px] border-dashed border-border motion-reduce:overflow-x-auto sm:border-t-0 sm:border-l-[0.5px]">
                        {/* Two copies side by side: each slides one copy's width, so the loop is seamless. */}
                        {[0, 1].map((copy) => (
                            <ul
                                key={copy}
                                aria-hidden={copy === 1 || undefined}
                                inert={copy === 1 || undefined}
                                className={cn(
                                    "flex w-max shrink-0 motion-safe:animate-[marquee_48s_linear_infinite] group-hover/row:[animation-play-state:paused] group-focus-within/row:[animation-play-state:paused]",
                                    copy === 1 && "motion-reduce:hidden",
                                )}
                            >
                                {INDUSTRIES.map((industry) => (
                                    <IndustryCell key={industry.label} industry={industry} hidden={copy === 1} />
                                ))}
                            </ul>
                        ))}
                    </div>
                </div>

                <div className="h-16 rounded-t-lg border-t border-dashed border-border bg-background" />
            </div>
        </section>
    );
}
