"use client";

import { CircleHalfIcon, MoonIcon, SunIcon } from "@phosphor-icons/react/ssr";
import { useId, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";

import { APP_ORIGIN, HOST_SPLIT_ENABLED, MARKETING_ORIGIN } from "@/lib/site-urls";
import { cn } from "@/lib/utils";

type Theme = "light" | "system" | "dark";

// Keep these in step with src/lib/marketing-theme-script.ts, which reads the same values before first paint.
const STORAGE_KEY = "culio-marketing-theme";
const THEME_CHANGE_EVENT = "culio-marketing-theme-change";
const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

const THEME_OPTIONS = [
    { value: "light", label: "Light", Icon: SunIcon },
    { value: "dark", label: "Dark", Icon: MoonIcon },
    { value: "system", label: "System", Icon: CircleHalfIcon },
] as const;

let fallbackPreference: Theme | undefined;

/*
 * culio.co (marketing) and app.culio.co (sign-in, onboarding) don't share localStorage, so the
 * choice also goes in a cookie on the domain both hosts sit under. The cookie wins when present;
 * localStorage stays as the fallback for browsers that refuse it (plain localhost, for one).
 */
function sharedCookieDomain() {
    if (!HOST_SPLIT_ENABLED) return undefined;
    const a = new URL(MARKETING_ORIGIN).hostname.split(".").reverse();
    const b = new URL(APP_ORIGIN).hostname.split(".").reverse();
    const shared: string[] = [];
    for (let index = 0; index < Math.min(a.length, b.length) && a[index] === b[index]; index++) shared.push(a[index]);
    return shared.length > 1 ? shared.reverse().join(".") : undefined;
}

function readCookie(): Theme | null {
    const match = document.cookie.match(new RegExp(`(?:^|; )${STORAGE_KEY}=(light|dark|system)`));
    return match ? (match[1] as Theme) : null;
}

function writeCookie(theme: Theme) {
    const domain = sharedCookieDomain();
    document.cookie = `${STORAGE_KEY}=${theme}; path=/; max-age=31536000; samesite=lax${domain ? `; domain=${domain}` : ""}`;
}

function readPreference(): Theme {
    if (fallbackPreference) return fallbackPreference;
    const cookie = readCookie();
    if (cookie) return cookie;
    try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        return value === "light" || value === "dark" ? value : "system";
    } catch {
        return "system";
    }
}

function writePreference(theme: Theme) {
    writeCookie(theme);
    try {
        if (theme === "system") window.localStorage.removeItem(STORAGE_KEY);
        else window.localStorage.setItem(STORAGE_KEY, theme);
        fallbackPreference = undefined;
    } catch {
        fallbackPreference = theme;
    }

    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
    function onStorage(event: StorageEvent) {
        if (event.key === STORAGE_KEY || event.key === null) onChange();
    }

    const systemTheme = window.matchMedia(SYSTEM_DARK_QUERY);
    window.addEventListener(THEME_CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    systemTheme.addEventListener("change", onChange);

    return () => {
        window.removeEventListener(THEME_CHANGE_EVENT, onChange);
        window.removeEventListener("storage", onStorage);
        systemTheme.removeEventListener("change", onChange);
    };
}

function readAppearance() {
    const preference = readPreference();
    return preference === "dark" || (preference === "system" && window.matchMedia(SYSTEM_DARK_QUERY).matches);
}

export function MarketingThemeShell({ children }: { children: ReactNode }) {
    const isDark = useSyncExternalStore(subscribe, readAppearance, () => false);

    // Keep the <html> attribute from the head script in step with later changes. It reads the
    // appearance directly: during hydration `isDark` is still the server's `false`.
    useLayoutEffect(() => {
        document.documentElement.setAttribute("data-marketing-theme", readAppearance() ? "dark" : "light");
    }, [isDark]);

    return (
        <div
            data-marketing-shell=""
            className={cn(
                "min-h-dvh bg-background text-foreground",
                isDark ? "dark scheme-dark" : "scheme-light",
            )}
        >
            {children}
        </div>
    );
}

export function MarketingThemeToggle({ className }: { className?: string }) {
    const theme = useSyncExternalStore(subscribe, readPreference, () => null);
    const fieldName = useId();

    return (
        <div role="radiogroup" aria-label="Theme" className={cn("relative flex items-center rounded-full bg-muted p-0.5", className)}>
            <span
                aria-hidden="true"
                className={cn(
                    "pointer-events-none absolute top-0.5 left-0.5 size-7 rounded-full bg-background shadow-[0_0_0_0.5px_var(--border),0_1px_2px_rgb(0_0_0/0.08)] transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                    theme === null && "opacity-0",
                    theme === "dark" && "translate-x-full",
                    theme === "system" && "translate-x-[200%]",
                )}
            />
            {THEME_OPTIONS.map(({ value, label, Icon }) => (
                <label key={value} title={label} className="relative block cursor-pointer">
                    <input
                        type="radio"
                        name={fieldName}
                        value={value}
                        checked={theme === value}
                        onChange={() => writePreference(value)}
                        className="peer sr-only"
                    />
                    <span
                        className={cn(
                            "grid size-7 place-items-center rounded-full transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary motion-reduce:transition-none",
                            theme === value ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        <Icon aria-hidden="true" className="size-4" weight="bold" />
                        <span className="sr-only">{label}</span>
                    </span>
                </label>
            ))}
        </div>
    );
}
