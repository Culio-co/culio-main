export function isLoopbackSite(site: URL) {
    return ["http:", "https:"].includes(site.protocol) &&
        ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
}

export function parseCheckoutReference(value: string | null | undefined) {
    return value && /^[A-Za-z0-9_-]{16,128}$/.test(value) ? value : undefined;
}
