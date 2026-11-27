// Responses for the public capture routes (/l/[code], /widget.js). No cookies, no tracking.

export const CAPTURE_CODE = /^[a-z0-9]{4,16}$/;

const PRIVATE_HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" };

export type ScanResult = { target: string | null; demo: boolean; prefilledText: string } | null;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export function notFoundResponse() {
  return new Response("Not found", { status: 404, headers: { ...PRIVATE_HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
}

/** 302 to wa.me / sms:, or a small explanation page for demo links. */
export function scanResponse(result: ScanResult): Response {
  if (!result) return notFoundResponse();
  if (result.target) return new Response(null, { status: 302, headers: { ...PRIVATE_HEADERS, Location: result.target } });
  const message = escapeHtml(result.prefilledText);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Demo chat link</title>
<style>html{font-size:90%}body{font-family:system-ui,sans-serif;margin:0;padding:1.5rem;background:#fafafa;color:#111}main{max-width:28rem;margin:10vh auto;background:#fff;border:1px solid #e5e5e5;padding:1.5rem}p{line-height:1.5}blockquote{margin:1rem 0;padding:.75rem;background:#f4f4f5;border-left:.1875rem solid #f97316;white-space:pre-wrap}</style></head>
<body><main><h1>Demo chat link</h1><p>This QR code belongs to a demo workspace, so it can't open a real chat. In a connected workspace it opens ${result.demo ? "the business's chat" : "a chat"} with this message ready to send:</p><blockquote>${message}</blockquote><p>The business can simulate this message from its Culio dashboard.</p></main></body></html>`;
  return new Response(html, { status: 200, headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

/** Floating click-to-chat button for websites (`<script src="https://culio.co/widget.js?code=…" async></script>`). */
export function widgetScript(origin: string, code: string | null, label: string | null): Response {
  const headers = { "Content-Type": "application/javascript; charset=utf-8", "X-Content-Type-Options": "nosniff" };
  if (!code || !CAPTURE_CODE.test(code)) {
    return new Response("/* Culio widget: add ?code=<your link code> */\n", { status: 400, headers: { ...headers, "Cache-Control": "no-store" } });
  }
  const text = (label ?? "Chat with us").replace(/[\u0000-\u001f]/g, "").slice(0, 40) || "Chat with us";
  const config = JSON.stringify({ href: `${origin}/l/${code}`, id: `culio-chat-${code}`, text }).replace(/</g, "\\u003c");
  const script = `(function(){var c=${config};if(document.getElementById(c.id))return;function add(){var a=document.createElement("a");a.id=c.id;a.href=c.href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=c.text;a.setAttribute("aria-label",c.text+" on WhatsApp");a.style.cssText="position:fixed;right:20px;bottom:20px;z-index:2147483000;background:#25d366;color:#fff;font:600 15px/1 system-ui,sans-serif;padding:14px 18px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.2);text-decoration:none";document.body.appendChild(a)}if(document.body)add();else document.addEventListener("DOMContentLoaded",add)})();\n`;
  // Served from the CDN cache (A4.4): repeated requests don't reach the server.
  return new Response(script, { status: 200, headers: { ...headers, "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } });
}
