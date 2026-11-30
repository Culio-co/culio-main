/**
 * Runs in <head> before first paint: marks <html> with the saved appearance so marketing and auth
 * pages render in the right theme straight away, instead of showing the light server render until
 * React hydrates. Mirrors readPreference/readAppearance in marketing-theme-toggle.tsx (same cookie,
 * localStorage key and system fallback). Lives outside that "use client" file so the server root
 * layout can inline it.
 */
export const MARKETING_THEME_SCRIPT = `(function(){try{var k="culio-marketing-theme",m=document.cookie.match(/(?:^|; )culio-marketing-theme=(light|dark|system)/),t=m?m[1]:null;if(!t){try{t=localStorage.getItem(k)}catch(e){}}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-marketing-theme",d?"dark":"light")}catch(e){}})()`;
