"use client";

import { IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react";
import { useId, useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type Theme = "light" | "system" | "dark";

const STORAGE_KEY = "culio-marketing-theme";
const THEME_CHANGE_EVENT = "culio-marketing-theme-change";
const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

const THEME_OPTIONS = [
    { value: "light", label: "Light", Icon: IconSun },
    { value: "system", label: "System", Icon: IconDeviceDesktop },
    { value: "dark", label: "Dark", Icon: IconMoon },
] as const;

let fallbackPreference: Theme | undefined;

function readPreference(): Theme {
    if (fallbackPreference) return fallbackPreference;
    try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        return value === "light" || value === "dark" ? value : "system";
    } catch {
        return "system";
    }
}

function writePreference(theme: Theme) {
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
        <div role="radiogroup" aria-label="Theme" className={cn("relative flex items-center rounded-lg bg-muted p-0.5", className)}>
            <span
                aria-hidden="true"
                className={cn(
                    "pointer-events-none absolute top-0.5 left-0.5 size-7 rounded-md bg-background shadow-[0_0_0_0.5px_var(--border),0_1px_2px_rgb(0_0_0/0.08)] transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none dark:bg-foreground/12",
                    theme === null && "opacity-0",
                    theme === "system" && "translate-x-full",
                    theme === "dark" && "translate-x-[200%]",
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
                            "grid size-7 place-items-center rounded-md transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary motion-reduce:transition-none",
                            theme === value ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        <Icon aria-hidden="true" className="size-3.5" stroke={2} />
                        <span className="sr-only">{label}</span>
                    </span>
                </label>
            ))}
        </div>
    );
}
