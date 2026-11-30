import { cn } from "@/lib/utils";

// Per-cell animation delays for a 3×3 grid, row by row. `null` leaves the cell unlit.
// Delays are literal classes so Tailwind can see them.
const PATTERNS = {
    centerOut: [
        "[animation-delay:311ms]", "[animation-delay:220ms]", "[animation-delay:311ms]",
        "[animation-delay:220ms]", "[animation-delay:0ms]", "[animation-delay:220ms]",
        "[animation-delay:311ms]", "[animation-delay:220ms]", "[animation-delay:311ms]",
    ],
    cornersIn: [
        "[animation-delay:0ms]", "[animation-delay:116ms]", "[animation-delay:0ms]",
        "[animation-delay:116ms]", "[animation-delay:396ms]", "[animation-delay:116ms]",
        "[animation-delay:0ms]", "[animation-delay:116ms]", "[animation-delay:0ms]",
    ],
    rows: [
        "[animation-delay:0ms]", "[animation-delay:0ms]", "[animation-delay:0ms]",
        "[animation-delay:220ms]", "[animation-delay:220ms]", "[animation-delay:220ms]",
        "[animation-delay:440ms]", "[animation-delay:440ms]", "[animation-delay:440ms]",
    ],
    crux: [
        "[animation-delay:226ms]", null, "[animation-delay:226ms]",
        null, "[animation-delay:0ms]", null,
        "[animation-delay:226ms]", null, "[animation-delay:226ms]",
    ],
} satisfies Record<string, (string | null)[]>;

export type PixelLoaderVariant = keyof typeof PATTERNS;

/** 3×3 pixel beat. Colour comes from `currentColor`, so set it with a text utility. */
export function PixelLoader({ variant, className }: { variant: PixelLoaderVariant; className?: string }) {
    return (
        <span aria-hidden="true" data-slot="pixel-loader" className={cn("inline-grid grid-cols-[repeat(3,3px)] gap-0.5", className)}>
            {PATTERNS[variant].map((delay, index) => (
                <span
                    key={index}
                    data-lit={delay !== null}
                    className={cn(
                        "size-0.75 bg-current",
                        delay === null
                            ? "opacity-0"
                            : cn("animate-[pixel-pulse_1s_ease-in-out_infinite_both] motion-reduce:animate-none motion-reduce:opacity-80", delay),
                    )}
                />
            ))}
        </span>
    );
}
