export const MARKETING_THEME_STORAGE_KEY = "culio-marketing-theme";
export const MARKETING_THEME_COOKIE_PATTERN = /(?:^|;\s*)culio-marketing-theme=(light|dark|system)(?=;|$)/;

export const MARKETING_THEME_DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Applies the saved appearance before the page paints. The shared cookie takes precedence over
 * local storage. System follows the device, and keeps following it while the page is open.
 */
export const MARKETING_THEME_SCRIPT = `(function(){
    var media = window.matchMedia(${JSON.stringify(MARKETING_THEME_DARK_QUERY)});
    function apply() {
        var theme;
        try {
            var match = document.cookie.match(${MARKETING_THEME_COOKIE_PATTERN});
            theme = match ? match[1] : localStorage.getItem(${JSON.stringify(MARKETING_THEME_STORAGE_KEY)});
        } catch (error) {}
        var dark = theme === "dark" || (theme === "system" && media.matches);
        document.documentElement.setAttribute("data-marketing-theme", dark ? "dark" : "light");
    }
    apply();
    media.addEventListener("change", apply);
})()`;
