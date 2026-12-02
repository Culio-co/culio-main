import { ArrowUpRightIcon as ArrowUpRight } from "@phosphor-icons/react/ssr";

import { cn } from "@/lib/utils";

const ARROW_EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

// On hover the arrow flies out to the top-right while a twin slides in from the bottom-left.
// The link it sits in needs the `group/arrow` class.
export function ArrowSwap({ className }: { className?: string }) {
    return (
        <span aria-hidden="true" className={cn("relative inline-flex size-5 shrink-0 overflow-hidden", className)}>
            <ArrowUpRight
                weight="bold"
                className={cn("size-full transition-transform duration-500", ARROW_EASE, "motion-safe:group-hover/arrow:translate-x-full motion-safe:group-hover/arrow:-translate-y-full")}
            />
            <ArrowUpRight
                weight="bold"
                className={cn("absolute inset-0 size-full -translate-x-full translate-y-full transition-transform duration-500", ARROW_EASE, "motion-safe:group-hover/arrow:translate-x-0 motion-safe:group-hover/arrow:translate-y-0 group-hover/arrow:delay-75")}
            />
        </span>
    );
}
