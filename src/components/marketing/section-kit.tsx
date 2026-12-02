import { cn } from "@/lib/utils";
import type { ComponentType, ReactNode } from "react";

/** Any icon that takes a className: Tabler, or a Phosphor icon with its weight preset. */
export type MarketingIcon = ComponentType<{ className?: string }>;

/** The marketing page frame: the dashed-edged column every section sits in. */
export const FRAME = "mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312";

/** Section titles share one scale with Integrations and Get started. */
export const SECTION_TITLE = "text-3xl font-medium tracking-tighter text-balance text-foreground sm:text-4xl lg:text-5xl";

/**
 * The `// [icon] Label \\` eyebrow above every section title. Split headers (label left, title right)
 * pass `open` to drop the closing slashes.
 */
export function Eyebrow({ icon: Icon, children, className, open = false }: { icon: MarketingIcon; children: ReactNode; className?: string; open?: boolean }) {
    return (
        <p className={cn("flex w-fit items-center gap-2.5 border-b border-dashed border-border pb-3 text-sm font-medium", className)}>
            <span aria-hidden="true" className="text-xs text-muted-foreground">{"//"}</span>
            <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            {children}
            {!open && <span aria-hidden="true" className="text-xs text-muted-foreground">{"\\\\"}</span>}
        </p>
    );
}

/** Eyebrow, title and a short line under it, centred. */
export function SectionHeader({
    icon,
    eyebrow,
    title,
    description,
    descriptionClassName,
    id,
}: {
    icon: MarketingIcon;
    eyebrow: string;
    title: ReactNode;
    description?: ReactNode;
    descriptionClassName?: string;
    id: string;
}) {
    return (
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <Eyebrow icon={icon}>{eyebrow}</Eyebrow>
            <h2 id={id} className={cn(SECTION_TITLE, "mt-4")}>
                {title}
            </h2>
            {description && <p className={cn("mt-4 max-w-lg text-base leading-relaxed text-balance text-muted-foreground", descriptionClassName)}>{description}</p>}
        </div>
    );
}
