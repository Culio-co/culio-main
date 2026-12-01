import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { MARKETING_THEME_SCRIPT, MARKETING_THEME_STORAGE_KEY } from "../src/lib/marketing-theme-script.ts";

function firstPaint({ cookie = "", stored = null, blockStorage = false } = {}) {
    let theme;
    runInNewContext(MARKETING_THEME_SCRIPT, {
        document: {
            cookie,
            documentElement: { setAttribute: (_, value) => { theme = value; } },
        },
        localStorage: {
            getItem(key) {
                assert.equal(key, MARKETING_THEME_STORAGE_KEY);
                if (blockStorage) throw new Error("Storage unavailable");
                return stored;
            },
        },
        matchMedia: () => ({ matches: true }),
    });
    return theme;
}

test("marketing starts in Light on a dark system, including the old System preference", () => {
    assert.equal(firstPaint(), "light");
    assert.equal(firstPaint({ stored: "system" }), "light");
    assert.equal(firstPaint({ cookie: "culio-marketing-theme=system", stored: "dark" }), "light");
    assert.equal(firstPaint({ blockStorage: true }), "light");
});

test("an explicit saved theme applies before paint, with the shared cookie taking priority", () => {
    assert.equal(firstPaint({ stored: "dark" }), "dark");
    assert.equal(firstPaint({ cookie: "first=1; culio-marketing-theme=dark; last=2", stored: "light" }), "dark");
    assert.equal(firstPaint({ cookie: "culio-marketing-theme=light", stored: "dark" }), "light");
    assert.equal(firstPaint({ cookie: "culio-marketing-theme=darkness" }), "light");
});
