export const MARKETING_THEME_STORAGE_KEY = "culio-marketing-theme";
export const MARKETING_THEME_COOKIE_PATTERN = /(?:^|;\s*)culio-marketing-theme=(light|dark|system)(?=;|$)/;

/**
 * Applies the saved appearance before the page paints. The shared cookie takes precedence over
 * local storage, including a legacy System choice, which now resolves to Light.
 */
export const MARKETING_THEME_SCRIPT = `(function(){
    var theme;
    try {
        var match = document.cookie.match(${MARKETING_THEME_COOKIE_PATTERN});
        theme = match ? match[1] : localStorage.getItem(${JSON.stringify(MARKETING_THEME_STORAGE_KEY)});
    } catch (error) {}
    document.documentElement.setAttribute("data-marketing-theme", theme === "dark" ? "dark" : "light");
})()`;
