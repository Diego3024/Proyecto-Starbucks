/** Private bridge. The browser never receives the API key. */
export class DolibarrUnavailableError extends Error {}
export async function dolibarrRequest(resource: string, body?: unknown) {
  const raw = process.env["DOLIBARR_BRIDGE_URL"]?.trim();
  const key = process.env["DOLIBARR_BRIDGE_KEY"]?.trim();
  if (!raw || !key) throw new DolibarrUnavailableError("Conexión con Dolibarr pendiente.");
  const url = new URL(raw);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    throw new DolibarrUnavailableError("La conexión remota requiere HTTPS.");
  if (url.username || url.password || url.search || url.hash || !url.pathname.endsWith("/demomercadopago/storefront.php"))
    throw new DolibarrUnavailableError("Configuración de conexión inválida.");
  url.searchParams.set("resource", resource);
  try {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-Starbucks-Key": key, Accept: "application/json", "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(resource === "pay" ? 55_000 : 40_000),
    });
    return { status: response.status, data: await response.json() as unknown };
  } catch { throw new DolibarrUnavailableError("Dolibarr no respondió. Verifique su pedido antes de pagar otra vez."); }
}
const rate = new Map<string, number[]>();
export async function storefrontRoute(request: Request, resource: string) {
  const origin = request.headers.get("origin");
  try { if (!origin || new URL(origin).host !== new URL(request.url).host || request.headers.get("sec-fetch-site") === "cross-site")
    return Response.json({ message: "Solicitud no permitida." }, { status: 403 }); }
  catch { return new Response(null, { status: 403 }); }
  const now = Date.now();
  if (rate.size > 2000) rate.clear();
  const key = `${resource}:${request.headers.get("cf-connecting-ip") ?? "local"}`;
  const hits = (rate.get(key) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= (resource === "order" ? 40 : 12)) return Response.json({ message: "Espere antes de reintentar." }, { status: 429 });
  rate.set(key, [...hits, now]);
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 16384) return new Response(null, { status: 413 });
    const raw = await request.text();
    if (raw.length > 16384) return new Response(null, { status: 413 });
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
    const result = await dolibarrRequest(resource, body);
    return Response.json(result.data, { status: result.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ message: "La tienda no puede comunicarse con Dolibarr ahora. Su compra no está confirmada; revise el pedido antes de reintentar." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
