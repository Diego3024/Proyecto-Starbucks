import { createHash, timingSafeEqual } from "node:crypto";

export const BARISTA_BRIDGE_PATH = "/starbucks/barista";
const unavailable = () => Response.json(
  { message: "El asistente está desconectado. Inténtalo cuando el servidor de la tienda vuelva a estar disponible." },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export function authorizedBaristaRelay(request: Request) {
  const expected = process.env["DOLIBARR_BRIDGE_KEY"]?.trim();
  const supplied = request.headers.get("X-Starbucks-Key");
  return Boolean(expected && supplied && timingSafeEqual(
    createHash("sha256").update(expected).digest(),
    createHash("sha256").update(supplied).digest(),
  ));
}

export async function relayBaristaChat(request: Request, payload: unknown) {
  const raw = process.env["DOLIBARR_BRIDGE_URL"]?.trim();
  const key = process.env["DOLIBARR_BRIDGE_KEY"]?.trim();
  if (!raw || !key) return unavailable();
  try {
    const url = new URL(raw);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.username || url.password || url.search || url.hash ||
      !url.pathname.endsWith("/demomercadopago/storefront.php")) return unavailable();
    url.pathname = BARISTA_BRIDGE_PATH;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Starbucks-Key": key, Accept: "text/event-stream" },
      body: JSON.stringify(payload), redirect: "error", cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
    if (!response.ok || !response.body || !response.headers.get("Content-Type")?.includes("text/event-stream"))
      return unavailable();
    return new Response(response.body, { headers: {
      "Content-Type": "text/event-stream", "Cache-Control": "no-store",
      "x-vercel-ai-ui-message-stream": "v1",
    } });
  } catch { return unavailable(); }
}
