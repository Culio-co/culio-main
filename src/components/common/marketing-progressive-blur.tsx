"use client";

import { ProgressiveBlur } from "@/components/dashboard/shell/progressive-blur";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

/**
 * The dashboard's progressive blur, pinned to the bottom of the window on marketing pages.
 * It clears just before the end of the page so the footer's last lines read cleanly.
 * Phones don't get it: mobile browsers float their toolbars over the bottom of the page,
 * and the blur can't reach under them, so it showed as a band floating above the toolbar.
 */
export function MarketingProgressiveBlur() {
    const endRef = useRef<HTMLDivElement>(null);
    const [moreBelow, setMoreBelow] = useState(false);

    useEffect(() => {
        const end = endRef.current;
        if (!end) return;
        const observer = new IntersectionObserver(([entry]) => setMoreBelow(!entry.isIntersecting), {
            rootMargin: "0px 0px 64px 0px",
        });
        observer.observe(end);
        return () => observer.disconnect();
    }, []);

    return (
        <>
            <div ref={endRef} aria-hidden="true" className="-mt-px h-px" />
            <ProgressiveBlur
                tint="from-background/35"
                className={cn(
                    "fixed z-30 invisible opacity-0 transition-[opacity,visibility] duration-300 motion-reduce:transition-none max-md:hidden",
                    moreBelow && "visible opacity-100",
                )}
            />
        </>
    );
}
