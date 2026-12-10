export const config = {
  path: "/*",
  excludedPath: ["/_next/*", "/images/*", "/fonts/*", "/public-video/*"],
  onError: "bypass",
};

export default async function handleRequest(request, context) {
  const url = new URL(request.url);
  if (context.deploy.context === "production" && context.deploy.published &&
      Netlify.env.get("REQUEST_IP_LOGGING") !== "false" && context.ip) {
    console.info(JSON.stringify({
      event: "site_request",
      requestId: context.requestId,
      ip: context.ip,
    }));
  }

  const match = /^\/videos\/(\d+)$/.exec(url.pathname);
  if (!match || url.search || request.method !== "GET") return;
  const headers = request.headers;
  // Auth.js sends these housekeeping cookies to signed-out browsers too.
  // Any unrecognized, malformed, or session cookie keeps the private handler.
  const cookie = headers.get("cookie");
  if (cookie !== null && !cookie.split(";").every(part =>
    /^(?:__Host-authjs\.csrf-token|__Secure-authjs\.callback-url)=[^\s;,=]+$/.test(part.trim())
  )) return;
  const bypassHeaders = [
    "authorization", "proxy-authorization", "range", "if-range", "rsc",
    "next-action", "next-url", "next-router-state-tree", "next-router-prefetch",
    "next-router-segment-prefetch", "x-nextjs-data", "x-prerender-revalidate",
    "purpose", "sec-purpose", "x-user-id", "x-forwarded-user",
  ];
  if (bypassHeaders.some(name => headers.has(name))) return;
  const accept = headers.get("accept") || "*/*";
  if (!accept.includes("text/html") && !accept.includes("*/*")) return;
  if (headers.has("sec-fetch-dest") && headers.get("sec-fetch-dest") !== "document") return;

  // Only this separate URL is shared in Netlify's cache. Its renderer never
  // reads request credentials, and its metadata points to the canonical video.
  const publicUrl = new URL(`/public-video/${match[1]}`, url);
  const response = await fetch(publicUrl, { headers: { Accept: "text/html" }, redirect: "manual" });
  if (response.status !== 200 || response.headers.has("set-cookie") ||
      !response.headers.get("content-type")?.includes("text/html")) return;
  // Next can stream a not-found or error document with HTTP 200. The public
  // page adds this marker only after both detail and related data have loaded.
  const html = await response.text();
  if (!html.includes(`<main data-public-video-id="${match[1]}"`) || !html.includes("</html>")) return;

  const outgoing = new Headers(response.headers);
  outgoing.set("Cache-Control", "private, no-store");
  outgoing.set("CDN-Cache-Control", "no-store");
  outgoing.set("Netlify-CDN-Cache-Control", "no-store");
  outgoing.set("X-MTT-Video-Render", "public");
  const cacheStatus = response.headers.get("cache-status");
  if (cacheStatus?.includes("; hit")) outgoing.set("X-MTT-Video-Cache", "hit");
  outgoing.delete("content-length");
  outgoing.delete("content-encoding");
  return new Response(html, { headers: outgoing });
}
