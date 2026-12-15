"use client";

import { DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react/ssr";
import { useId, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";

import {
    MARKETING_THEME_COOKIE_PATTERN,
    MARKETING_THEME_DARK_QUERY,
    MARKETING_THEME_STORAGE_KEY,
} from "@/lib/marketing-theme-script";
import { APP_ORIGIN, HOST_SPLIT_ENABLED, MARKETING_ORIGIN } from "@/lib/site-urls";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "system";

const THEME_CHANGE_EVENT = "culio-marketing-theme-change";

const THEME_OPTIONS = [
    { value: "light", label: "Light", Icon: SunIcon },
    { value: "dark", label: "Dark", Icon: MoonIcon },
    { value: "system", label: "System", Icon: DesktopIcon },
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

function writeCookie(theme: Theme) {
    const domain = sharedCookieDomain();
    document.cookie = `${MARKETING_THEME_STORAGE_KEY}=${theme}; path=/; max-age=31536000; samesite=lax${domain ? `; domain=${domain}` : ""}`;
}

function resolve(theme: Theme): "light" | "dark" {
    return theme === "system" ? (window.matchMedia(MARKETING_THEME_DARK_QUERY).matches ? "dark" : "light") : theme;
}

function readPreference(): Theme {
    if (fallbackPreference) return fallbackPreference;
    try {
        const saved = document.cookie.match(MARKETING_THEME_COOKIE_PATTERN)?.[1]
            ?? window.localStorage.getItem(MARKETING_THEME_STORAGE_KEY);
        return saved === "dark" || saved === "system" ? saved : "light";
    } catch {
        return "light";
    }
}

function writePreference(theme: Theme) {
    writeCookie(theme);
    // The dashboard has no theme shell to sync this, so the toggle sets it directly.
    document.documentElement.setAttribute("data-marketing-theme", resolve(theme));
    try {
        window.localStorage.setItem(MARKETING_THEME_STORAGE_KEY, theme);
        fallbackPreference = undefined;
    } catch {
        fallbackPreference = theme;
    }

    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
    function onStorage(event: StorageEvent) {
        if (event.key === MARKETING_THEME_STORAGE_KEY || event.key === null) onChange();
    }

    const media = window.matchMedia(MARKETING_THEME_DARK_QUERY);
    window.addEventListener(THEME_CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    media.addEventListener("change", onChange);

    return () => {
        window.removeEventListener(THEME_CHANGE_EVENT, onChange);
        window.removeEventListener("storage", onStorage);
        media.removeEventListener("change", onChange);
    };
}

function readAppearance() {
    return resolve(readPreference()) === "dark";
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
                            "grid size-7 place-items-center rounded-full transition-colors duration-200 motion-reduce:transition-none",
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
